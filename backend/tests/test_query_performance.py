from contextlib import contextmanager
from uuid import uuid4
import pytest
from httpx import AsyncClient
from sqlalchemy import event

from app.core.database import async_engine


@contextmanager
def count_sql_statements():
    statements: list[str] = []

    def _before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        statements.append(statement)

    event.listen(async_engine.sync_engine, "before_cursor_execute", _before_cursor_execute)
    try:
        yield statements
    finally:
        event.remove(async_engine.sync_engine, "before_cursor_execute", _before_cursor_execute)


@pytest.mark.asyncio
async def test_measure_baseline_query_counts_and_response_shapes(
    async_client: AsyncClient, candidate_headers: dict
):
    endpoints = [
        ("GET /api/v1/auth/me", "/api/v1/auth/me", candidate_headers),
        ("GET /api/v1/industries", "/api/v1/industries", None),
        ("GET /api/v1/resumes", "/api/v1/resumes", candidate_headers),
        ("GET /api/v1/candidates/profile", "/api/v1/candidates/profile", candidate_headers),
        ("GET /api/v1/dashboard/overview", "/api/v1/dashboard/overview", candidate_headers),
        ("GET /api/v1/modules", "/api/v1/modules", candidate_headers),
        ("GET /api/v1/questions", "/api/v1/questions", candidate_headers),
    ]

    counts: dict[str, int] = {}
    for label, path, headers in endpoints:
        with count_sql_statements() as stmts:
            res = await async_client.get(path, headers=headers)
        assert res.status_code == 200, f"{label} failed: {res.status_code} {res.text}"
        counts[label] = len(stmts)

    print("\nMeasured SQL counts:", counts)
    assert counts["GET /api/v1/auth/me"] <= 2
    assert counts["GET /api/v1/resumes"] <= 6
    assert counts["GET /api/v1/candidates/profile"] <= 8
    assert counts["GET /api/v1/dashboard/overview"] <= 9
    assert counts["GET /api/v1/modules"] <= 11
    assert counts["GET /api/v1/questions"] <= 11


@pytest.mark.asyncio
async def test_industries_cache_headers_etag_and_immediate_admin_visibility(
    async_client: AsyncClient, admin_headers: dict
):
    first = await async_client.get("/api/v1/industries")
    assert first.status_code == 200
    assert first.headers.get("cache-control") == "private, max-age=300"
    etag = first.headers.get("etag")
    assert etag and etag.startswith('W/"')

    # Conditional request with matching ETag returns 304 Not Modified
    not_modified = await async_client.get("/api/v1/industries", headers={"If-None-Match": etag})
    assert not_modified.status_code == 304
    assert not_modified.headers.get("etag") == etag

    # Admin adds a job role -> immediately visible & invalidates ETag
    industries = first.json()["data"]
    assert len(industries) > 0
    industry_id = industries[0]["id"]
    role_name = f"zz_test_cache_role_{uuid4().hex[:8]}"
    created = await async_client.post(
        "/api/v1/question-taxonomy/manage",
        headers=admin_headers,
        json={"kind": "job_role", "name": role_name, "industry_id": industry_id},
    )
    assert created.status_code == 201, created.text

    after_edit = await async_client.get("/api/v1/industries", headers={"If-None-Match": etag})
    assert after_edit.status_code == 200
    new_etag = after_edit.headers.get("etag")
    assert new_etag and new_etag != etag
    target_ind = next(ind for ind in after_edit.json()["data"] if ind["id"] == industry_id)
    assert any(r["title"] == role_name for r in target_ind["job_roles"])
