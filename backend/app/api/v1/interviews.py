import uuid
from typing import Any
from fastapi import APIRouter, Body, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_candidate_profile
from app.core.config import settings
from app.core.database import get_async_db
from app.models.candidate import CandidateProfile
from app.schemas.common import APIResponse
from app.schemas.interview import (
    InterviewReportResponse, InterviewRespondRequest,
    InterviewSessionResponse, InterviewSetupRequest
)
from app.services.interview_intelligence_bridge import InterviewIntelligenceBridge
from app.services.interview_service import InterviewService
from app.services.voice_agent_client import (
    bind_voice_input_hook,
    get_voice_agent_base_url,
    is_voice_agent_configured,
    update_voice_session,
)
from app.models.interview import MockInterview

router = APIRouter(prefix="/interviews", tags=["AI Mock Interviews"])


@router.get("/history", response_model=APIResponse[list[dict]])
async def interview_history(
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
    db: AsyncSession = Depends(get_async_db),
):
    rows = await InterviewService.get_history(db, candidate_profile.id)
    return APIResponse(data=[{
        "id": row.id, "job_role": row.job_role, "target_company": row.target_company,
        "interview_round": row.interview_round, "status": row.status,
        "evaluation_status": row.evaluation_status, "created_at": row.created_at,
    } for row in rows], message="Interview history retrieved")


@router.get("/{interview_id}", response_model=APIResponse[InterviewSessionResponse])
async def get_interview_session(
    interview_id: uuid.UUID,
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
    db: AsyncSession = Depends(get_async_db),
):
    session = await InterviewService.get_session(db, interview_id, candidate_profile.id)
    return APIResponse(data=session, message="Interview session retrieved")


@router.post("/generate-jd", response_model=APIResponse[dict])
async def generate_interview_jd(
    job_role: str = Body(..., min_length=2, max_length=255),
    target_company: str | None = Body(default=None, max_length=255),
    years_of_experience: int | None = Body(default=None, ge=0, le=50),
    industry: str | None = Body(default=None, max_length=255),
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
):
    jd_payload = await InterviewIntelligenceBridge.generate_job_description(
        role=job_role,
        company=target_company,
        years_of_experience=years_of_experience,
        industry=industry,
    )
    return APIResponse(data=jd_payload, message="Job description generated successfully")


@router.post("/setup", response_model=APIResponse[InterviewSessionResponse], status_code=status.HTTP_201_CREATED)
async def setup_interview(
    request: InterviewSetupRequest,
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
    db: AsyncSession = Depends(get_async_db)
):
    session = await InterviewService.setup_and_start_interview(db, candidate_profile, request)
    return APIResponse(data=session, message="Mock interview started")


