"""Deterministic quality verification checklist for task reviews and Academy exams."""

from __future__ import annotations

import re
from typing import Any

_NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)?%?")
_URL_RE = re.compile(r"https?://\S+")
_BAN_RULE_RE = re.compile(
    r"(?:не\s+(?:используй|используйте|добавляй|пиши|упоминай|ставь|делай)|запрещено|никогда\s+не\s+\w+)\s+"
    r"([а-яёa-z0-9\-]{4,}(?:\s+[а-яёa-z0-9\-]{4,})?)",
    flags=re.IGNORECASE,
)
_WORD_RE = re.compile(r"[а-яёa-z0-9]{4,}")
_LIST_PREFIX_RE = re.compile(r"(?m)^\s*\d{1,2}[.)]\s+")


def _norm_url(url: str) -> str:
    return (url or "").strip().rstrip(".,;:!?)]}>\"'/")


def _extract_stems(text: str) -> set[str]:
    return {w[:5] for w in _WORD_RE.findall((text or "").lower())}


def run_checklist(
    text: str,
    context_text: str,
    allowed_urls: set[str],
    rules: list[str],
    rule_to_apply: str | None = None,
) -> list[dict[str, Any]]:
    """Evaluate a response against deterministic factuality, link, ban, rule, and length checks."""
    body = text or ""
    stripped = body.strip()

    # 1. Numbers check (ignore 1-digit integers and leading list markers)
    cleaned_for_nums = _LIST_PREFIX_RE.sub("", body)
    norm_ctx = (context_text or "").replace(",", ".")
    bad_numbers: list[str] = []
    seen_bad_nums: set[str] = set()
    for token in _NUMBER_RE.findall(cleaned_for_nums):
        digits_only = re.sub(r"\D", "", token)
        if len(digits_only) <= 1:
            continue
        norm_num = token.rstrip("%").replace(",", ".")
        if norm_num not in norm_ctx and token not in seen_bad_nums:
            seen_bad_nums.add(token)
            bad_numbers.append(token)

    items: list[dict[str, Any]] = [
        {
            "key": "numbers",
            "label": "Нет выдуманных цифр",
            "ok": len(bad_numbers) == 0,
            "detail": (
                f"не найдены в источниках: {', '.join(bad_numbers[:3])}"
                if bad_numbers
                else "цифры подтверждены контекстом"
            ),
        }
    ]

    # 2. Links check (every URL in text must belong to allowed_urls; no links is ok)
    norm_allowed = {_norm_url(u) for u in (allowed_urls or set()) if _norm_url(u)}
    found_urls = [_norm_url(u) for u in _URL_RE.findall(body)]
    bad_links = [u for u in found_urls if u and u not in norm_allowed]
    items.append(
        {
            "key": "links",
            "label": "Ссылки реальные",
            "ok": len(bad_links) == 0,
            "detail": (
                f"неподтверждённые URL: {', '.join(bad_links[:2])}"
                if bad_links
                else (f"проверено ссылок: {len(found_urls)}" if found_urls else "сторонних ссылок нет")
            ),
        }
    )

    # 3. Bans check
    low_body = body.lower()
    banned_phrases: list[str] = []
    for r in rules or []:
        for m in _BAN_RULE_RE.finditer(r or ""):
            phrase = m.group(1).strip().lower()
            if phrase and phrase not in banned_phrases:
                banned_phrases.append(phrase)

    violations = [p for p in banned_phrases if p in low_body]
    items.append(
        {
            "key": "bans",
            "label": "Запреты соблюдены",
            "ok": len(violations) == 0,
            "detail": (
                f"обнаружены запрещённые фразы: {', '.join(violations[:3])}"
                if violations
                else "запреты соблюдены"
            ),
        }
    )

    # 4. Target rule application (optional, used in Academy exams)
    if rule_to_apply and rule_to_apply.strip():
        rule_stems = _extract_stems(rule_to_apply)
        body_stems = _extract_stems(body)
        shared = sorted(st for st in rule_stems if st in body_stems or st in low_body)
        needed = min(2, max(1, len(rule_stems))) if rule_stems else 0
        rule_ok = len(shared) >= needed
        items.append(
            {
                "key": "rule",
                "label": "Правило применено",
                "ok": rule_ok,
                "detail": (
                    f"совпадений по смыслу: {len(shared)}"
                    if rule_ok
                    else "ответ недостаточно опирается на формулировку правила"
                ),
            }
        )

    # 5. Non-empty substantive response
    items.append(
        {
            "key": "nonempty",
            "label": "Ответ по делу",
            "ok": len(stripped) >= 60,
            "detail": f"{len(stripped)} симв." if len(stripped) >= 60 else f"слишком кратко ({len(stripped)} < 60 симв.)",
        }
    )

    return items


def checklist_passed(items: list[dict[str, Any]]) -> bool:
    """Return True if checklist is non-empty and all checks succeeded."""
    return bool(items) and all(bool(item.get("ok")) for item in items)
