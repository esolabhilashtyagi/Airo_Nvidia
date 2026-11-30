from unittest.mock import AsyncMock
from uuid import uuid4
import pytest
from httpx import AsyncClient

from app.schemas.module import RoadmapResponse
from app.services.coach_service import CoachService, GeneratedRoadmapStep


def test_roadmap_response_hides_internal_generation_digest():
    response = RoadmapResponse.model_validate({
        "id": uuid4(),
        "candidate_profile_id": uuid4(),
        "title": "Learning roadmap",
        "description": "Profile-based learning steps.\n[generation-context:v1:3af1147df86abbf8775e5ce2d6b2d59bc8fe176e2feec684fb5c23ce40e4ecf4]",
        "status": "active",
        "tasks": [],
    })

    assert response.description == "Profile-based learning steps."
    assert "generation-context" not in response.model_dump_json()


@pytest.mark.asyncio
async def test_roadmap_http_route_hides_internal_generation_digest(
    async_client: AsyncClient, candidate_headers: dict, monkeypatch
):
    monkeypatch.setattr(
        CoachService,
        "_generate_transition_steps",
        AsyncMock(return_value=[
            GeneratedRoadmapStep(title="Step 1", description="Learn foundational concepts in depth."),
            GeneratedRoadmapStep(title="Step 2", description="Hands-on practice with coding exercises."),
            GeneratedRoadmapStep(title="Step 3", description="Build production grade projects."),
            GeneratedRoadmapStep(title="Step 4", description="Advanced architectures and optimization."),
            GeneratedRoadmapStep(title="Step 5", description="Comprehensive revision and peer review."),
            GeneratedRoadmapStep(title="Step 6", description="Interview preparation and mock rounds."),
        ]),
    )
    res = await async_client.post("/api/v1/coach/roadmap/generate", headers=candidate_headers)
    assert res.status_code == 200, res.text
    data = res.json()["data"]
    assert "generation-context" not in (data.get("description") or "")
    assert "generation-context" not in res.text

    active_res = await async_client.get("/api/v1/modules/roadmap/active", headers=candidate_headers)
    assert active_res.status_code == 200, active_res.text
    active_data = active_res.json()["data"]
    assert "generation-context" not in (active_data.get("description") or "")
    assert "generation-context" not in active_res.text

