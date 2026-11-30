import uuid
from pathlib import Path

import fitz
import pytest
from httpx import AsyncClient

from app.core.database import AsyncSessionLocal
from app.models.resume import ResumeAnalysis, ResumeSuggestion, SuggestionStatus
from app.services.resume_service import ResumeService
from tests.test_resumes import create_candidate, make_pdf, use_upload_directory


@pytest.mark.asyncio
async def test_enhanced_and_refined_resume_export_and_isolation(
    async_client: AsyncClient, monkeypatch, tmp_path: Path
):
    use_upload_directory(monkeypatch, tmp_path)
    owner = await create_candidate(async_client)
    other = await create_candidate(async_client)

    pdf_text = "\n".join([
        "Jordan Rivera",
        "Email: jordan@example.com",
        "Skills",
        "Python, FastAPI",
        "Experience",
        "Backend Engineer | Alpha Labs | 2022 - Present",
        "- Built legacy endpoints",
        "Projects",
        "Resume Only Project | Python",
        "Education",
        "B.Sc Computer Science, State Tech, 2022",
    ])
    upload = await async_client.post(
        "/api/v1/resumes/upload",
        headers=owner,
        files={"file": ("jordan.pdf", make_pdf(pdf_text), "application/pdf")},
    )
    assert upload.status_code == 201, upload.text
    resume_id = upload.json()["data"]["id"]

    # Seed accepted, rejected, and pending suggestions directly for deterministic testing
    async with AsyncSessionLocal() as db:
        analysis = ResumeAnalysis(
            resume_id=uuid.UUID(resume_id),
            overall_score=78.0,
        )
        db.add(analysis)
        await db.commit()
        await db.refresh(analysis)

        db.add_all([
            ResumeSuggestion(
                resume_analysis_id=analysis.id,
                category="experience",
                original_text="Built legacy endpoints",
                suggested_text="Architected high-throughput FastAPI microservices",
                status=SuggestionStatus.ACCEPTED,
            ),
            ResumeSuggestion(
                resume_analysis_id=analysis.id,
                category="experience",
                original_text="Alpha Labs",
                suggested_text="REJECTED_SECRET_TEXT",
                status=SuggestionStatus.REJECTED,
            ),
            ResumeSuggestion(
                resume_analysis_id=analysis.id,
                category="experience",
                original_text="Backend Engineer",
                suggested_text="PENDING_UNAPPROVED_TEXT",
                status=SuggestionStatus.PENDING,
            ),
        ])
        await db.commit()

    # 1. Enhanced PDF export
    exp_res = await async_client.get(f"/api/v1/resumes/{resume_id}/export", headers=owner)
    assert exp_res.status_code == 200, exp_res.text
    assert exp_res.headers["content-type"].startswith("application/pdf")
    assert "attachment; filename=" in exp_res.headers["content-disposition"]

    doc = fitz.open(stream=exp_res.content, filetype="pdf")
    exported_text = "\n".join(p.get_text() for p in doc)
    doc.close()
    assert "Architected high-throughput FastAPI microservices" in exported_text
    assert "REJECTED_SECRET_TEXT" not in exported_text
    assert "PENDING_UNAPPROVED_TEXT" not in exported_text

    # ATS round-trip: parser recovers main sections from exported PDF
    roundtrip = ResumeService.parse_resume_text(ResumeService.extract_text(exp_res.content, "application/pdf"))
    assert roundtrip["contact_info"].get("email") == "jordan@example.com"
    assert "Python" in roundtrip["skills"]
    assert len(roundtrip["experience"]) >= 1
    assert len(roundtrip["education"]) >= 1

    # Paywall & isolation checks
    docx_402 = await async_client.get(f"/api/v1/resumes/{resume_id}/export?format=docx", headers=owner)
    assert docx_402.status_code == 402
    assert (await async_client.get(f"/api/v1/resumes/{resume_id}/export", headers=other)).status_code == 404

    # 2. Update candidate profile with profile-only fields + conflict on location
    await async_client.post(
        "/api/v1/candidates/onboarding/step",
        headers=owner,
        json={"step": 5, "key_skills": ["Kubernetes", "Python"]},
    )
    await async_client.post(
        "/api/v1/candidates/onboarding/step",
        headers=owner,
        json={"step": 2, "location": "Austin, TX"},
    )

    preview_res = await async_client.get(f"/api/v1/resumes/{resume_id}/refined-preview", headers=owner)
    assert preview_res.status_code == 200, preview_res.text
    preview = preview_res.json()["data"]
    assert "Kubernetes" in preview["sections"]["skills"]
    assert "FastAPI" in preview["sections"]["skills"]
    assert preview["contact"]["location"] == "Austin, TX"
    assert preview["accepted_enhancements_count"] == 1
    assert any(p["name"].startswith("Resume Only Project") for p in preview["sections"]["projects"])

    # Export refined PDF
    ref_res = await async_client.post(
        f"/api/v1/resumes/{resume_id}/refined-export",
        headers=owner,
        json={"version": "latest", "template": "standard", "format": "pdf", "choices": {}},
    )
    assert ref_res.status_code == 200, ref_res.text
    ref_doc = fitz.open(stream=ref_res.content, filetype="pdf")
    ref_text = "\n".join(p.get_text() for p in ref_doc)
    ref_doc.close()
    assert "Kubernetes" in ref_text
    assert "Austin, TX" in ref_text
    assert "Resume Only Project" in ref_text

    # Isolation for refined endpoints
    assert (await async_client.get(f"/api/v1/resumes/{resume_id}/refined-preview", headers=other)).status_code == 404
    assert (await async_client.post(
        f"/api/v1/resumes/{resume_id}/refined-export",
        headers=other,
        json={"version": "latest", "template": "standard", "format": "pdf", "choices": {}},
    )).status_code == 404
