import pytest
import uuid
from unittest.mock import AsyncMock
from httpx import AsyncClient
from unittest.mock import AsyncMock

from app.services.learning_resources import LearningResourceService


@pytest.mark.asyncio
async def test_modules_and_lessons(async_client: AsyncClient, candidate_headers: dict):
    # 1. List modules
    mod_res = await async_client.get("/api/v1/modules", headers=candidate_headers)
    assert mod_res.status_code == 200
    modules = mod_res.json()["data"]
    assert len(modules) > 0
    mod = modules[0]

    # 2. Get module detail
    detail_res = await async_client.get(f"/api/v1/modules/{mod['id']}", headers=candidate_headers)
    assert detail_res.status_code == 200
    detail = detail_res.json()["data"]
    assert len(detail["lessons"]) > 0
    lesson = detail["lessons"][0]

    # 3. Complete lesson
    comp_res = await async_client.post(
        f"/api/v1/modules/{mod['id']}/lessons/{lesson['id']}/complete",
        headers=candidate_headers
    )
    assert comp_res.status_code == 200
    updated_mod = comp_res.json()["data"]
    assert updated_mod["completion_percentage"] > 0
    assert lesson["id"] in updated_mod["completed_lesson_ids"]
    if len(detail["lessons"]) > 1:
        assert updated_mod["completion_percentage"] < 100


@pytest.mark.asyncio
async def test_active_roadmap_lookup_excludes_superseded_records():
    class EmptyResult:
        def scalars(self):
            return self

        def first(self):
            return None

    db = AsyncMock()
    db.execute.return_value = EmptyResult()

    assert await ModuleService.get_candidate_roadmap(db, uuid.uuid4()) is None
    statement = db.execute.await_args.args[0]
    assert "roadmaps.status =" in str(statement)
    assert "active" in statement.compile().params.values()


@pytest.mark.asyncio
async def test_learning_module_resources_use_module_topic_and_require_access(async_client, candidate_headers, monkeypatch):
    modules = (await async_client.get("/api/v1/modules", headers=candidate_headers)).json()["data"]
    module = modules[0]
    search = AsyncMock(return_value={"articles": [], "videos": [], "article_status": "available", "video_status": "unavailable_api_key_required"})
    monkeypatch.setattr(LearningResourceService, "search", search)
    response = await async_client.get(
        "/api/v1/coach/resources",
        params={"topic": module["title"], "recent_years": 2},
        headers=candidate_headers,
    )
    assert response.status_code == 200
    assert search.await_args.args[0] == module["title"]
    assert search.await_args.kwargs["recent_years"] == 2
    no_auth = await async_client.get("/api/v1/coach/resources", params={"topic": module["title"]})
    assert no_auth.status_code == 401


@pytest.mark.asyncio
async def test_explore_broad_topic_returns_subtopics_and_resources(async_client, candidate_headers, monkeypatch):
    mock_res = AsyncMock(return_value={
        "blogs": [{"title": "Intro Blog", "url": "https://dev.to/example", "source": "Dev.to", "resource_type": "blog", "metadata": "5 min read"}],
        "courses": [{"title": "Intro Course", "url": "https://www.coursera.org/search?query=test", "source": "Coursera", "resource_type": "course", "metadata": "Guided course"}],
        "videos": [{"title": "Intro Video", "url": "https://www.youtube.com/results?search_query=test", "source": "YouTube", "resource_type": "video", "metadata": "Video tutorials"}],
    })
    monkeypatch.setattr(LearningResourceService, "search_subtopic_resources", mock_res)
    response = await async_client.post(
        "/api/v1/modules/explore-topic",
        headers=candidate_headers,
        json={"broad_topic": "Distributed Systems", "subtopic_count": 3},
    )
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["broad_topic"] == "Distributed Systems"
    assert len(data["subtopics"]) == 3
    for sub in data["subtopics"]:
        assert len(sub["blogs"]) >= 1
        assert len(sub["courses"]) >= 1
        assert len(sub["videos"]) >= 1
    no_auth = await async_client.post("/api/v1/modules/explore-topic", json={"broad_topic": "Distributed Systems"})
    assert no_auth.status_code == 401


@pytest.mark.asyncio
async def test_modules_search_pagination_and_dynamic_subtopics(async_client, candidate_headers, monkeypatch):
    # 1. Search and pagination headers on /modules
    all_res = await async_client.get("/api/v1/modules", headers=candidate_headers)
    assert all_res.status_code == 200
    all_mods = all_res.json()["data"]
    assert int(all_res.headers["x-total-count"]) == len(all_mods)

    if all_mods:
        first_title = all_mods[0]["title"]
        filtered = await async_client.get(
            "/api/v1/modules",
            params={"q": first_title[:6], "limit": 1, "offset": 0},
            headers=candidate_headers,
        )
        assert filtered.status_code == 200
        assert len(filtered.json()["data"]) <= 1
        assert int(filtered.headers["x-total-count"]) >= 1

    # 2. Explore topic WITHOUT subtopic_count (dynamic 3-8), partial resource failure resilience, and cache hit
    call_count = 0

    async def flaky_resources(subtopic_title: str, **_kwargs):
        nonlocal call_count
        call_count += 1
        if call_count == 2:
            raise RuntimeError("Transient network error")
        return {
            "blogs": [{"title": f"Blog {subtopic_title}", "url": "https://dev.to/example", "source": "Dev.to", "resource_type": "blog", "metadata": "5 min"}],
            "courses": [],
            "videos": [],
        }

    monkeypatch.setattr(LearningResourceService, "search_subtopic_resources", flaky_resources)
    dyn_res = await async_client.post(
        "/api/v1/modules/explore-topic",
        headers=candidate_headers,
        json={"broad_topic": "Microservices Observability"},
    )
    assert dyn_res.status_code == 200, dyn_res.text
    dyn_data = dyn_res.json()["data"]
    assert 3 <= len(dyn_data["subtopics"]) <= 8
    first_calls = call_count

    # Second call hits in-process TTL cache -> zero additional resource calls
    cached_res = await async_client.post(
        "/api/v1/modules/explore-topic",
        headers=candidate_headers,
        json={"broad_topic": "Microservices Observability"},
    )
    assert cached_res.status_code == 200
    assert call_count == first_calls
