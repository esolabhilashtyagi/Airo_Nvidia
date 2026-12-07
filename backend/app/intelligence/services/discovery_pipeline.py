"""
Historical Interview Question Discovery & Saturation Pipeline.
Coordinates Dynamic Role Intelligence, SearXNG + GitHub Discovery,
Crawl4AI + Trafilatura Crawling, Qwen3/Nemotron Extraction, and 3-Level Deduplication
without replacing existing working endpoints.
"""

from collections import Counter
from typing import Any, Dict, List, Optional

from agents.role_intelligence import DynamicRoleIntelligenceEngine
from collectors.crawler_engine import CrawlerEngine
from collectors.github_collector import GitHubRepoCollector
from collectors.open_web_collector import OpenWebCollector
from core.logging import logger
from database.extraction_schemas import (
    CanonicalQuestionRecord,
    CoverageMetrics,
    DynamicRoleProfile,
    ExtractedQuestionRecord,
    VerificationStatus,
)
from models.llm_router import ExtractionLLMRouter
from services.deduplicator import AdvancedDeduplicator


class HistoricalDiscoveryPipeline:
    """Runs multi-cycle historical discovery with coverage saturation tracking."""

    def __init__(
        self,
        llm_router: Optional[ExtractionLLMRouter] = None,
        crawler: Optional[CrawlerEngine] = None,
        open_collector: Optional[OpenWebCollector] = None,
        github_collector: Optional[GitHubRepoCollector] = None,
        deduplicator: Optional[AdvancedDeduplicator] = None,
    ):
        self.llm_router = llm_router or ExtractionLLMRouter()
        self.role_engine = DynamicRoleIntelligenceEngine(llm_router=self.llm_router)
        self.crawler = crawler or CrawlerEngine()
        self.open_collector = open_collector or OpenWebCollector()
        self.github_collector = github_collector or GitHubRepoCollector()
        self.deduplicator = deduplicator or AdvancedDeduplicator()

    async def run_discovery(
        self,
        company: str,
        role: str,
        max_cycles: int = 2,
        max_pages_per_query: int = 2,
        model_key: Optional[str] = None,
        validate_secondary_model: Optional[str] = None,
    ) -> Dict[str, Any]:
        role_profile: DynamicRoleProfile = await self.role_engine.discover_role_profile(
            company=company, role=role, model_name=model_key
        )

        all_raw_records: List[ExtractedQuestionRecord] = []
        new_per_cycle: List[int] = []
        total_discovered_urls = 0
        total_crawled = 0
        total_failed = 0
        unique_docs: Dict[str, Dict[str, Any]] = {}
        prev_canonical_count = 0

        for cycle in range(1, max_cycles + 1):
            queries = role_profile.search_queries[:6]
            discovered_meta = await self.open_collector.discover_with_metadata(
                queries=queries, max_pages_per_query=max_pages_per_query
            )
            urls = [item["url"] for item in discovered_meta]
            total_discovered_urls += len(urls)

            crawl_res = await self.crawler.crawl_many(urls)
            total_crawled += crawl_res["crawled_count"]
            total_failed += crawl_res["failed_count"]

            cycle_docs: List[Dict[str, Any]] = list(crawl_res["documents"])
            if cycle == 1:
                gh_docs = await self.github_collector.discover_and_collect(company=company, role=role)
                cycle_docs.extend(gh_docs)

            meta_by_url = {m["url"]: m for m in discovered_meta}
            for doc in cycle_docs:
                doc_url = doc["url"]
                if doc_url in unique_docs:
                    continue
                unique_docs[doc_url] = doc
                meta = meta_by_url.get(doc_url, {})
                try:
                    extracted = await self.llm_router.extract_questions_from_document(
                        content=doc["content"],
                        company=company,
                        role=role,
                        source_url=doc_url,
                        source_title=doc.get("title") or meta.get("title", ""),
                        publication_date=meta.get("publication_date"),
                        model_key=model_key,
                    )
                    if validate_secondary_model:
                        validated: List[ExtractedQuestionRecord] = []
                        for rec in extracted:
                            validated.append(
                                await self.llm_router.validate_with_secondary(
                                    rec, secondary_model_key=validate_secondary_model
                                )
                            )
                        extracted = validated
                    all_raw_records.extend(extracted)
                except Exception as exc:
                    logger.warning(f"Extraction failed for {doc_url}: {exc}")

            canonical = self.deduplicator.deduplicate(all_raw_records)
            new_this_cycle = len(canonical) - prev_canonical_count
            new_per_cycle.append(max(0, new_this_cycle))
            prev_canonical_count = len(canonical)

            if cycle > 1 and new_this_cycle == 0:
                break

        final_canonical: List[CanonicalQuestionRecord] = self.deduplicator.deduplicate(all_raw_records)
        year_counts = Counter()
        cat_counts = Counter()
        supported_count = 0
        for canon in final_canonical:
            if canon.primary_record.verification_status == VerificationStatus.SOURCE_SUPPORTED:
                supported_count += 1
            cat_counts[canon.primary_record.category or "unknown"] += 1
            for y in canon.years_observed:
                year_counts[str(y)] += 1

        metrics = CoverageMetrics(
            company=company,
            role=role,
            cycle=len(new_per_cycle),
            total_discovered_urls=total_discovered_urls,
            crawled_urls=total_crawled,
            failed_urls=total_failed,
            unique_source_documents=len(unique_docs),
            extracted_candidates=len(all_raw_records),
            unique_canonical_questions=len(final_canonical),
            source_supported_questions=supported_count,
            new_questions_per_cycle=new_per_cycle,
            year_wise_coverage=dict(year_counts),
            category_wise_coverage=dict(cat_counts),
            should_continue=bool(new_per_cycle and new_per_cycle[-1] > 0),
        )

        return {
            "role_profile": role_profile,
            "canonical_questions": final_canonical,
            "coverage": metrics,
        }
