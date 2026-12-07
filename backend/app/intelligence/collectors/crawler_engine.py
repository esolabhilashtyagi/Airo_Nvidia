"""
Crawling Engine (Phase 1: Crawl4AI + Trafilatura).
Uses Trafilatura as the fast, lightweight HTML-to-Markdown extractor when browser rendering
is unnecessary, and Crawl4AI (when installed) for JavaScript-rendered websites.
Includes configurable concurrency, per-domain rate limiting, retries, and content-hash caching.
"""

import asyncio
import hashlib
import time
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse
import httpx
import trafilatura

from core.config import settings
from core.logging import logger

try:
    from crawl4ai import AsyncWebCrawler  # type: ignore
    CRAWL4AI_AVAILABLE = True
except ImportError:
    AsyncWebCrawler = None
    CRAWL4AI_AVAILABLE = False


class CrawlerEngine:
    """Coordinated async crawler combining Trafilatura and Crawl4AI."""

    def __init__(
        self,
        concurrency: Optional[int] = None,
        timeout_seconds: Optional[float] = None,
        per_domain_delay: Optional[float] = None,
    ):
        self.concurrency = concurrency or settings.CRAWLER_CONCURRENCY
        self.timeout_seconds = timeout_seconds or settings.CRAWLER_TIMEOUT_SECONDS
        self.per_domain_delay = per_domain_delay if per_domain_delay is not None else settings.DEFAULT_REQUEST_DELAY_SEC
        self._semaphore = asyncio.Semaphore(self.concurrency)
        self._domain_last_seen: Dict[str, float] = {}
        self._url_cache: Dict[str, Dict[str, Any]] = {}
        self._seen_content_hashes: set[str] = set()
        self.headers = {
            "User-Agent": settings.USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        }

    async def _respect_domain_rate_limit(self, url: str) -> None:
        domain = urlparse(url).netloc.lower()
        last = self._domain_last_seen.get(domain, 0.0)
        elapsed = time.monotonic() - last
        if elapsed < self.per_domain_delay:
            await asyncio.sleep(self.per_domain_delay - elapsed)
        self._domain_last_seen[domain] = time.monotonic()

    async def extract_with_trafilatura(self, url: str, client: httpx.AsyncClient) -> Optional[Dict[str, Any]]:
        """Lightweight HTML extraction path preserving headings, paragraphs, and lists."""
        for attempt in range(2):
            try:
                await self._respect_domain_rate_limit(url)
                resp = await client.get(url, headers=self.headers, timeout=self.timeout_seconds, follow_redirects=True)
                if resp.status_code != 200 or not resp.text or len(resp.text) < 500:
                    return None
                markdown = trafilatura.extract(
                    resp.text,
                    include_comments=False,
                    include_tables=True,
                    output_format="markdown",
                )
                if not markdown or len(markdown.strip()) < 300:
                    return None
                return {
                    "url": url,
                    "platform": urlparse(url).netloc.replace("www.", ""),
                    "crawler": "trafilatura",
                    "content": markdown.strip()[:24000],
                    "length": len(markdown.strip()),
                }
            except Exception as exc:
                logger.debug(f"Trafilatura attempt {attempt + 1} failed for {url}: {exc}")
                await asyncio.sleep(0.5 * (attempt + 1))
        return None

    async def extract_with_crawl4ai(self, url: str) -> Optional[Dict[str, Any]]:
        """Browser-backed extraction via Crawl4AI for JS-rendered pages."""
        if not CRAWL4AI_AVAILABLE or AsyncWebCrawler is None:
            return None
        try:
            await self._respect_domain_rate_limit(url)
            async with AsyncWebCrawler() as crawler:
                result = await crawler.arun(url=url)
                markdown = getattr(result, "markdown", None) or ""
                if len(markdown.strip()) < 300:
                    return None
                return {
                    "url": url,
                    "platform": urlparse(url).netloc.replace("www.", ""),
                    "crawler": "crawl4ai",
                    "content": markdown.strip()[:24000],
                    "length": len(markdown.strip()),
                }
        except Exception as exc:
            logger.debug(f"Crawl4AI extraction failed for {url}: {exc}")
            return None

    async def crawl_url(
        self,
        url: str,
        client: httpx.AsyncClient,
        prefer_browser: bool = False,
    ) -> Optional[Dict[str, Any]]:
        """Crawls a single URL with caching, content-hash dedup, and Trafilatura/Crawl4AI routing."""
        if url in self._url_cache:
            return self._url_cache[url]

        async with self._semaphore:
            doc: Optional[Dict[str, Any]] = None
            if prefer_browser and CRAWL4AI_AVAILABLE:
                doc = await self.extract_with_crawl4ai(url)
            if doc is None:
                doc = await self.extract_with_trafilatura(url, client)
            if doc is None and CRAWL4AI_AVAILABLE and not prefer_browser:
                doc = await self.extract_with_crawl4ai(url)

            if doc is not None:
                content_hash = hashlib.sha256(doc["content"].encode("utf-8", errors="ignore")).hexdigest()
                doc["content_hash"] = content_hash
                if content_hash in self._seen_content_hashes:
                    return None
                self._seen_content_hashes.add(content_hash)
                self._url_cache[url] = doc
            return doc

    async def crawl_many(self, urls: List[str], prefer_browser: bool = False) -> Dict[str, Any]:
        """Concurrently crawls discovered URLs and returns docs + crawl telemetry."""
        unique_urls = list(dict.fromkeys(u for u in urls if u))
        docs: List[Dict[str, Any]] = []
        failed_urls: List[str] = []

        async with httpx.AsyncClient() as client:
            tasks = [self.crawl_url(u, client, prefer_browser=prefer_browser) for u in unique_urls]
            results = await asyncio.gather(*tasks, return_exceptions=True)

        for url, res in zip(unique_urls, results):
            if isinstance(res, dict):
                docs.append(res)
            else:
                failed_urls.append(url)

        return {
            "documents": docs,
            "crawled_count": len(docs),
            "failed_count": len(failed_urls),
            "failed_urls": failed_urls,
        }
