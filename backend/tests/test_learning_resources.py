import httpx
import pytest

from app.core.config import settings
from app.services.learning_resources import LearningResourceService


@pytest.mark.asyncio
async def test_resources_use_articles_and_rank_youtube_by_actual_counts(monkeypatch):
    monkeypatch.setattr(settings, "YOUTUBE_API_KEY", "synthetic-test-key")
    observed = []

    async def mock_articles(*_args, **_kwargs):
        return ([{"title": "A review of people analytics", "url": "https://engineering.example.org/people-analytics", "source": "OpenAlex", "publication_year": 2023, "citation_count": 10}], "available")
    monkeypatch.setattr(LearningResourceService, "_search_articles", staticmethod(mock_articles))

    def handler(request):
        observed.append(request)
        if request.url.path.endswith("/search"):
            assert request.headers["x-goog-api-key"] == "synthetic-test-key"
            assert "key" not in request.url.params
            return httpx.Response(200, json={"items": [
                {"id": {"videoId": "first123456"}}, {"id": {"videoId": "second12345"}},
            ]})
        return httpx.Response(200, json={"items": [
            {"id": "first123456", "snippet": {"title": "First", "channelTitle": "Channel"}, "statistics": {"viewCount": "20"}},
            {"id": "second12345", "snippet": {"title": "Second", "channelTitle": "Channel"}, "statistics": {"viewCount": "200"}},
        ]})

    transport = httpx.MockTransport(handler)
    client_class = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: client_class(transport=transport, **kwargs))

    result = await LearningResourceService.search("people analytics", "HR Generalist", limit=20)

    assert result["article_status"] == "available"
    assert result["articles"][0]["url"] == "https://engineering.example.org/people-analytics"
    assert result["videos"][0]["url"].endswith("second12345")
    assert result["videos"][0]["view_count"] == 200
    assert len(result["videos"]) == 2
    assert len(observed) == 2


@pytest.mark.asyncio
async def test_failed_youtube_api_search_falls_back_to_youtube_web_search(monkeypatch):
    async def mock_devto(*_args, **_kwargs):
        return []
    async def mock_articles(*_args, **_kwargs):
        return ([], "available")
    async def mock_unavailable_api(*_args, **_kwargs):
        return ([], "unavailable")
    async def mock_web_search(*_args, **_kwargs):
        return [{
            "title": "Fallback web video",
            "url": "https://www.youtube.com/watch?v=fallback123",
            "channel": "TechChannel",
            "view_count": 5000,
            "views_label": "5K views",
            "source": "TechChannel",
        }]

    monkeypatch.setattr(LearningResourceService, "_search_devto_blogs", staticmethod(mock_devto))
    monkeypatch.setattr(LearningResourceService, "_search_articles", staticmethod(mock_articles))
    monkeypatch.setattr(LearningResourceService, "_search_videos", staticmethod(mock_unavailable_api))
    monkeypatch.setattr(LearningResourceService, "_search_youtube_web", staticmethod(mock_web_search))

    result = await LearningResourceService.search_subtopic_resources("System Design", "Backend")

    assert len(result["videos"]) == 1
    assert result["videos"][0]["title"] == "Fallback web video"
    assert result["videos"][0]["url"] == "https://www.youtube.com/watch?v=fallback123"
    assert result["videos"][0]["metadata"] == "5K views"


@pytest.mark.asyncio
async def test_videos_are_reported_unavailable_without_api_key(monkeypatch):
    monkeypatch.setattr(settings, "YOUTUBE_API_KEY", "")
    async def mock_articles(*_args, **_kwargs):
        return ([], "available")
    monkeypatch.setattr(LearningResourceService, "_search_articles", staticmethod(mock_articles))

    result = await LearningResourceService.search("human resources", "HR Generalist")

    assert result["videos"] == []
    assert result["video_status"] == "unavailable_api_key_required"


