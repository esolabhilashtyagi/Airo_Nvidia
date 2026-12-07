"""
3-Level Advanced Deduplication Engine.
1. Exact normalized text hash
2. Fuzzy similarity via RapidFuzz (with difflib fallback if not installed)
3. Semantic similarity via Sentence Transformers (with deterministic embedding fallback)
Preserves all historical occurrences across years under canonical question records.
"""

from difflib import SequenceMatcher
import hashlib
import math
import re
from typing import Dict, List, Optional

from core.config import settings
from core.logging import logger
from database.extraction_schemas import (
    CanonicalQuestionRecord,
    ExtractedQuestionRecord,
    QuestionOccurrence,
)
from models.embedding_model import LocalEmbeddingModel

try:
    from rapidfuzz import fuzz as rapidfuzz_fuzz  # type: ignore
    RAPIDFUZZ_AVAILABLE = True
except ImportError:
    rapidfuzz_fuzz = None
    RAPIDFUZZ_AVAILABLE = False

try:
    from sentence_transformers import SentenceTransformer  # type: ignore
    SENTENCE_TRANSFORMERS_AVAILABLE = True
except ImportError:
    SentenceTransformer = None
    SENTENCE_TRANSFORMERS_AVAILABLE = False


def normalize_question_text(text: str) -> str:
    cleaned = text.lower().strip()
    cleaned = re.sub(r"[^\w\s]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _cosine_similarity(v1: List[float], v2: List[float]) -> float:
    dot = sum(a * b for a, b in zip(v1, v2))
    n1 = math.sqrt(sum(a * a for a in v1))
    n2 = math.sqrt(sum(b * b for b in v2))
    if n1 == 0.0 or n2 == 0.0:
        return 0.0
    return dot / (n1 * n2)


class AdvancedDeduplicator:
    """3-level deduplication preserving meaningful variations and multi-year occurrences."""

    def __init__(
        self,
        fuzzy_threshold: float = 88.0,
        semantic_threshold: float = 0.90,
        use_sentence_transformers: bool = True,
    ):
        self.fuzzy_threshold = fuzzy_threshold
        self.semantic_threshold = semantic_threshold
        self._st_model = None
        if use_sentence_transformers and SENTENCE_TRANSFORMERS_AVAILABLE and SentenceTransformer is not None:
            try:
                self._st_model = SentenceTransformer(settings.EMBEDDING_MODEL)
            except Exception as exc:
                logger.debug(f"Could not initialize SentenceTransformer: {exc}")
        self._fallback_embedder = LocalEmbeddingModel(dim=settings.EMBEDDING_DIM)

    def _fuzzy_score(self, norm_a: str, norm_b: str) -> float:
        if RAPIDFUZZ_AVAILABLE and rapidfuzz_fuzz is not None:
            return float(rapidfuzz_fuzz.token_sort_ratio(norm_a, norm_b))
        return SequenceMatcher(None, norm_a, norm_b).ratio() * 100.0

    def _embed(self, text: str) -> List[float]:
        if self._st_model is not None:
            vec = self._st_model.encode([text])[0]
            return [float(x) for x in vec]
        return self._fallback_embedder.encode(text)

    def deduplicate(self, records: List[ExtractedQuestionRecord]) -> List[CanonicalQuestionRecord]:
        canonical_by_hash: Dict[str, CanonicalQuestionRecord] = {}
        canonical_list: List[CanonicalQuestionRecord] = []
        canonical_embeddings: List[List[float]] = []

        for rec in records:
            norm = normalize_question_text(rec.question)
            exact_hash = hashlib.sha256(norm.encode("utf-8")).hexdigest()[:24]
            occurrence = QuestionOccurrence(
                source_url=rec.source_url,
                source_title=rec.source_title,
                company=rec.company,
                role=rec.role,
                publication_date=rec.publication_date,
                interview_date=rec.interview_date,
                year_asked=rec.year_asked,
                supporting_evidence=rec.supporting_evidence,
                verification_status=rec.verification_status,
            )

            # Level 1: Exact normalized match
            matched: Optional[CanonicalQuestionRecord] = canonical_by_hash.get(exact_hash)

            # Level 2: Fuzzy match (RapidFuzz)
            if matched is None:
                for cand in canonical_list:
                    if self._fuzzy_score(norm, cand.normalized_text) >= self.fuzzy_threshold:
                        matched = cand
                        break

            # Level 3: Semantic similarity (Sentence Transformers)
            rec_vec = self._embed(rec.question)
            if matched is None:
                for cand, cand_vec in zip(canonical_list, canonical_embeddings):
                    if _cosine_similarity(rec_vec, cand_vec) >= self.semantic_threshold:
                        matched = cand
                        break

            if matched is not None:
                matched.occurrences.append(occurrence)
                matched.occurrence_count = len(matched.occurrences)
                if rec.year_asked and rec.year_asked not in matched.years_observed:
                    matched.years_observed.append(rec.year_asked)
                    matched.years_observed.sort()
            else:
                new_canon = CanonicalQuestionRecord(
                    canonical_id=exact_hash,
                    normalized_text=norm,
                    primary_record=rec,
                    occurrences=[occurrence],
                    occurrence_count=1,
                    years_observed=[rec.year_asked] if rec.year_asked else [],
                )
                canonical_by_hash[exact_hash] = new_canon
                canonical_list.append(new_canon)
                canonical_embeddings.append(rec_vec)

        return canonical_list
