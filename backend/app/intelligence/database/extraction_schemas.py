"""
Evidence-based Pydantic schemas for the Question Discovery, Extraction,
Dynamic Role Intelligence, and Coverage Saturation engines.
"""

from datetime import datetime
from enum import Enum
from typing import Dict, List, Optional
from pydantic import BaseModel, Field, field_validator


class VerificationStatus(str, Enum):
    SOURCE_SUPPORTED = "Source-supported actual interview question"
    INCOMPLETE_DETAILS = "Reported question with incomplete details"
    GENERIC_PREP = "Generic preparation question"
    UNVERIFIED = "Unverified question"


class DateConfidence(str, Enum):
    EXACT = "exact"
    MONTH = "month"
    YEAR = "year"
    UNKNOWN = "unknown"


class ExtractedQuestionRecord(BaseModel):
    """Strict evidence-grounded schema for an extracted interview question."""

    company: str = Field(..., min_length=1)
    role: str = Field(..., min_length=1)
    question: str = Field(..., min_length=8)
    category: str = Field(default="unknown")
    subcategory: str = Field(default="unknown")
    topic: str = Field(default="unknown")
    interview_round: str = Field(default="unknown")
    experience_level: str = Field(default="unknown")
    question_type: str = Field(default="unknown")
    difficulty: str = Field(default="unknown")
    publication_date: Optional[str] = None
    interview_date: Optional[str] = None
    year_asked: Optional[int] = None
    date_confidence: DateConfidence = DateConfidence.UNKNOWN
    source_url: str = Field(..., min_length=1)
    source_title: str = Field(default="")
    supporting_evidence: str = Field(default="")
    company_attribution: str = Field(default="unknown")
    confidence_score: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    verification_status: VerificationStatus = VerificationStatus.UNVERIFIED

    @field_validator("question")
    @classmethod
    def validate_question_completeness(cls, value: str) -> str:
        cleaned = " ".join(value.split()).strip()
        if len(cleaned) < 8:
            raise ValueError("Extracted question is too short to be complete.")
        return cleaned

    @field_validator("year_asked")
    @classmethod
    def validate_year_asked(cls, value: Optional[int]) -> Optional[int]:
        if value is None:
            return None
        current_year = datetime.utcnow().year
        if value < current_year - 10 or value > current_year + 1:
            return None
        return value


class QuestionOccurrence(BaseModel):
    """Tracks each historical sighting of a canonical question across sources/years."""

    source_url: str
    source_title: str = ""
    company: str
    role: str
    publication_date: Optional[str] = None
    interview_date: Optional[str] = None
    year_asked: Optional[int] = None
    supporting_evidence: str = ""
    verification_status: VerificationStatus = VerificationStatus.UNVERIFIED


class CanonicalQuestionRecord(BaseModel):
    """Canonical deduplicated question retaining all historical occurrences."""

    canonical_id: str
    normalized_text: str
    primary_record: ExtractedQuestionRecord
    occurrences: List[QuestionOccurrence] = Field(default_factory=list)
    occurrence_count: int = 1
    years_observed: List[int] = Field(default_factory=list)


class DynamicRoleProfile(BaseModel):
    """Dynamically discovered role structure (zero hardcoded role mappings)."""

    company: str
    role: str
    domains: List[str] = Field(default_factory=list)
    skills: List[str] = Field(default_factory=list)
    subtopics: List[str] = Field(default_factory=list)
    interview_rounds: List[str] = Field(default_factory=list)
    assessment_formats: List[str] = Field(default_factory=list)
    terminology: List[str] = Field(default_factory=list)
    experience_levels: List[str] = Field(default_factory=list)
    search_queries: List[str] = Field(default_factory=list)
    source_evidence: List[str] = Field(default_factory=list)
    discovery_model: str = "unknown"


class CoverageMetrics(BaseModel):
    """Saturation and yield tracking across discovery cycles."""

    company: str
    role: str
    cycle: int = 1
    total_discovered_urls: int = 0
    crawled_urls: int = 0
    failed_urls: int = 0
    unique_source_documents: int = 0
    extracted_candidates: int = 0
    unique_canonical_questions: int = 0
    source_supported_questions: int = 0
    new_questions_per_cycle: List[int] = Field(default_factory=list)
    year_wise_coverage: Dict[str, int] = Field(default_factory=dict)
    category_wise_coverage: Dict[str, int] = Field(default_factory=dict)
    should_continue: bool = True
