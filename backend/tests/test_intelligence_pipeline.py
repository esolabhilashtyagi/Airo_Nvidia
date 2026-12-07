import asyncio
import os
import sys
import pytest

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

_BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
_INTEL_DIR = os.path.join(_BACKEND_DIR, "app", "intelligence")
for p in (_BACKEND_DIR, _INTEL_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

from agents.role_intelligence import DynamicRoleIntelligenceEngine  # noqa: E402
from database.extraction_schemas import (  # noqa: E402
    DateConfidence,
    ExtractedQuestionRecord,
    VerificationStatus,
)
from models.llm_router import ExtractionLLMRouter, chunk_document  # noqa: E402
from services.deduplicator import AdvancedDeduplicator  # noqa: E402


def test_extracted_question_schema_rejects_short_and_preserves_unknown_dates():
    with pytest.raises(Exception):
        ExtractedQuestionRecord(
            company="Stripe",
            role="Product Manager",
            question="Too?",
            source_url="https://example.com/1",
        )

    rec = ExtractedQuestionRecord(
        company="Stripe",
        role="Product Manager",
        question="How would you measure the success of Stripe Radar for SMB merchants?",
        source_url="https://example.com/2",
    )
    assert rec.date_confidence == DateConfidence.UNKNOWN
    assert rec.year_asked is None
    assert rec.verification_status == VerificationStatus.UNVERIFIED


def test_dynamic_role_intelligence_handles_unfamiliar_nontech_roles():
    engine = DynamicRoleIntelligenceEngine(llm_router=None)
    profile = asyncio.run(
        engine.discover_role_profile(
            company="Goldman Sachs",
            role="Credit Risk Strategist",
            source_snippets=["Asked about credit default swaps and stress testing"],
        )
    )
    assert profile.company == "Goldman Sachs"
    assert profile.role == "Credit Risk Strategist"
    assert len(profile.search_queries) >= 4
    assert any("Credit Risk Strategist" in q for q in profile.search_queries)


def test_advanced_deduplicator_preserves_multi_year_occurrences():
    dedup = AdvancedDeduplicator(fuzzy_threshold=85.0, semantic_threshold=0.92, use_sentence_transformers=False)
    q_2023 = ExtractedQuestionRecord(
        company="Google",
        role="Software Engineer",
        question="Design a distributed rate limiter for an API gateway.",
        year_asked=2023,
        source_url="https://example.com/2023",
    )
    q_2025 = ExtractedQuestionRecord(
        company="Google",
        role="Software Engineer",
        question="Design a distributed rate limiter for an API gateway!",
        year_asked=2025,
        source_url="https://example.com/2025",
    )
    q_diff = ExtractedQuestionRecord(
        company="Google",
        role="Software Engineer",
        question="Implement LRU Cache with O(1) get and put operations.",
        year_asked=2024,
        source_url="https://example.com/2024",
    )

    canonical = dedup.deduplicate([q_2023, q_2025, q_diff])
    assert len(canonical) == 2
    assert canonical[0].occurrence_count == 2
    assert canonical[0].years_observed == [2023, 2025]


def test_chunk_document_splits_large_content():
    text = ("Paragraph line.\n" * 400).strip()
    chunks = chunk_document(text, max_chars=1200, overlap=100)
    assert len(chunks) > 2
    assert all(len(c) <= 1300 for c in chunks)


def test_llm_router_never_silently_switches_models_when_offline():
    router = ExtractionLLMRouter(base_url="http://127.0.0.1:59999")
    assert router.resolve_model_name("qwen3") != router.resolve_model_name("nemotron")
    with pytest.raises(RuntimeError, match="unreachable"):
        asyncio.run(
            router.generate_json(
                prompt="hello",
                system_prompt="json",
                model_key="qwen3",
            )
        )
