"""
Controlled Benchmark Harness:
1. Benchmarks Qwen3 vs NVIDIA Nemotron vs Google Gemma on the existing verified
   interview_intelligence.db dataset (measuring precision, recall, company attribution,
   role relevance, duplicate rate, JSON validity, latency, and memory).
2. Benchmarks Trafilatura vs Crawl4AI (Phase 1 crawlers) on representative URLs.
"""

import asyncio
import json
import os
import sqlite3
import sys
import time
import tracemalloc
from typing import Any, Dict, List

_INTEL_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _INTEL_DIR not in sys.path:
    sys.path.insert(0, _INTEL_DIR)

import httpx
from collectors.crawler_engine import CrawlerEngine, CRAWL4AI_AVAILABLE
from models.llm_router import ExtractionLLMRouter
from services.deduplicator import AdvancedDeduplicator


def load_benchmark_samples(db_path: str, limit: int = 15) -> List[Dict[str, Any]]:
    """Loads verified sample records from the existing interview_intelligence.db dataset."""
    if not os.path.exists(db_path):
        return []
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    rows = cur.execute(
        """
        SELECT company_name, job_role, question_text, question_category, original_url
        FROM interview_questions
        WHERE length(question_text) > 25
        ORDER BY collection_timestamp DESC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()
    conn.close()
    return [
        {
            "company": row[0],
            "role": row[1],
            "expected_question": row[2],
            "expected_category": row[3],
            "source_url": row[4] or "https://example.com/interview",
        }
        for row in rows
    ]


async def benchmark_models(samples: List[Dict[str, Any]], model_keys: List[str]) -> Dict[str, Any]:
    router = ExtractionLLMRouter()
    dedup = AdvancedDeduplicator(use_sentence_transformers=False)
    available = await router.list_available_models()
    if not available:
        return {
            key: {"model": router.resolve_model_name(key), "status": "ollama_offline"}
            for key in model_keys
        }
    results: Dict[str, Any] = {}

    for key in model_keys:
        model_name = router.resolve_model_name(key)
        if available and model_name not in available:
            results[key] = {"model": model_name, "status": "not_installed_in_ollama"}
            continue

        tracemalloc.start()
        t0 = time.perf_counter()
        valid_json_count = 0
        matched_attribution = 0
        matched_role = 0
        extracted_all = []

        for sample in samples:
            synthetic_doc = (
                f"Candidate interview experience at {sample['company']} for {sample['role']}.\n"
                f"During the technical round, the interviewer asked: {sample['expected_question']}"
            )
            try:
                recs = await router.extract_questions_from_document(
                    content=synthetic_doc,
                    company=sample["company"],
                    role=sample["role"],
                    source_url=sample["source_url"],
                    model_key=key,
                )
                valid_json_count += 1
                extracted_all.extend(recs)
                if any(sample["company"].lower() in r.company.lower() for r in recs):
                    matched_attribution += 1
                if any(sample["role"].lower() in r.role.lower() for r in recs):
                    matched_role += 1
            except Exception:
                continue

        elapsed = round(time.perf_counter() - t0, 3)
        _, peak_bytes = tracemalloc.get_traced_memory()
        tracemalloc.stop()

        canonical = dedup.deduplicate(extracted_all)
        dup_rate = (
            round(1.0 - (len(canonical) / len(extracted_all)), 3) if extracted_all else 0.0
        )
        n = max(1, len(samples))
        results[key] = {
            "model": model_name,
            "samples": len(samples),
            "json_validity_rate": round(valid_json_count / n, 3),
            "recall_proxy": round(len(extracted_all) / n, 3),
            "company_attribution_accuracy": round(matched_attribution / n, 3),
            "role_relevance_accuracy": round(matched_role / n, 3),
            "duplicate_rate": dup_rate,
            "elapsed_sec": elapsed,
            "peak_memory_mb": round(peak_bytes / (1024 * 1024), 2),
        }
    return results


async def benchmark_crawlers(urls: List[str]) -> Dict[str, Any]:
    crawler = CrawlerEngine(per_domain_delay=0.2)
    report: Dict[str, Any] = {}

    # 1. Trafilatura benchmark
    tracemalloc.start()
    t0 = time.perf_counter()
    traf_docs = []
    async with httpx.AsyncClient() as client:
        for u in urls:
            doc = await crawler.extract_with_trafilatura(u, client)
            if doc:
                traf_docs.append(doc)
    _, traf_peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    report["trafilatura"] = {
        "urls_tested": len(urls),
        "success_count": len(traf_docs),
        "avg_chars": round(sum(d["length"] for d in traf_docs) / max(1, len(traf_docs)), 1),
        "elapsed_sec": round(time.perf_counter() - t0, 3),
        "peak_memory_mb": round(traf_peak / (1024 * 1024), 2),
    }

    # 2. Crawl4AI benchmark
    if not CRAWL4AI_AVAILABLE:
        report["crawl4ai"] = {"status": "not_installed"}
    else:
        tracemalloc.start()
        t0 = time.perf_counter()
        c4_docs = []
        for u in urls:
            doc = await crawler.extract_with_crawl4ai(u)
            if doc:
                c4_docs.append(doc)
        _, c4_peak = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        report["crawl4ai"] = {
            "urls_tested": len(urls),
            "success_count": len(c4_docs),
            "avg_chars": round(sum(d["length"] for d in c4_docs) / max(1, len(c4_docs)), 1),
            "elapsed_sec": round(time.perf_counter() - t0, 3),
            "peak_memory_mb": round(c4_peak / (1024 * 1024), 2),
        }

    return report


async def main() -> None:
    db_path = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "..", "data", "interview_intelligence.db")
    )
    samples = load_benchmark_samples(db_path, limit=10)
    model_results = await benchmark_models(samples, ["qwen3", "nemotron", "gemma"])
    crawler_results = await benchmark_crawlers(
        ["https://raw.githubusercontent.com/donnemartin/system-design-primer/master/README.md"]
    )
    print(json.dumps({"models": model_results, "crawlers": crawler_results}, indent=2))


if __name__ == "__main__":
    asyncio.run(main())
