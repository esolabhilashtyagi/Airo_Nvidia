from contextlib import contextmanager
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
