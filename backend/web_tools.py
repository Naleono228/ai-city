"""Real-time internet search, fresh news filtering, direct URL unwrapping, and webpage reading tools."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
import ipaddress
import json
import logging
import os
import re
import time
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse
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

_FILLER_WORDS = {
    "собери",
    "собрать",
    "найди",
    "найти",
    "поищи",
    "подготовь",
    "подготовить",
    "напиши",
    "написать",
    "составь",
    "составить",
    "сделай",
    "сделать",
    "проанализируй",
    "изучи",
    "проверь",
    "свежие",
    "свежих",
    "актуальные",
    "утренний",
    "краткую",
    "краткий",
    "аналитический",
    "дайджест",
    "сводку",
    "сводка",
    "главных",
    "главные",
    "черновик",
    "поста",
    "пост",
    "статью",
    "обзор",
    "новости",
    "новостей",
    "сети",
    "интернете",
    "интернета",
    "теме",
    "последние",
    "сегодня",
    "вчера",
    "в",
    "из",
    "на",
    "о",
    "об",
    "про",
    "по",
    "для",
    "за",
    "и",
    "с",
}

_TRACKING_PARAMS = {"oc", "fbclid", "gclid", "yclid"}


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


def _clean_tracking_params(url: str) -> str:
    """Strip common tracking query parameters (utm_*, oc, fbclid, gclid, yclid)."""
    try:
        parsed = urlparse(url)
        filtered = [
            (k, v)
            for k, v in parse_qsl(parsed.query, keep_blank_values=True)
            if not k.lower().startswith("utm_") and k.lower() not in _TRACKING_PARAMS
        ]
        return urlunparse(parsed._replace(query=urlencode(filtered)))
    except Exception:
        return url


def _extract_search_query(task_title: str) -> str:
    """Turn a Russian task command into up to 5 crisp topic keywords."""
    cleaned = re.sub(r"\bwhen:\S+", " ", task_title or "", flags=re.IGNORECASE)
    tokens = re.findall(r"[А-ЯЁа-яёA-Za-z0-9]+(?:-[А-ЯЁа-яёA-Za-z0-9]+)*", cleaned)
    keywords = [tok for tok in tokens if tok.lower() not in _FILLER_WORDS][:5]
    if len(keywords) == 1 and keywords[0].lower() == "ии":
        return "искусственный интеллект"
    if keywords:
        return " ".join(keywords)
    return "искусственный интеллект"


async def _resolve_google_news_url(
    client: httpx.AsyncClient, url: str, fallback_url: str = ""
) -> str:
    """Unwrap news.google.com/rss/articles/... redirect links into direct publisher URLs."""
    if "news.google.com/rss/articles/" not in (url or ""):
        return _clean_tracking_params(url)

    try:
        resp = await client.get(url, headers=DEFAULT_HEADERS, timeout=6.0)
        final_str = str(resp.url)
        final_host = (urlparse(final_str).hostname or "").lower()
        if "news.google.com" not in final_host and _is_safe_public_url(final_str):
            return _clean_tracking_params(final_str)

        m_sg = re.search(r'data-n-a-sg="([^"]+)"', resp.text)
        m_ts = re.search(r'data-n-a-ts="([^"]+)"', resp.text)
        if m_sg and m_ts and "/articles/" in url:
            article_id = url.split("/articles/", 1)[1].split("?", 1)[0]
            inner = json.dumps(
                [
                    "garturlreq",
                    [
                        [
                            "ru",
                            "RU",
                            ["FINANCE_TOP_INDICES", "WEB_TEST_1_0_0"],
                            None,
                            None,
                            1,
                            1,
                            "RU:ru",
                            None,
                            180,
                            None,
                            None,
                            None,
                            None,
                            None,
                            0,
                            None,
                            None,
                            [1608992183, 723341000],
                        ],
                        "ru",
                        "RU",
                        1,
                        [2, 3, 4, 8],
                        1,
                        0,
                        "655000234",
                        0,
                        0,
                        None,
                        0,
                    ],
                    article_id,
                    int(m_ts.group(1)),
                    m_sg.group(1),
                ]
            )
            outer = json.dumps([[["Fbv4je", inner, None, "generic"]]])
            r3 = await client.post(
                "https://news.google.com/_/DotsSplashUi/data/batchexecute",
                data={"f.req": outer},
                headers={
                    **DEFAULT_HEADERS,
                    "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                },
                timeout=6.0,
            )
            um = re.search(r'\\"(https?://[^\\"]+)\\"', r3.text)
            if um:
                decoded = (
                    um.group(1)
                    .replace("\\u003d", "=")
                    .replace("\\u0026", "&")
                    .replace("\\/", "/")
                )
                decoded_host = (urlparse(decoded).hostname or "").lower()
                if "news.google.com" not in decoded_host and _is_safe_public_url(decoded):
                    return _clean_tracking_params(decoded)
    except Exception as exc:
        logger.debug("Google News URL unwrap failed for %s: %s", url[:80], exc)

    if fallback_url and _is_safe_public_url(fallback_url):
        return _clean_tracking_params(fallback_url)
    return url


async def _search_tavily(query: str, api_key: str, max_results: int) -> list[dict[str, Any]]:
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
                    "url": _clean_tracking_params(url),
                    "snippet": (item.get("content") or "")[:280],
                    "source": "Tavily",
                    "pub_date": "",
                    "is_fresh": True,
                }
            )
    return results


async def _search_serper(query: str, api_key: str, max_results: int) -> list[dict[str, Any]]:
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
                    "url": _clean_tracking_params(url),
                    "snippet": (item.get("snippet") or "")[:280],
                    "source": "Serper",
                    "pub_date": "",
                    "is_fresh": True,
                }
            )
    return results


async def _search_brave(query: str, api_key: str, max_results: int) -> list[dict[str, Any]]:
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
                    "url": _clean_tracking_params(url),
                    "snippet": (item.get("description") or "")[:280],
                    "source": "Brave",
                    "pub_date": "",
                    "is_fresh": True,
                }
            )
    return results


async def _search_google_news_rss(
    client: httpx.AsyncClient, query: str, limit: int = 3, fresh_hours: int = 48
) -> list[dict[str, Any]]:
    try:
        when_op = "when:1d" if fresh_hours <= 24 else ("when:2d" if fresh_hours <= 48 else "when:7d")
        rss_query = query if "when:" in query.lower() else f"{query} {when_op}".strip()
        resp = await client.get(
            "https://news.google.com/rss/search",
            params={"q": rss_query, "hl": "ru", "gl": "RU", "ceid": "RU:ru"},
            headers=DEFAULT_HEADERS,
        )
        resp.raise_for_status()
        root = ET.fromstring(resp.text)

        parsed_items: list[dict[str, Any]] = []
        for item in root.findall(".//item")[:20]:
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            raw_pub = (item.findtext("pubDate") or "").strip()
            source_el = item.find("source")
            source_name = (
                source_el.text.strip()
                if source_el is not None and source_el.text
                else "Google News"
            )
            source_url = source_el.attrib.get("url", "").strip() if source_el is not None else ""

            pub_dt: datetime | None = None
            if raw_pub:
                try:
                    dt = parsedate_to_datetime(raw_pub)
                    pub_dt = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
                except Exception:
                    pub_dt = None

            if title and link:
                parsed_items.append(
                    {
                        "title": title,
                        "link": link,
                        "raw_pub": raw_pub,
                        "pub_dt": pub_dt,
                        "source_name": source_name,
                        "source_url": source_url,
                    }
                )

        if not parsed_items:
            return []

        min_dt = datetime.min.replace(tzinfo=timezone.utc)
        parsed_items.sort(key=lambda x: x["pub_dt"] or min_dt, reverse=True)
        cutoff = datetime.now(timezone.utc) - timedelta(hours=fresh_hours)
        fresh_items = [x for x in parsed_items if x["pub_dt"] is not None and x["pub_dt"] >= cutoff]

        if fresh_items:
            chosen = fresh_items[:limit]
            is_fresh = True
        else:
            chosen = parsed_items[:limit]
            is_fresh = False

        resolved_urls = await asyncio.gather(
            *(
                _resolve_google_news_url(client, it["link"], it["source_url"])
                for it in chosen
            )
        )

        items: list[dict[str, Any]] = []
        for it, direct_url in zip(chosen, resolved_urls):
            pub_str = it["pub_dt"].strftime("%d.%m.%Y %H:%M UTC") if it["pub_dt"] else it["raw_pub"]
            items.append(
                {
                    "title": it["title"],
                    "url": direct_url,
                    "snippet": (
                        f"Опубликовано ({it['source_name']}): {pub_str}"
                        if pub_str
                        else it["source_name"]
                    ),
                    "source": it["source_name"],
                    "pub_date": pub_str,
                    "is_fresh": is_fresh,
                }
            )
        return items
    except Exception as exc:
        logger.debug("Google News RSS error: %s", exc)
        return []


async def _search_wikipedia_ru(client: httpx.AsyncClient, query: str, limit: int = 2) -> list[dict[str, Any]]:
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
                    "pub_date": "",
                    "is_fresh": False,
                }
            )
        return items
    except Exception as exc:
        logger.debug("Wikipedia search error: %s", exc)
        return []


async def _search_hackernews(
    client: httpx.AsyncClient, query: str, limit: int = 2, fresh_hours: int = 48
) -> list[dict[str, Any]]:
    try:
        cutoff = int(time.time()) - max(1, int(fresh_hours)) * 3600
        resp = await client.get(
            "https://hn.algolia.com/api/v1/search_by_date",
            params={
                "query": query,
                "hitsPerPage": limit,
                "numericFilters": f"created_at_i>{cutoff}",
            },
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
            created_i = hit.get("created_at_i")
            pub_str = (
                datetime.fromtimestamp(int(created_i), tz=timezone.utc).strftime("%d.%m.%Y %H:%M UTC")
                if created_i
                else ""
            )
            if title and url:
                items.append(
                    {
                        "title": title,
                        "url": _clean_tracking_params(url),
                        "snippet": f"Обсуждение HN ({hit.get('points', 0)} баллов, {hit.get('num_comments', 0)} комм.)",
                        "source": "HackerNews",
                        "pub_date": pub_str,
                        "is_fresh": True,
                    }
                )
        return items
    except Exception as exc:
        logger.debug("HackerNews search error: %s", exc)
        return []


async def search_web(
    query: str, max_results: int = 5, fresh_hours: int = 48
) -> tuple[str, list[dict[str, Any]]]:
    """Search the live internet with freshness filtering and direct URL unwrapping."""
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

    async with httpx.AsyncClient(timeout=9.0, follow_redirects=True) as client:
        news_task = _search_google_news_rss(client, clean_query, limit=max_results, fresh_hours=fresh_hours)
        hn_task = _search_hackernews(client, clean_query, limit=2, fresh_hours=fresh_hours)
        wiki_task = _search_wikipedia_ru(client, clean_query, limit=2)
        news_res, hn_res, wiki_res = await asyncio.gather(news_task, hn_task, wiki_task)

    combined = news_res + hn_res
    if len(news_res) < max_results:
        combined += wiki_res

    if not combined and clean_query != "искусственный интеллект":
        async with httpx.AsyncClient(timeout=9.0, follow_redirects=True) as client:
            combined = await _search_google_news_rss(
                client, "искусственный интеллект", limit=max_results, fresh_hours=fresh_hours
            )

    deduped: list[dict[str, Any]] = []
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


async def research_topic(
    query: str, max_sources: int = 3, fresh_hours: int = 48
) -> dict[str, Any]:
    """Search the web for fresh articles, unwrap links, and assemble grounded context."""
    provider, results = await search_web(query, max_results=max(5, max_sources), fresh_hours=fresh_hours)
    clean_query = _extract_search_query(query)
    if not results:
        return {
            "query": clean_query,
            "provider": provider,
            "sources": [],
            "context_text": "Поиск в сети не вернул открытых страниц по данному запросу.",
        }

    direct_candidates = [r for r in results if "news.google.com/rss/articles" not in r["url"]][:2]
    fetched_pages = await asyncio.gather(
        *(fetch_webpage(item["url"], max_chars=900) for item in direct_candidates)
    )
    excerpt_by_url = {p["url"]: p["excerpt"] for p in fetched_pages if p.get("excerpt")}

    final_sources: list[dict[str, Any]] = []
    context_lines: list[str] = []
    for item in results[:max_sources]:
        excerpt = excerpt_by_url.get(item["url"], "")
        pub_date = item.get("pub_date", "")
        final_sources.append(
            {
                "title": item["title"][:120],
                "url": item["url"],
                "snippet": item.get("snippet", "")[:220],
                "excerpt": excerpt[:420],
                "source": item.get("source", "Web"),
                "pub_date": pub_date,
                "is_fresh": bool(item.get("is_fresh", False)),
            }
        )
        detail = excerpt[:320] if excerpt else item.get("snippet", "")
        date_tag = f" [{pub_date}]" if pub_date else ""
        context_lines.append(f"- {item['title']}{date_tag} ({item['url']}): {detail}")

    return {
        "query": clean_query,
        "provider": provider,
        "sources": final_sources,
        "context_text": "\n".join(context_lines),
    }
