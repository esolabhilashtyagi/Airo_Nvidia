"""
Dedicated GitHub REST API Collector for Interview Question Discovery.
Searches interview-question repositories dynamically, inspects repository trees,
and extracts README, Markdown, and text files with pagination & rate-limit handling.
"""

import asyncio
from typing import Any, Dict, List, Optional
import httpx

from core.config import settings
from core.logging import logger

SUPPORTED_EXTENSIONS = (".md", ".markdown", ".txt", ".rst")


class GitHubRepoCollector:
    """Discovers and reads interview question documents via GitHub REST API v3."""

    API_BASE = "https://api.github.com"

    def __init__(self, token: Optional[str] = None):
        self.token = (token or settings.GITHUB_TOKEN or "").strip()
        self.headers: Dict[str, str] = {
            "Accept": "application/vnd.github+json",
            "User-Agent": settings.USER_AGENT,
            "X-GitHub-Api-Version": "2022-11-28",
        }
        if self.token:
            self.headers["Authorization"] = f"Bearer {self.token}"

    async def _get_with_rate_limit(
        self,
        client: httpx.AsyncClient,
        url: str,
        params: Optional[Dict[str, Any]] = None,
    ) -> Optional[httpx.Response]:
        for attempt in range(3):
            try:
                resp = await client.get(url, params=params, headers=self.headers, timeout=15.0)
                if resp.status_code in (403, 429):
                    remaining = resp.headers.get("X-RateLimit-Remaining", "0")
                    if remaining == "0":
                        logger.warning("GitHub REST API rate limit reached; backing off.")
                    await asyncio.sleep(1.5 * (attempt + 1))
                    continue
                if resp.status_code == 200:
                    return resp
                return None
            except Exception as exc:
                logger.debug(f"GitHub API request error ({url}): {exc}")
                await asyncio.sleep(0.5 * (attempt + 1))
        return None

    async def search_repositories(
        self,
        company: str,
        role: str,
        max_repos: int = 5,
        per_page: int = 10,
    ) -> List[Dict[str, Any]]:
        queries = [
            f'"{company}" "{role}" interview questions',
            f'"{company}" interview experience questions',
            f'"{role}" interview questions repository',
        ]
        discovered: Dict[str, Dict[str, Any]] = {}

        async with httpx.AsyncClient() as client:
            for q in queries:
                if len(discovered) >= max_repos:
                    break
                resp = await self._get_with_rate_limit(
                    client,
                    f"{self.API_BASE}/search/repositories",
                    params={"q": q, "sort": "stars", "order": "desc", "per_page": per_page, "page": 1},
                )
                if not resp:
                    continue
                for item in resp.json().get("items", []):
                    full_name = item.get("full_name")
                    if not full_name or full_name in discovered:
                        continue
                    discovered[full_name] = {
                        "full_name": full_name,
                        "default_branch": item.get("default_branch", "main"),
                        "html_url": item.get("html_url", ""),
                        "description": item.get("description") or "",
                        "updated_at": item.get("updated_at"),
                        "stars": item.get("stargazers_count", 0),
                    }
                    if len(discovered) >= max_repos:
                        break
        return list(discovered.values())

    async def fetch_repo_documents(
        self,
        full_name: str,
        default_branch: str = "main",
        company: str = "",
        role: str = "",
        max_files: int = 6,
    ) -> List[Dict[str, Any]]:
        """Explores repository git tree and fetches relevant Markdown/text files."""
        docs: List[Dict[str, Any]] = []
        company_l = company.lower().strip()
        role_tokens = [t.lower() for t in role.split() if len(t) > 2]

        async with httpx.AsyncClient() as client:
            tree_resp = await self._get_with_rate_limit(
                client,
                f"{self.API_BASE}/repos/{full_name}/git/trees/{default_branch}",
                params={"recursive": "1"},
            )
            if not tree_resp:
                return docs

            tree_items = tree_resp.json().get("tree", [])
            scored_paths: List[tuple[int, str]] = []
            for node in tree_items:
                if node.get("type") != "blob":
                    continue
                path = node.get("path", "")
                lower_path = path.lower()
                if not lower_path.endswith(SUPPORTED_EXTENSIONS):
                    continue
                size = node.get("size", 0)
                if size < 150 or size > 350_000:
                    continue
                score = 0
                if "readme" in lower_path:
                    score += 3
                if "interview" in lower_path or "question" in lower_path:
                    score += 4
                if company_l and company_l in lower_path:
                    score += 5
                if any(tok in lower_path for tok in role_tokens):
                    score += 3
                scored_paths.append((score, path))

            scored_paths.sort(key=lambda pair: pair[0], reverse=True)
            for _, path in scored_paths[:max_files]:
                raw_url = f"https://raw.githubusercontent.com/{full_name}/{default_branch}/{path}"
                try:
                    raw_resp = await client.get(raw_url, timeout=12.0, follow_redirects=True)
                    if raw_resp.status_code == 200 and len(raw_resp.text.strip()) >= 200:
                        docs.append(
                            {
                                "url": f"https://github.com/{full_name}/blob/{default_branch}/{path}",
                                "raw_url": raw_url,
                                "platform": "github.com",
                                "title": f"{full_name}/{path}",
                                "content": raw_resp.text[:24000],
                                "length": len(raw_resp.text),
                            }
                        )
                except Exception as exc:
                    logger.debug(f"Failed fetching raw GitHub file {raw_url}: {exc}")

        return docs

    async def discover_and_collect(
        self,
        company: str,
        role: str,
        max_repos: int = 4,
        max_files_per_repo: int = 4,
    ) -> List[Dict[str, Any]]:
        repos = await self.search_repositories(company=company, role=role, max_repos=max_repos)
        if not repos:
            return []
        tasks = [
            self.fetch_repo_documents(
                full_name=repo["full_name"],
                default_branch=repo["default_branch"],
                company=company,
                role=role,
                max_files=max_files_per_repo,
            )
            for repo in repos
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        documents: List[Dict[str, Any]] = []
        for res in results:
            if isinstance(res, list):
                documents.extend(res)
        return documents
