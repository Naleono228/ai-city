"""Three-tier LLM client (Chat / Mayor / Worker) with a global priority queue."""

from __future__ import annotations

import asyncio
from datetime import date
import heapq
import inspect
import itertools
import json
import logging
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from typing import Any, Callable

import httpx

logger = logging.getLogger("ai_city.llm")

MAX_AGY_PROMPT_CHARS = 15500

_TIER_TIMEOUTS: dict[str, int] = {
    "chat": 45,
    "mayor": 120,
    "worker": 120,
}

_NO_TOOLS_HEADER = (
    "НЕ вызывай инструменты и НЕ читай/не меняй файлы на диске. "
    "Ответь строго текстом по инструкции ниже.\n\n"
)


def _resolve_agy_bin() -> str | None:
    found = shutil.which("agy") or shutil.which("agy.exe")
    if found:
        return found
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        candidate = Path(local_app) / "agy" / "bin" / "agy.exe"
        if candidate.exists():
            return str(candidate)
    return None


def extract_json_object(text: str | None) -> dict[str, Any] | None:
    """Extract the first valid JSON object from an LLM response, stripping Markdown code fences."""
    if not text:
        return None
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*(.*?)```", cleaned, flags=re.IGNORECASE | re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass

    decoder = json.JSONDecoder()
    idx = 0
    while idx < len(cleaned):
        brace_pos = cleaned.find("{", idx)
        if brace_pos == -1:
            break
        try:
            obj, _end = decoder.raw_decode(cleaned[brace_pos:])
            if isinstance(obj, dict):
                return obj
        except Exception:
            pass
        idx = brace_pos + 1

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end > start:
        try:
            obj = json.loads(cleaned[start : end + 1])
            if isinstance(obj, dict):
                return obj
        except Exception:
            return None
    return None


class PriorityLLMQueue:
    """Bounded concurrency semaphore that dispatches waiting callers in priority order."""

    def __init__(self, limit: int) -> None:
        self.limit = max(1, int(limit))
        self.in_flight = 0
        self._heap: list[tuple[int, int, asyncio.Future[bool]]] = []
        self._seq = itertools.count()

    @property
    def waiting(self) -> int:
        return sum(1 for *_, fut in self._heap if not fut.done())

    async def acquire(self, prio: int) -> None:
        if self.in_flight < self.limit and self.waiting == 0:
            self.in_flight += 1
            return
        fut: asyncio.Future[bool] = asyncio.get_running_loop().create_future()
        heapq.heappush(self._heap, (prio, next(self._seq), fut))
        try:
            await fut
        except asyncio.CancelledError:
            if fut.done() and not fut.cancelled():
                self.release()
            raise

    def release(self) -> None:
        while self._heap:
            _, _, fut = heapq.heappop(self._heap)
            if not fut.done():
                fut.set_result(True)
                return
        self.in_flight = max(0, self.in_flight - 1)


class TieredLLMClient:
    """Routes chat/router, Mayor planning/review, and agent worker calls through a priority queue."""

    def __init__(self) -> None:
        self.provider_pref: str = (os.getenv("LLM_PROVIDER", "auto").strip().lower() or "auto")
        self.chat_model: str = (
            os.getenv("CHAT_MODEL", "gemini-4-hydrogen-low").strip() or "gemini-4-hydrogen-low"
        )
        self.mayor_model: str = (
            os.getenv("MAYOR_MODEL", "").strip()
            or os.getenv("TASK_MODEL", "").strip()
            or "gemini-4-neon-xhigh"
        )
        self.worker_model: str = (
            os.getenv("WORKER_MODEL", "").strip()
            or os.getenv("CODE_FIX_MODEL", "").strip()
            or "gemini-4-hydrogen-high"
        )
        # Legacy attribute aliases
        self.task_model: str = self.mayor_model
        self.code_fix_model: str = self.worker_model

        self.openai_api_key: str = os.getenv("OPENAI_API_KEY", "").strip()
        self.openai_base_url: str = (
            os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").strip().rstrip("/")
            or "https://api.openai.com/v1"
        )
        self.agy_bin: str | None = _resolve_agy_bin()

        try:
            raw_limit = int(os.getenv("LLM_MAX_CONCURRENT", "2"))
        except ValueError:
            raw_limit = 2
        self.max_concurrent: int = max(1, min(3, raw_limit))
        self._queue: PriorityLLMQueue | None = None

        self._calls_date: str = date.today().isoformat()
        self._calls_today: dict[str, int] = {"chat": 0, "mayor": 0, "worker": 0}

    def _get_queue(self) -> PriorityLLMQueue:
        if self._queue is None:
            self._queue = PriorityLLMQueue(self.max_concurrent)
        return self._queue

    def _reset_daily_stats_if_needed(self) -> None:
        today = date.today().isoformat()
        if today != self._calls_date:
            self._calls_date = today
            self._calls_today = {"chat": 0, "mayor": 0, "worker": 0}

    def _record_call(self, resolved_tier: str) -> None:
        self._reset_daily_stats_if_needed()
        self._calls_today[resolved_tier] = self._calls_today.get(resolved_tier, 0) + 1

    @staticmethod
    def resolve_tier(tier: str) -> str:
        t = (tier or "").strip().lower()
        if t == "chat":
            return "chat"
        if t == "mayor":
            return "mayor"
        return "worker"

    @property
    def active_provider(self) -> str:
        if self.provider_pref == "openai":
            return "openai" if self.openai_api_key else "none"
        if self.provider_pref == "auto" and self.openai_api_key:
            return "openai"
        self.agy_bin = self.agy_bin or _resolve_agy_bin()
        if self.agy_bin and self.provider_pref in ("auto", "agy"):
            return "agy"
        return "none"

    def model_for_tier(self, tier: str) -> str:
        resolved = self.resolve_tier(tier)
        if resolved == "chat":
            return self.chat_model
        if resolved == "mayor":
            return self.mayor_model
        return self.worker_model

    def get_status(self) -> dict[str, Any]:
        self._reset_daily_stats_if_needed()
        q = self._queue
        calls = dict(self._calls_today)
        return {
            "provider": self.active_provider,
            "chat_model": self.chat_model,
            "mayor_model": self.mayor_model,
            "worker_model": self.worker_model,
            "task_model": self.mayor_model,
            "code_fix_model": self.worker_model,
            "agy_available": bool(self.agy_bin or _resolve_agy_bin()),
            "openai_configured": bool(self.openai_api_key),
            "queue": {
                "max_concurrent": self.max_concurrent,
                "in_flight": q.in_flight if q else 0,
                "waiting": q.waiting if q else 0,
                "calls_today": calls,
                "total_today": sum(calls.values()),
            },
        }

    async def complete(
        self,
        tier: str,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 450,
        temperature: float = 0.35,
        priority: int | None = None,
        on_start: Callable[[], Any] | None = None,
    ) -> str | None:
        provider = self.active_provider
        if provider == "none":
            return None

        resolved = self.resolve_tier(tier)
        prio = priority if priority is not None else (0 if resolved == "chat" else 1)
        queue = self._get_queue()

        await queue.acquire(prio)
        try:
            self._record_call(resolved)
            if on_start is not None:
                try:
                    cb_res = on_start()
                    if inspect.isawaitable(cb_res):
                        await cb_res
                except Exception as exc:
                    logger.debug("on_start callback failed: %s", exc)

            model_id = self.model_for_tier(resolved)
            timeout_s = _TIER_TIMEOUTS.get(resolved, 90)
            if provider == "openai":
                return await self._complete_openai(
                    model_id=model_id,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    max_tokens=max_tokens,
                    temperature=temperature,
                    timeout_s=timeout_s,
                )
            return await self._complete_agy(
                tier=resolved,
                model_id=model_id,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                timeout_s=timeout_s,
            )
        finally:
            queue.release()

    async def _complete_openai(
        self,
        model_id: str,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        temperature: float,
        timeout_s: int = 60,
    ) -> str | None:
        url = f"{self.openai_base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.openai_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": model_id,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        try:
            async with httpx.AsyncClient(timeout=float(timeout_s)) as client:
                resp = await client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
            content = data["choices"][0]["message"]["content"]
            return content.strip() if content else None
        except Exception as exc:
            logger.warning("OpenAI completion failed (%s): %s", model_id, exc)
            return None

    async def _complete_agy(
        self,
        tier: str,
        model_id: str,
        system_prompt: str,
        user_prompt: str,
        timeout_s: int = 90,
    ) -> str | None:
        if not self.agy_bin:
            return None

        combined = (
            f"{_NO_TOOLS_HEADER}"
            f"[СИСТЕМНАЯ РОЛЬ]\n{system_prompt.strip()}\n\n"
            f"[ЗАПРОС]\n{user_prompt.strip()}"
        )
        if len(combined) > MAX_AGY_PROMPT_CHARS:
            combined = combined[:MAX_AGY_PROMPT_CHARS]

        neutral_cwd = Path(tempfile.gettempdir()) / "ai_city_llm_cwd"
        neutral_cwd.mkdir(parents=True, exist_ok=True)

        args = [
            self.agy_bin,
            "--model",
            model_id,
            "--disable-slash-commands",
            "--print-timeout",
            f"{timeout_s}s",
            "--output-format",
            "text",
            f"--print={combined}",
        ]

        proc: asyncio.subprocess.Process | None = None
        try:
            proc = await asyncio.create_subprocess_exec(
                *args,
                cwd=str(neutral_cwd),
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            stdout_b, stderr_b = await asyncio.wait_for(
                proc.communicate(),
                timeout=timeout_s + 10,
            )
        except asyncio.TimeoutError:
            logger.warning("agy CLI timed out for tier=%s model=%s", tier, model_id)
            if proc is not None and proc.returncode is None:
                try:
                    proc.kill()
                    await proc.communicate()
                except Exception:
                    pass
            return None
        except Exception as exc:
            logger.warning("agy CLI failed for tier=%s model=%s: %s", tier, model_id, exc)
            if proc is not None and proc.returncode is None:
                try:
                    proc.kill()
                    await proc.communicate()
                except Exception:
                    pass
            return None

        stdout_text = stdout_b.decode("utf-8", errors="replace").strip()
        stderr_text = stderr_b.decode("utf-8", errors="replace").strip()
        if proc.returncode != 0:
            logger.warning(
                "agy CLI exited with %s for %s: %s",
                proc.returncode,
                model_id,
                (stderr_text or stdout_text)[:300],
            )
            return None
        return stdout_text or None
