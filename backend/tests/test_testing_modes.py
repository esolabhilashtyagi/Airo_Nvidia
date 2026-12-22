import uuid
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.schemas.assessment import AssessmentConfigureRequest
from app.schemas.interview import InterviewSetupRequest
from app.services.interview_intelligence_bridge import InterviewIntelligenceBridge


def test_assessment_configure_request_question_source_modes():
    industry_id = uuid.uuid4()
    for mode in ("standard", "live_scrape", "gemini_hunt"):
        req = AssessmentConfigureRequest(
            industry_id=industry_id,
            company_name="NVIDIA",
            years_of_experience=4,
            question_source_mode=mode,
            job_description="Senior Python Engineer with CUDA & FastAPI",
        )
        assert req.question_source_mode == mode
        assert req.company_name == "NVIDIA"
        assert req.years_of_experience == 4

    with pytest.raises(ValueError):
        AssessmentConfigureRequest(
            industry_id=industry_id,
            question_source_mode="invalid_mode",
        )


@pytest.mark.asyncio
async def test_generate_job_description_fallback_includes_role_company_yoe_and_skills():
    with patch("app.services.interview_intelligence_bridge.InterviewIntelligenceBridge.discover_role_skills", new=AsyncMock(return_value=["Python", "FastAPI", "PostgreSQL"])):
        with patch("app.core.config.settings") as mock_settings:
            mock_settings.GEMINI_API_KEY = ""
            result = await InterviewIntelligenceBridge.generate_job_description(
                role="Backend Engineer",
                company="NVIDIA",
                years_of_experience=3,
                industry="Technology",
            )
    assert "Backend Engineer" in result["job_description"]
    assert "NVIDIA" in result["job_description"]
    assert "3+ years of experience" in result["job_description"]
    assert result["needed_skills"] == ["Python", "FastAPI", "PostgreSQL"]
    assert result["source"] == "fallback"


def test_interview_setup_request_question_source_modes():
    for mode in ("standard", "live_scrape", "gemini_hunt"):
        req = InterviewSetupRequest(
            job_role="Backend Engineer",
            target_company="NVIDIA",
            years_of_experience=5,
            question_source_mode=mode,
            job_description="Backend Engineer with Python and Distributed Systems",
        )
        assert req.question_source_mode == mode
        assert req.target_company == "NVIDIA"
        assert req.years_of_experience == 5