@pytest.mark.asyncio
async def test_search_subtopic_resources_supplies_curated_fallbacks_when_external_indexes_empty(monkeypatch):
    async def empty_devto(*_args, **_kwargs):
        return []
    async def empty_articles(*_args, **_kwargs):
        return ([], "available")
    async def empty_videos(*_args, **_kwargs):
        return ([], "available")
    async def empty_web_videos(*_args, **_kwargs):
        return []

    monkeypatch.setattr(LearningResourceService, "_search_devto_blogs", staticmethod(empty_devto))
    monkeypatch.setattr(LearningResourceService, "_search_articles", staticmethod(empty_articles))
    monkeypatch.setattr(LearningResourceService, "_search_videos", staticmethod(empty_videos))
    monkeypatch.setattr(LearningResourceService, "_search_youtube_web", staticmethod(empty_web_videos))

    result = await LearningResourceService.search_subtopic_resources("Database Sharding", "Databases")

    assert len(result["blogs"]) >= 1
    assert any("freecodecamp.org" in blog["url"] for blog in result["blogs"])
    assert len(result["courses"]) == 2
    assert any("coursera.org" in course["url"] for course in result["courses"])
    assert any("ocw.mit.edu" in course["url"] for course in result["courses"])
    assert len(result["videos"]) >= 1
    assert any("youtube.com/results" in video["url"] for video in result["videos"])


@pytest.mark.asyncio
async def test_resources_cap_results_deduplicate_and_apply_recency(monkeypatch):
    monkeypatch.setattr(settings, "YOUTUBE_API_KEY", "synthetic-test-key")

    def handler(request):
        if "openalex" in str(request.url):
            assert "from_publication_date:" in request.url.params.get("filter", "")
            return httpx.Response(200, json={"results": [
                {"display_name": f"Article {i}", "doi": f"https://doi.org/10.1000/{i}", "publication_year": 2024, "cited_by_count": 10 * i}
                for i in range(10)
            ]})
        if request.url.path.endswith("/search"):
            assert "publishedAfter" in request.url.params
            assert int(request.url.params["maxResults"]) > 5
            return httpx.Response(200, json={"items": [
                {"id": {"videoId": "first123456"}}, {"id": {"videoId": "first123456"}},
                {"id": {"videoId": "second12345"}}, {"id": {"videoId": "bad&redirect=1"}},
            ]})
        assert request.url.params["id"] == "first123456,second12345"
        return httpx.Response(200, json={"items": [
            {"id": "first123456", "snippet": {"title": "First"}, "statistics": {"viewCount": "20"}},
            {"id": "second12345", "snippet": {"title": "Second"}, "statistics": {"viewCount": "200"}},
        ]})

    client_class = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: client_class(transport=httpx.MockTransport(handler), **kwargs))

    result = await LearningResourceService.search("HR analytics", "HR Generalist", limit=10, recent_years=2)
    assert len(result["articles"]) == 5
    assert len({item["url"] for item in result["articles"]}) == 5
    assert len(result["videos"]) == 2
    assert result["videos"][0]["view_count"] == 200
    assert result["recent_years"] == 2
    assert result["retrieved_at"]


def test_parse_view_count_formats():
    assert LearningResourceService._parse_view_count("1.2K views") == 1200
    assert LearningResourceService._parse_view_count("3.5M views") == 3500000
    assert LearningResourceService._parse_view_count("2B views") == 2000000000
    assert LearningResourceService._parse_view_count("500 views") == 500
    assert LearningResourceService._parse_view_count("0 views") == 0
    assert LearningResourceService._parse_view_count("") == 0
    assert LearningResourceService._parse_view_count("no views available") == 0


@pytest.mark.asyncio
async def test_search_youtube_web_extracts_and_ranks_videos(monkeypatch):
    import json
    yt_data = {
        "contents": {
            "twoColumnSearchResultsRenderer": {
                "primaryContents": {
                    "sectionListRenderer": {
                        "contents": [{
                            "itemSectionRenderer": {
                                "contents": [
                                    {
                                        "videoRenderer": {
                                            "videoId": "vid_low",
                                            "title": {"runs": [{"text": "Low Views Video"}]},
                                            "ownerText": {"runs": [{"text": "Low Channel"}]},
                                            "viewCountText": {"simpleText": "100 views"}
                                        }
                                    },
                                    {
                                        "videoRenderer": {
                                            "videoId": "vid_high",
                                            "title": {"runs": [{"text": "High Views Video"}]},
                                            "ownerText": {"runs": [{"text": "High Channel"}]},
                                            "viewCountText": {"simpleText": "50K views"}
                                        }
                                    },
                                    {
                                        "videoRenderer": {
                                            "videoId": "vid_low",
                                            "title": {"runs": [{"text": "Duplicate Video"}]},
                                            "ownerText": {"runs": [{"text": "Low Channel"}]},
                                            "viewCountText": {"simpleText": "100 views"}
                                        }
                                    }
                                ]
                            }
                        }]
                    }
                }
            }
        }
    }
    sample_html = f"<html><body><script>var ytInitialData = {json.dumps(yt_data)};</script></body></html>"

    def handler(request):
        return httpx.Response(200, text=sample_html)

    client_class = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: client_class(transport=httpx.MockTransport(handler), **kwargs))

    videos = await LearningResourceService._search_youtube_web("fastapi tutorial", limit=5)
    assert len(videos) == 2
    assert videos[0]["view_count"] == 50000
    assert videos[0]["url"] == "https://www.youtube.com/watch?v=vid_high"
    assert videos[1]["view_count"] == 100