@router.post("/{interview_id}/voice-session", response_model=APIResponse[dict])
async def init_voice_session(
    interview_id: uuid.UUID,
    jd_data: str | None = Body(default=None, max_length=20000),
    resume_data: str | None = Body(default=None, max_length=20000),
    interview_time: int | None = Body(default=None, ge=60, le=7200),
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
    db: AsyncSession = Depends(get_async_db),
):
    session = await InterviewService.get_session(db, interview_id, candidate_profile.id)
    if not is_voice_agent_configured():
        return APIResponse(
            data={
                "voice_agent_enabled": False,
                "reason": "VOICE_AGENT_BASE_URL is not configured; using browser voice conversation fallback.",
            },
            message="Voice agent not configured; browser fallback enabled",
        )

    # session/update stores the exact session-id header in Redis, whereas input_hook
    # prepends "interview_" when looking it up. Store under "interview_<id>" and
    # return the raw "<id>" to the frontend so both sides hit the exact same Redis key.
    session_id = str(interview_id)
    redis_session_id = f"interview_{interview_id}"
    session_token = str(uuid.uuid4())
    effective_resume = (resume_data or "").strip() or (
        f"Candidate: {getattr(candidate_profile, 'target_role', '') or session.job_role}. "
        f"Skills: {', '.join(str(s) for s in (getattr(candidate_profile, 'key_skills', None) or [])[:30]) or 'General'}."
    )
    effective_jd = (jd_data or "").strip() or f"Role: {session.job_role}. Company: {session.target_company or 'Leading tech company'}. Round: {session.interview_round}."
    effective_time = interview_time or 1800

    upstream = await update_voice_session(
        session_id=redis_session_id,
        session_token=session_token,
        resume_data=effective_resume,  
        jd_data=effective_jd,
        interview_time_seconds=effective_time,
    )
    ice_servers: list[dict[str, Any]] = [
        {"urls": ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"]}
    ]
    turn_urls = [u.strip() for u in (settings.WEBRTC_TURN_URLS or "").split(",") if u.strip()]
    if turn_urls:
        turn_entry: dict[str, Any] = {"urls": turn_urls}
        if settings.WEBRTC_TURN_USERNAME:
            turn_entry["username"] = settings.WEBRTC_TURN_USERNAME
        if settings.WEBRTC_TURN_CREDENTIAL:
            turn_entry["credential"] = settings.WEBRTC_TURN_CREDENTIAL
        ice_servers.append(turn_entry)

    return APIResponse(
        data={
            "voice_agent_enabled": True,
            "base_url": get_voice_agent_base_url(),
            "session_id": session_id,
            "session_token": upstream.get("session_token", session_token),
            "voice_name": "Gacrux",
            "language": "en-US",
            "ice_servers": ice_servers,
            "message": upstream.get("message", "Session Updated Successfully"),
        },
        message="Voice agent session initialized",
    )
    
    
@router.post("/{interview_id}/voice-input-hook", response_model=APIResponse[dict])
async def bind_voice_session_hook(
    interview_id: uuid.UUID,
    webrtc_id: str = Body(..., min_length=1),
    session_id: str | None = Body(default=None),
    voice_name: str = Body(default="Gacrux"),
    language: str = Body(default="en-US"),
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
    db: AsyncSession = Depends(get_async_db),
):
    await InterviewService.get_session(db, interview_id, candidate_profile.id)
    if not is_voice_agent_configured():
        return APIResponse(
            data={"status": "fallback", "voice_agent_enabled": False},
            message="Voice agent not configured",
        )
    effective_session_id = (session_id or str(interview_id)).strip()
    if effective_session_id.startswith("interview_"):
        effective_session_id = effective_session_id[len("interview_"):]
    result = await bind_voice_input_hook(
        webrtc_id=webrtc_id,
        session_id=effective_session_id,
        voice_name=voice_name,
        language=language,
    )
    return APIResponse(data=result, message="Voice WebRTC peer bound via input_hook")


@router.post("/{interview_id}/respond", response_model=APIResponse[Any])
async def respond_to_question(
    interview_id: uuid.UUID,
    request: InterviewRespondRequest,
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
    db: AsyncSession = Depends(get_async_db)
):
    session = await InterviewService.respond_to_question(db, interview_id, candidate_profile.id, request)
    return APIResponse(data=session, message="Response processed")


@router.post("/{interview_id}/conclude", response_model=APIResponse[InterviewReportResponse])
async def conclude_interview(
    interview_id: uuid.UUID,
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
    db: AsyncSession = Depends(get_async_db)
):
    report = await InterviewService.conclude_interview(db, interview_id, candidate_profile.id)
    return APIResponse(data=report, message="Interview concluded and evaluated")


@router.get("/{interview_id}/report", response_model=APIResponse[InterviewReportResponse])
async def get_report(
    interview_id: uuid.UUID,
    candidate_profile: CandidateProfile = Depends(get_current_candidate_profile),
    db: AsyncSession = Depends(get_async_db)
):
    report = await InterviewService.get_report(db, interview_id, candidate_profile.id)
    return APIResponse(data=report, message="Interview report retrieved")
