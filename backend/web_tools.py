"""Real-time internet search and webpage reading tools for AI City agents."""

from __future__ import annotations

import asyncio
from html.parser import HTMLParser
import ipaddress
import logging
import os
import re
from typing import Any
from urllib.parse import urlparse
import xml.etree.ElementTree as ET

import httpx

logger = logging.getLogger("ai_city.web_tools")

DEFAULT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
}
WIKI_HEADERS = {
    "User-Agent": "AICityParisBot/2.0 (https://localhost; educational multi-agent project)",
}


class _HTMLTextExtractor(HTMLParser):
    """Strip scripts/styles/nav/footer tags and collect readable text and page title."""

    SKIP_TAGS = {"script", "style", "nav", "footer", "noscript", "svg", "iframe"}

    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self._in_title = False
        self.title_parts: list[str] = []
        self.text_parts: list[str] = []

    def handle_starttag(self, tag: str, _attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        if tag_l in self.SKIP_TAGS:
            self._skip_depth += 1
        elif tag_l == "title":
            self._in_title = True

    def handle_endtag(self, tag: str) -> None:
        tag_l = tag.lower()
        if tag_l in self.SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
        elif tag_l == "title":
            self._in_title = False

    def handle_data(self, data: str) -> None:
        cleaned = data.strip()
        if not cleaned:
            return
        if self._in_title:
            self.title_parts.append(cleaned)
        elif self._skip_depth == 0:
            self.text_parts.append(cleaned)


def _is_safe_public_url(url: str) -> bool:
    """Reject non-HTTP schemes and private/loopback/link-local hostnames (SSRF guard)."""
    try:
        parsed = urlparse(url)
    except Exception:
        return False
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False

    host = parsed.hostname.lower().strip(".")
    if host in ("localhost", "ip6-localhost") or host.endswith(".local"):
        return False

    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            return False
    except ValueError:
        pass
    return True


def _clean_html_snippet(raw: str) -> str:
    """Strip basic HTML tags and normalize whitespace."""
    text = re.sub(r"<[^>]+>", " ", raw or "")
    return re.sub(r"\s+", " ", text).strip()


def _extract_search_query(task_title: str) -> str:
    """Turn a Russian task command into a crisp search query."""
    stop_prefixes = (
        "собери",
        "найди",
        "поищи",
        "проанализируй",
        "сделай",
        "подготовь",
        "напиши",
        "составь",
        "изучи",
        "проверь",
        "свежие новости про",
        "свежие новости о",
        "новости про",
        "новости о",
        "в сети",
        "из сети",
        "из интернета",
        "в интернете",
    )
    q = (task_title or "").strip()
    lowered = q.lower()
    for prefix in stop_prefixes:
        if lowered.startswith(prefix):
            q = q[len(prefix) :].strip(" :,-«»\"'")
            lowered = q.lower()
    for suffix in ("в сети", "из сети", "из интернета", "в интернете"):
        if q.lower().endswith(suffix):
            q = q[: -len(suffix)].strip(" :,-")
    return q or task_title.strip() or "искусственный интеллект"


async def _search_tavily(query: str, api_key: str, max_results: int) -> list[dict[str, str]]:
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.post(
            "https://api.tavily.com/search",
            json={
                "api_key": api_key,
                "query": query,
                "max_results": max_results,
                "include_answer": False,
            },
        )
        resp.raise_for_status()
        data = resp.json()
    results = []
    for item in data.get("results", [])[:max_results]:
        url = item.get("url", "")
        if url:
            results.append(
                {
                    "title": item.get("title") or url,
                    "url": url,
                    "snippet": (item.get("content") or "")[:280],
                    "source": "Tavily",
                }
            )
    return results


async def _search_serper(query: str, api_key: str, max_results: int) -> list[dict[str, str]]:
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.post(
            "https://google.serper.dev/search",
            headers={"X-API-KEY": api_key, "Content-Type": "application/json"},
            json={"q": query, "num": max_results, "hl": "ru"},
        )
        resp.raise_for_status()
        data = resp.json()
    results = []
    for item in data.get("organic", [])[:max_results]:
        url = item.get("link", "")
        if url:
            results.append(
                {
                    "title": item.get("title") or url,
                    "url": url,
                    "snippet": (item.get("snippet") or "")[:280],
                    "source": "Serper",
                }
            )
    return results


async def _search_brave(query: str, api_key: str, max_results: int) -> list[dict[str, str]]:
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.get(
            "https://api.search.brave.com/res/v1/web/search",
            headers={"Accept": "application/json", "X-Subscription-Token": api_key},
            params={"q": query, "count": max_results},
        )
        resp.raise_for_status()
        data = resp.json()
    results = []
    for item in data.get("web", {}).get("results", [])[:max_results]:
        url = item.get("url", "")
        if url:
            results.append(
                {
                    "title": item.get("title") or url,
                    "url": url,
                    "snippet": (item.get("description") or "")[:280],
                    "source": "Brave",
                }
            )
    return results


async def _search_google_news_rss(client: httpx.AsyncClient, query: str, limit: int = 3) -> list[dict[str, str]]:
    try:
        resp = await client.get(
            "https://news.google.com/rss/search",
            params={"q": query, "hl": "ru", "gl": "RU", "ceid": "RU:ru"},
            headers=DEFAULT_HEADERS,
        )
        resp.raise_for_status()
        root = ET.fromstring(resp.text)
        items = []
        for item in root.findall(".//item")[:limit]:
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            source_el = item.find("source")
            source_name = source_el.text.strip() if source_el is not None and source_el.text else "Google News"
            if title and link:
                items.append(
                    {
                        "title": title,
                        "url": link,
                        "snippet": f"Опубликовано ({source_name}): {pub_date}" if pub_date else source_name,
                        "source": source_name,
                    }
                )
        return items
    except Exception as exc:
        logger.debug("Google News RSS error: %s", exc)
        return []


async def _search_wikipedia_ru(client: httpx.AsyncClient, query: str, limit: int = 2) -> list[dict[str, str]]:
    try:
        resp = await client.get(
            "https://ru.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "list": "search",
                "srsearch": query,
                "srlimit": limit,
                "format": "json",
            },
            headers=WIKI_HEADERS,
        )
        resp.raise_for_status()
        rows = resp.json().get("query", {}).get("search", [])
        items = []
        for row in rows[:limit]:
            title = row.get("title", "").strip()
            if not title:
                continue
            url = f"https://ru.wikipedia.org/wiki/{title.replace(' ', '_')}"
            items.append(
                {
                    "title": f"{title} — Википедия",
                    "url": url,
                    "snippet": _clean_html_snippet(row.get("snippet", ""))[:260],
                    "source": "Wikipedia",
                }
            )
        return items
    except Exception as exc:
        logger.debug("Wikipedia search error: %s", exc)
        return []


