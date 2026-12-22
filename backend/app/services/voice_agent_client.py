"""Client helper for the external FastRTC/Gemini Voice Agent API contract.

Implements:
- POST {BASE}/interview/session/update  (headers: session-id, session-token; multipart/form-data: resume_data, jd_data, interview_time)
- POST {BASE}/input_hook                (JSON: webrtc_id, voice_name, session_id, language)
"""

from __future__ import annotations

from typing import Any, Dict, Optional

import httpx

from app.core.config import settings


def get_voice_agent_base_url() -> str:
    return (getattr(settings, "VOICE_AGENT_BASE_URL", "") or "").strip().rstrip("/")


def is_voice_agent_configured() -> bool:
    return bool(get_voice_agent_base_url())


async def update_voice_session(
    *,
    session_id: str,
    session_token: str,
    resume_data: str,
    jd_data: str,
    interview_time_seconds: Optional[int] = None,
    timeout_seconds: float = 20.0,
) -> Dict[str, Any]:
    """Call POST {BASE}/interview/session/update using multipart/form-data and session headers."""
    base_url = get_voice_agent_base_url()
    if not base_url:
        raise ValueError("VOICE_AGENT_BASE_URL is not configured")
    if not session_id or not session_token:
        raise ValueError("session_id and session_token are required")

    form_data: Dict[str, Any] = {
        "resume_data": (None, resume_data or "Candidate profile"),
        "jd_data": (None, jd_data or "Mock interview role"),
    }
    if interview_time_seconds is not None and interview_time_seconds > 0:
        form_data["interview_time"] = (None, str(int(interview_time_seconds)))

    headers = {
        "session-id": session_id,
        "session-token": session_token,
    }
    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        response = await client.post(
            f"{base_url}/interview/session/update",
            headers=headers,
            files=form_data,
        )
        response.raise_for_status()
        return response.json()


async def bind_voice_input_hook(
    *,
    webrtc_id: str,
    session_id: str,
    voice_name: str = "Gacrux",
    language: str = "en-US",
    timeout_seconds: float = 15.0,
) -> Dict[str, Any]:
    """Call POST {BASE}/input_hook after POST {BASE}/webrtc/offer has negotiated the peer."""
    base_url = get_voice_agent_base_url()
    if not base_url:
        raise ValueError("VOICE_AGENT_BASE_URL is not configured")

    payload = {
        "webrtc_id": webrtc_id,
        "voice_name": voice_name,  # Server binds hardcoded "Gacrux"
        "session_id": session_id,
        "language": language,
    }
    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        response = await client.post(
            f"{base_url}/input_hook",
            json=payload,
        )
        response.raise_for_status()
        return response.json()
