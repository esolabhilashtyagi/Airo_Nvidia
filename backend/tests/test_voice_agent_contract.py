from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.services.voice_agent_client import bind_voice_input_hook, update_voice_session


@pytest.mark.asyncio
async def test_update_voice_session_matches_pdf_contract():
    mock_response = MagicMock()
    mock_response.raise_for_status = MagicMock()
    mock_response.json = MagicMock(
        return_value={
            "session_id": "interview_123",
            "session_token": "tok_abc",
            "message": "Session Updated Successfully",
        }
    )

    mock_client = AsyncMock()
    mock_client.post = AsyncMock(return_value=mock_response)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with patch("app.services.voice_agent_client.get_voice_agent_base_url", return_value="https://voice.example.com"):
        with patch("app.services.voice_agent_client.httpx.AsyncClient", return_value=mock_client):
            result = await update_voice_session(
                session_id="interview_123",
                session_token="tok_abc",
                resume_data="Senior Python Engineer",
                jd_data="FastAPI + PostgreSQL",
                interview_time_seconds=1800,
            )

    assert result["message"] == "Session Updated Successfully"
    call_args = mock_client.post.call_args
    assert call_args.args[0] == "https://voice.example.com/interview/session/update"
    assert call_args.kwargs["headers"] == {"session-id": "interview_123", "session-token": "tok_abc"}
    assert call_args.kwargs["files"]["resume_data"] == (None, "Senior Python Engineer")
    assert call_args.kwargs["files"]["jd_data"] == (None, "FastAPI + PostgreSQL")
    assert call_args.kwargs["files"]["interview_time"] == (None, "1800")


@pytest.mark.asyncio
async def test_bind_voice_input_hook_matches_pdf_contract():
    mock_response = MagicMock()
    mock_response.raise_for_status = MagicMock()
    mock_response.json = MagicMock(return_value={"status": "ok"})

    mock_client = AsyncMock()
    mock_client.post = AsyncMock(return_value=mock_response)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with patch("app.services.voice_agent_client.get_voice_agent_base_url", return_value="https://voice.example.com"):
        with patch("app.services.voice_agent_client.httpx.AsyncClient", return_value=mock_client):
            result = await bind_voice_input_hook(
                webrtc_id="peer_42",
                session_id="interview_123",
                voice_name="Gacrux",
                language="en-US",
            )

    assert result == {"status": "ok"}
    call_args = mock_client.post.call_args
    assert call_args.args[0] == "https://voice.example.com/input_hook"
    assert call_args.kwargs["json"] == {
        "webrtc_id": "peer_42",
        "voice_name": "Gacrux",
        "session_id": "interview_123",
        "language": "en-US",
    }