@pytest.mark.asyncio
async def test_search_videos_ranks_by_verified_views_and_handles_api_error(monkeypatch):
    monkeypatch.setattr(settings, "YOUTUBE_API_KEY", "synthetic-test-key")

    def ok_handler(request):
        if request.url.path.endswith("/search"):
            return httpx.Response(200, json={"items": [{"id": {"videoId": "v1"}}, {"id": {"videoId": "v2"}}]})
        return httpx.Response(200, json={"items": [
            {"id": "v1", "snippet": {"title": "Video 1", "channelTitle": "Ch1"}, "statistics": {"viewCount": "50"}},
            {"id": "v2", "snippet": {"title": "Video 2", "channelTitle": "Ch2"}, "statistics": {"viewCount": "5000"}},
        ]})

    client_class = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: client_class(transport=httpx.MockTransport(ok_handler), **kwargs))
    ranked, status = await LearningResourceService._search_videos("python", limit=5)
    assert status == "available"
    assert len(ranked) == 2
    assert ranked[0]["view_count"] == 5000
    assert ranked[0]["url"] == "https://www.youtube.com/watch?v=v2"

    def error_handler(_request):
        return httpx.Response(500, text="Internal Server Error")

    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: client_class(transport=httpx.MockTransport(error_handler), **kwargs))
    empty_res, err_status = await LearningResourceService._search_videos("python", limit=5)
    assert err_status == "unavailable"
    assert empty_res == []


@pytest.mark.asyncio
async def test_search_articles_filters_invalid_urls_and_ranks_by_citations(monkeypatch):
    alex_results = {
        "results": [
            {
                "display_name": "Valid Paper 1",
                "doi": "https://doi.org/10.1016/j.valid1",
                "publication_year": 2022,
                "cited_by_count": 150,
            },
            {
                "display_name": "Valid Paper 2",
                "primary_location": {"landing_page_url": "https://arxiv.org/abs/2201.00000"},
                "publication_year": 2021,
                "cited_by_count": 300,
            },
            {
                "display_name": "Unsafe Protocol Paper",
                "doi": "ftp://unsafe.example.com/paper",
                "publication_year": 2020,
                "cited_by_count": 1000,
            },
            {
                "display_name": "Credential URL Paper",
                "doi": "https://user:pass@example.com/paper",
                "publication_year": 2020,
                "cited_by_count": 500,
            },
            {
                "display_name": "Duplicate Paper",
                "doi": "https://doi.org/10.1016/j.valid1",
                "publication_year": 2022,
                "cited_by_count": 150,
            },
        ]
    }

    def handler(request):
        return httpx.Response(200, json=alex_results)

    client_class = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: client_class(transport=httpx.MockTransport(handler), **kwargs))

    articles, status = await LearningResourceService._search_articles("machine learning", limit=5)
    assert status == "available"
    assert len(articles) == 2
    assert articles[0]["citation_count"] == 300
    assert articles[0]["url"] == "https://arxiv.org/abs/2201.00000"
    assert articles[1]["citation_count"] == 150


@pytest.mark.asyncio
async def test_search_devto_blogs_fetches_and_formats(monkeypatch):
    devto_data = [
        {"title": "Getting Started with Python", "url": "https://dev.to/user/getting-started", "reading_time_minutes": 5},
        {"title": "Advanced Python", "url": "https://dev.to/user/advanced-python", "reading_time_minutes": 10},
        {"title": "Invalid Scheme Blog", "url": "http://dev.to/user/insecure", "reading_time_minutes": 2},
    ]

    def handler(request):
        assert "tag" in request.url.params
        return httpx.Response(200, json=devto_data)

    client_class = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kwargs: client_class(transport=httpx.MockTransport(handler), **kwargs))

    blogs = await LearningResourceService._search_devto_blogs("python programming", limit=5)
    assert len(blogs) == 2
    assert blogs[0]["title"] == "Getting Started with Python"
    assert blogs[0]["url"] == "https://dev.to/user/getting-started"
    assert blogs[0]["metadata"] == "5 min read"