async def _search_hackernews(client: httpx.AsyncClient, query: str, limit: int = 2) -> list[dict[str, str]]:
    try:
        resp = await client.get(
            "https://hn.algolia.com/api/v1/search",
            params={"query": query, "hitsPerPage": limit},
            headers=DEFAULT_HEADERS,
        )
        resp.raise_for_status()
        hits = resp.json().get("hits", [])
        items = []
        for hit in hits[:limit]:
            title = (hit.get("title") or "").strip()
            url = (hit.get("url") or "").strip() or (
                f"https://news.ycombinator.com/item?id={hit.get('objectID')}" if hit.get("objectID") else ""
            )
            if title and url:
                items.append(
                    {
                        "title": title,
                        "url": url,
                        "snippet": f"Обсуждение HN ({hit.get('points', 0)} баллов, {hit.get('num_comments', 0)} комм.)",
                        "source": "HackerNews",
                    }
                )
        return items
    except Exception as exc:
        logger.debug("HackerNews search error: %s", exc)
        return []


async def search_web(query: str, max_results: int = 5) -> tuple[str, list[dict[str, str]]]:
    """Search the live internet using configured key or built-in multi-source web APIs."""
    clean_query = _extract_search_query(query)

    tavily_key = os.getenv("TAVILY_API_KEY", "").strip()
    if tavily_key:
        try:
            res = await _search_tavily(clean_query, tavily_key, max_results)
            if res:
                return "tavily", res
        except Exception as exc:
            logger.warning("Tavily failed, falling back: %s", exc)

    serper_key = os.getenv("SERPER_API_KEY", "").strip()
    if serper_key:
        try:
            res = await _search_serper(clean_query, serper_key, max_results)
            if res:
                return "serper", res
        except Exception as exc:
            logger.warning("Serper failed, falling back: %s", exc)

    brave_key = os.getenv("BRAVE_API_KEY", "").strip()
    if brave_key:
        try:
            res = await _search_brave(clean_query, brave_key, max_results)
            if res:
                return "brave", res
        except Exception as exc:
            logger.warning("Brave failed, falling back: %s", exc)

    async with httpx.AsyncClient(timeout=8.5, follow_redirects=True) as client:
        news_task = _search_google_news_rss(client, clean_query, limit=3)
        wiki_task = _search_wikipedia_ru(client, clean_query, limit=2)
        hn_task = _search_hackernews(client, clean_query, limit=2)
        news_res, wiki_res, hn_res = await asyncio.gather(news_task, wiki_task, hn_task)

    combined = news_res + wiki_res + hn_res
    if not combined and clean_query != "искусственный интеллект":
        # Fallback broad query if narrow Russian phrase returned 0 hits on RSS
        async with httpx.AsyncClient(timeout=8.5, follow_redirects=True) as client:
            combined = await _search_google_news_rss(client, "технологии ИИ", limit=3)

    deduped: list[dict[str, str]] = []
    seen_urls: set[str] = set()
    for item in combined:
        if item["url"] not in seen_urls:
            seen_urls.add(item["url"])
            deduped.append(item)
        if len(deduped) >= max_results:
            break

    return "live-open-web", deduped


