"""
Configurable Multi-Model Extraction & Validation Router.
Supports Qwen3 (primary benchmark candidate), NVIDIA Nemotron (secondary/validation),
and Google Gemma (alternative benchmark candidate) via Ollama or compatible endpoints.
Never silently switches models when an explicitly configured model fails.
"""

import json
import re
from typing import Any, Dict, List, Optional, Tuple
import httpx
from pydantic import ValidationError

from core.config import settings
from core.logging import logger
from database.extraction_schemas import (
    DateConfidence,
    ExtractedQuestionRecord,
    VerificationStatus,
)


def chunk_document(text: str, max_chars: int = 4500, overlap: int = 300) -> List[str]:
    """Splits large documents into manageable chunks along paragraph/line boundaries."""
    cleaned = text.strip()
    if len(cleaned) <= max_chars:
        return [cleaned] if cleaned else []

    chunks: List[str] = []
    start = 0
    while start < len(cleaned):
        end = min(len(cleaned), start + max_chars)
        if end < len(cleaned):
            nl = cleaned.rfind("\n", start + max_chars // 2, end)
            if nl > start:
                end = nl
        chunks.append(cleaned[start:end].strip())
        if end >= len(cleaned):
            break
        start = max(end - overlap, start + 1)
    return [c for c in chunks if c]


class ExtractionLLMRouter:
    """Explicit model router without silent fallback switching."""

    MODEL_REGISTRY = {
        "qwen3": lambda: settings.QWEN3_MODEL,
        "nemotron": lambda: settings.NEMOTRON_MODEL,
        "gemma": lambda: settings.GEMMA_MODEL,
    }

    def __init__(self, base_url: Optional[str] = None):
        self.base_url = (base_url or settings.OLLAMA_BASE_URL).rstrip("/")

    def resolve_model_name(self, model_key: Optional[str] = None) -> str:
        key = (model_key or settings.PRIMARY_EXTRACTION_PROVIDER).strip().lower()
        if key in self.MODEL_REGISTRY:
            return self.MODEL_REGISTRY[key]()
        return model_key or settings.QWEN3_MODEL

    async def list_available_models(self) -> List[str]:
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.get(f"{self.base_url}/api/tags", timeout=httpx.Timeout(1.0, connect=0.5))
                if resp.status_code == 200:
                    return [m.get("name", "") for m in resp.json().get("models", []) if m.get("name")]
        except Exception:
            pass
        return []

    async def generate_json(
        self,
        prompt: str,
        system_prompt: str,
        model_key: Optional[str] = None,
        temperature: float = 0.1,
    ) -> Tuple[Any, str]:
        """
        Calls the explicitly selected Ollama model and parses JSON strictly.
        Raises RuntimeError if the model is unavailable or returns invalid JSON
        (never silently switches to another model).
        """
        model_name = self.resolve_model_name(model_key)
        payload = {
            "model": model_name,
            "prompt": prompt,
            "system": system_prompt,
            "stream": False,
            "options": {"temperature": temperature, "top_p": 0.9},
        }
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.post(f"{self.base_url}/api/generate", json=payload, timeout=45.0)
        except Exception as exc:
            raise RuntimeError(f"Configured model '{model_name}' unreachable at {self.base_url}: {exc}") from exc

        if resp.status_code != 200:
            raise RuntimeError(f"Configured model '{model_name}' returned HTTP {resp.status_code}: {resp.text[:200]}")

        raw_text = (resp.json().get("response") or "").strip()
        parsed = self._parse_json_payload(raw_text)
        if parsed is None:
            raise ValueError(f"Model '{model_name}' returned malformed JSON.")
        return parsed, model_name

    @staticmethod
    def _parse_json_payload(raw_text: str) -> Optional[Any]:
        if not raw_text:
            return None
        clean = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text.strip(), flags=re.IGNORECASE | re.MULTILINE)
        try:
            return json.loads(clean)
        except json.JSONDecodeError:
            match = re.search(r"(\{.*\}|\[.*\])", clean, flags=re.DOTALL)
            if match:
                try:
                    return json.loads(match.group(1))
                except json.JSONDecodeError:
                    return None
        return None

    async def extract_questions_from_document(
        self,
        content: str,
        company: str,
        role: str,
        source_url: str,
        source_title: str = "",
        publication_date: Optional[str] = None,
        model_key: Optional[str] = None,
    ) -> List[ExtractedQuestionRecord]:
        """Extracts evidence-grounded questions chunk by chunk using the selected model."""
        chunks = chunk_document(content)
        extracted: List[ExtractedQuestionRecord] = []

        for chunk in chunks:
            prompt = (
                f"Extract ONLY genuine interview questions supported by the text below for "
                f"company='{company}' and role='{role}'.\n"
                f"Rules:\n"
                f"1. Never fabricate questions, interview dates, rounds, or company attribution.\n"
                f"2. If interview_date or year_asked is not explicitly stated in the text, set them to null and date_confidence='unknown'.\n"
                f"3. Distinguish actual reported company interview questions from generic preparation advice.\n"
                f"4. Include verbatim supporting_evidence quote from the text for every question.\n"
                f"5. Return JSON: {{\"questions\": [ ... ]}} with keys: company, role, question, category, subcategory, topic, "
                f"interview_round, experience_level, question_type, difficulty, interview_date, year_asked, date_confidence, "
                f"supporting_evidence, company_attribution, confidence_score, verification_status.\n\n"
                f"Source URL: {source_url}\nSource Title: {source_title}\nPublication Date: {publication_date or 'unknown'}\n\n"
                f"Document Chunk:\n{chunk}"
            )
            data, _ = await self.generate_json(
                prompt=prompt,
                system_prompt="You are a strict evidence-grounded interview question extractor. Output valid JSON only.",
                model_key=model_key,
            )
            items = data.get("questions", []) if isinstance(data, dict) else (data if isinstance(data, list) else [])
            for item in items:
                if not isinstance(item, dict):
                    continue
                try:
                    record = ExtractedQuestionRecord(
                        company=item.get("company") or company,
                        role=item.get("role") or role,
                        question=item.get("question", ""),
                        category=item.get("category") or "unknown",
                        subcategory=item.get("subcategory") or "unknown",
                        topic=item.get("topic") or "unknown",
                        interview_round=item.get("interview_round") or "unknown",
                        experience_level=item.get("experience_level") or "unknown",
                        question_type=item.get("question_type") or "unknown",
                        difficulty=item.get("difficulty") or "unknown",
                        publication_date=publication_date,
                        interview_date=item.get("interview_date"),
                        year_asked=item.get("year_asked"),
                        date_confidence=item.get("date_confidence") or DateConfidence.UNKNOWN,
                        source_url=source_url,
                        source_title=source_title,
                        supporting_evidence=item.get("supporting_evidence") or "",
                        company_attribution=item.get("company_attribution") or "unknown",
                        confidence_score=item.get("confidence_score"),
                        verification_status=item.get("verification_status") or VerificationStatus.UNVERIFIED,
                    )
                    extracted.append(record)
                except ValidationError as exc:
                    logger.debug(f"Rejected malformed extracted question: {exc}")
        return extracted

    async def validate_with_secondary(
        self,
        record: ExtractedQuestionRecord,
        secondary_model_key: str = "nemotron",
    ) -> ExtractedQuestionRecord:
        """Uses secondary model (e.g., NVIDIA Nemotron) to cross-check company attribution & relevance."""
        prompt = (
            f"Verify this extracted interview question against its supporting evidence.\n"
            f"Company: {record.company}\nRole: {record.role}\nQuestion: {record.question}\n"
            f"Evidence: {record.supporting_evidence}\n\n"
            f'Return JSON: {{"is_supported": true|false, "is_generic_prep": true|false, '
            f'"company_attribution_valid": true|false, "confidence_score": 0.0-1.0}}'
        )
        data, _ = await self.generate_json(
            prompt=prompt,
            system_prompt="You are a strict verification judge. Return valid JSON only.",
            model_key=secondary_model_key,
        )
        if not isinstance(data, dict):
            return record
        if data.get("is_generic_prep"):
            record.verification_status = VerificationStatus.GENERIC_PREP
        elif data.get("is_supported") and data.get("company_attribution_valid"):
            record.verification_status = VerificationStatus.SOURCE_SUPPORTED
        elif data.get("is_supported"):
            record.verification_status = VerificationStatus.INCOMPLETE_DETAILS
        if isinstance(data.get("confidence_score"), (int, float)):
            record.confidence_score = max(0.0, min(1.0, float(data["confidence_score"])))
        return record
