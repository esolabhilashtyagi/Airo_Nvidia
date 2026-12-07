"""
Dynamic Role Intelligence Engine.
Discovers domains, skills, subtopics, interview rounds, assessment formats,
terminology, and historical search queries for ANY (company, role) pair
without hardcoded role dictionaries or static category mappings.
"""

from datetime import datetime
import json
from typing import Any, Dict, List, Optional
from pydantic import ValidationError

from core.config import settings
from core.logging import logger
from database.extraction_schemas import DynamicRoleProfile


class DynamicRoleIntelligenceEngine:
    """Discovers role metadata and multi-angle historical search queries dynamically."""

    def __init__(self, llm_router: Optional[Any] = None):
        self.llm_router = llm_router

    def _build_discovery_prompt(
        self,
        company: str,
        role: str,
        source_snippets: Optional[List[str]] = None,
    ) -> str:
        current_year = datetime.utcnow().year
        start_year = current_year - settings.HISTORICAL_YEARS
        snippets_block = "\n".join(f"- {s[:300]}" for s in (source_snippets or [])[:8])

        return (
            f"Analyze the target role '{role}' at '{company}' using the provided public context "
            f"(if any) and general domain understanding. Do not assume it is a software role if it is "
            f"non-technical, hybrid, management, finance, operations, design, sales, or research.\n\n"
            f"Public snippets:\n{snippets_block or 'None provided yet.'}\n\n"
            f"Return strictly valid JSON matching these keys:\n"
            f"{{\n"
            f'  "domains": ["list of relevant domains/disciplines"],\n'
            f'  "skills": ["list of core skills/competencies"],\n'
            f'  "subtopics": ["list of specific subtopics"],\n'
            f'  "interview_rounds": ["typical interview stages/rounds for this role"],\n'
            f'  "assessment_formats": ["e.g. case study, whiteboard, live coding, portfolio review, behavioral"],\n'
            f'  "terminology": ["role-specific terms used by candidates in interview reports"],\n'
            f'  "experience_levels": ["e.g. Entry/Intern, Mid, Senior, Staff/Lead"],\n'
            f'  "search_queries": ["8 diverse historical search queries covering {start_year}-{current_year} interview experiences, rounds, and questions"]\n'
            f"}}"
        )

    def _build_evidence_driven_queries(
        self,
        company: str,
        role: str,
        discovered_terms: Optional[List[str]] = None,
    ) -> List[str]:
        """Builds diverse multi-angle historical search queries from role + discovered terms."""
        current_year = datetime.utcnow().year
        years = [str(y) for y in range(current_year, current_year - settings.HISTORICAL_YEARS, -1)]
        year_clause = " OR ".join(years)

        queries = [
            f'"{company}" "{role}" ("interview experience" OR "interview questions" OR "was asked") ({year_clause})',
            f'"{company}" "{role}" ("round 1" OR "round 2" OR "final round" OR "onsite") interview',
            f'"{company}" "{role}" ("case study" OR "technical round" OR "behavioral" OR "system design" OR "assignment")',
            f'"{company}" "{role}" site:reddit.com OR site:glassdoor.com OR site:ambitionbox.com OR site:leetcode.com',
            f'"{company}" "{role}" ("interview" AND ("questions" OR "asked")) filetype:pdf',
        ]
        for term in (discovered_terms or [])[:4]:
            clean_term = term.strip()
            if clean_term:
                queries.append(f'"{company}" "{role}" "{clean_term}" interview question')
        return list(dict.fromkeys(queries))

    async def discover_role_profile(
        self,
        company: str,
        role: str,
        source_snippets: Optional[List[str]] = None,
        model_name: Optional[str] = None,
    ) -> DynamicRoleProfile:
        """
        Dynamically discovers role structure via the configured LLM router.
        Never falls back to a hardcoded role-to-category dictionary; if AI is offline,
        returns an expandable evidence-based profile seeded strictly from input & snippets.
        """
        clean_company = company.strip()
        clean_role = role.strip()

        if self.llm_router is not None:
            prompt = self._build_discovery_prompt(clean_company, clean_role, source_snippets)
            try:
                raw_json, used_model = await self.llm_router.generate_json(
                    prompt=prompt,
                    system_prompt="You are an expert job-market analyst. Return only valid JSON.",
                    model_key=model_name,
                )
                if isinstance(raw_json, dict):
                    profile = DynamicRoleProfile(
                        company=clean_company,
                        role=clean_role,
                        domains=raw_json.get("domains") or [],
                        skills=raw_json.get("skills") or [],
                        subtopics=raw_json.get("subtopics") or [],
                        interview_rounds=raw_json.get("interview_rounds") or [],
                        assessment_formats=raw_json.get("assessment_formats") or [],
                        terminology=raw_json.get("terminology") or [],
                        experience_levels=raw_json.get("experience_levels") or [],
                        search_queries=raw_json.get("search_queries")
                        or self._build_evidence_driven_queries(clean_company, clean_role, raw_json.get("terminology")),
                        source_evidence=(source_snippets or [])[:5],
                        discovery_model=used_model,
                    )
                    return profile
            except (ValidationError, json.JSONDecodeError, Exception) as exc:
                logger.warning(f"Dynamic role discovery AI call failed for {clean_company}/{clean_role}: {exc}")

        return DynamicRoleProfile(
            company=clean_company,
            role=clean_role,
            domains=[],
            skills=[],
            subtopics=[],
            interview_rounds=[],
            assessment_formats=[],
            terminology=[],
            experience_levels=[],
            search_queries=self._build_evidence_driven_queries(clean_company, clean_role),
            source_evidence=(source_snippets or [])[:5],
            discovery_model="evidence_query_seed",
        )