async def fetch_webpage(url: str, max_chars: int = 1800) -> dict[str, str]:
    """Fetch a public HTTP/HTTPS webpage and extract readable text safely."""
    if not _is_safe_public_url(url):
        return {"url": url, "title": "", "excerpt": ""}

    headers = WIKI_HEADERS if "wikipedia.org" in url else DEFAULT_HEADERS
    try:
        async with httpx.AsyncClient(timeout=7.5, follow_redirects=True) as client:
            resp = await client.get(url, headers=headers)
            resp.raise_for_status()
            ctype = (resp.headers.get("content-type") or "").lower()
            if "text/html" not in ctype and "text/plain" not in ctype:
                return {"url": str(resp.url), "title": "", "excerpt": ""}

            raw_text = resp.text[:180_000]
    except Exception as exc:
        logger.debug("fetch_webpage failed for %s: %s", url, exc)
        return {"url": url, "title": "", "excerpt": ""}

    if "text/plain" in ctype:
        return {
            "url": url,
            "title": url,
            "excerpt": re.sub(r"\s+", " ", raw_text).strip()[:max_chars],
        }

    parser = _HTMLTextExtractor()
    try:
        parser.feed(raw_text)
    except Exception:
        pass

    title = " ".join(parser.title_parts).strip()[:160]
    body = re.sub(r"\s+", " ", " ".join(parser.text_parts)).strip()[:max_chars]
    return {"url": url, "title": title, "excerpt": body}


async def research_topic(query: str, max_sources: int = 3) -> dict[str, Any]:
    """Search the web and read top direct webpages to assemble grounded research context."""
    provider, results = await search_web(query, max_results=5)
    if not results:
        return {
            "query": query,
            "provider": provider,
            "sources": [],
            "context_text": "Поиск в сети не вернул открытых страниц по данному запросу.",
        }

    # Prefer fetching direct readable pages (skip opaque Google News redirect wrappers when possible)
    direct_candidates = [r for r in results if "news.google.com/rss/articles" not in r["url"]][:2]
    fetched_pages = await asyncio.gather(
        *(fetch_webpage(item["url"], max_chars=900) for item in direct_candidates)
    )
    excerpt_by_url = {p["url"]: p["excerpt"] for p in fetched_pages if p.get("excerpt")}

    final_sources: list[dict[str, str]] = []
    context_lines: list[str] = []
    for item in results[:max_sources]:
        excerpt = excerpt_by_url.get(item["url"], "")
        final_sources.append(
            {
                "title": item["title"][:120],
                "url": item["url"],
                "snippet": item.get("snippet", "")[:220],
                "excerpt": excerpt[:420],
                "source": item.get("source", "Web"),
            }
        )
        detail = excerpt[:320] if excerpt else item.get("snippet", "")
        context_lines.append(f"- {item['title']} ({item['url']}): {detail}")

    return {
        "query": _extract_search_query(query),
        "provider": provider,
        "sources": final_sources,
        "context_text": "\n".join(context_lines),
    }
