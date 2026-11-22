"""Three-tier LLM client (Chat / Task / Code Fix) supporting OpenAI-compatible API and local agy CLI."""

from __future__ import annotations

import asyncio
import json
import logging
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from typing import Any

import httpx

logger = logging.getLogger("ai_city.llm")

MAX_AGY_PROMPT_CHARS = 15500

_TIER_TIMEOUTS: dict[str, int] = {
    "chat": 45,
    "task": 90,
    "code_fix": 120,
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


class TieredLLMClient:
    """Routes chat, quarter task execution, and code-fix/evolution review to distinct models."""

    def __init__(self) -> None:
        self.provider_pref: str = (os.getenv("LLM_PROVIDER", "auto").strip().lower() or "auto")
        self.chat_model: str = (
            os.getenv("CHAT_MODEL", "gemini-4-hydrogen-low").strip() or "gemini-4-hydrogen-low"
        )
        self.task_model: str = (
            os.getenv("TASK_MODEL", "gemini-4-neon-xhigh").strip() or "gemini-4-neon-xhigh"
        )
        self.code_fix_model: str = (
            os.getenv("CODE_FIX_MODEL", "gemini-4-hydrogen-high").strip() or "gemini-4-hydrogen-high"
        )
        self.openai_api_key: str = os.getenv("OPENAI_API_KEY", "").strip()
        self.openai_base_url: str = (
            os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").strip().rstrip("/")
            or "https://api.openai.com/v1"
        )
        self.agy_bin: str | None = _resolve_agy_bin()
        self._agy_semaphore = asyncio.Semaphore(2)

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
        if tier == "chat":
            return self.chat_model
        if tier == "code_fix":
            return self.code_fix_model
        return self.task_model

    def get_status(self) -> dict[str, Any]:
        return {
            "provider": self.active_provider,
            "chat_model": self.chat_model,
            "task_model": self.task_model,
            "code_fix_model": self.code_fix_model,
            "agy_available": bool(self.agy_bin or _resolve_agy_bin()),
            "openai_configured": bool(self.openai_api_key),
        }

    async def complete(
        self,
        tier: str,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 450,
        temperature: float = 0.35,
    ) -> str | None:
        provider = self.active_provider
        if provider == "none":
            return None

        model_id = self.model_for_tier(tier)
        if provider == "openai":
            return await self._complete_openai(
                model_id=model_id,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                max_tokens=max_tokens,
                temperature=temperature,
            )
        return await self._complete_agy(
            tier=tier,
            model_id=model_id,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
        )

    async def _complete_openai(
        self,
        model_id: str,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int,
        temperature: float,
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
            async with httpx.AsyncClient(timeout=45.0) as client:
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
    ) -> str | None:
        if not self.agy_bin:
            return None

        timeout_s = _TIER_TIMEOUTS.get(tier, 75)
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

        async with self._agy_semaphore:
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
