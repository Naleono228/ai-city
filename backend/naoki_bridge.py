"""Protected async client for calling Naoki 2.0 local PC bridge from AI City."""

from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
import httpx

logger = logging.getLogger("ai_city.naoki_bridge")

ENV_PATH = Path(__file__).resolve().parent / ".env"


class NaokiBridgeClient:
    """Async HTTP client targeting Naoki 2.0 protected localhost bridge (127.0.0.1:8765)."""

    def __init__(self) -> None:
        load_dotenv(ENV_PATH, override=False)

    @property
    def base_url(self) -> str:
        return os.getenv("NAOKI_BRIDGE_URL", "http://127.0.0.1:8765").strip().rstrip("/")

    @property
    def token(self) -> str:
        val = os.getenv("BRIDGE_SECRET_TOKEN", "").strip()
        if not val and ENV_PATH.exists():
            load_dotenv(ENV_PATH, override=False)
            val = os.getenv("BRIDGE_SECRET_TOKEN", "").strip()
        return val

    def _headers(self) -> dict[str, str]:
        return {"X-Bridge-Token": self.token} if self.token else {}

    async def _request(
        self, method: str, path: str, payload: dict[str, Any] | None = None, timeout: float = 10.0
    ) -> dict[str, Any]:
        if not self.token:
            return {"ok": False, "error": "BRIDGE_SECRET_TOKEN не задан в backend/.env"}
        url = f"{self.base_url}{path}"
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.request(
                    method, url, json=payload, headers=self._headers()
                )
            try:
                data = resp.json()
            except Exception:
                data = {"ok": False, "error": resp.text[:240]}
            if resp.status_code >= 400:
                return {"ok": False, "status": resp.status_code, "error": data.get("error", f"HTTP {resp.status_code}")}
            return data if isinstance(data, dict) else {"ok": True, "data": data}
        except Exception as exc:
            logger.warning("Naoki bridge call %s %s failed: %s", method, path, exc)
            return {"ok": False, "error": f"Мост Наоки 2.0 недоступен ({exc})"}

    async def health(self) -> dict[str, Any]:
        return await self._request("GET", "/bridge/health", timeout=4.0)

    async def get_pc_status(self) -> dict[str, Any]:
        return await self._request("GET", "/bridge/pc-status", timeout=10.0)

    async def take_screenshot(self) -> dict[str, Any]:
        return await self._request("POST", "/bridge/screenshot", timeout=15.0)

    async def save_report(self, filename: str, content: str) -> dict[str, Any]:
        return await self._request(
            "POST",
            "/bridge/save-file",
            payload={"filename": filename, "content": content},
            timeout=10.0,
        )

    async def get_screenshot_bytes(self) -> tuple[bool, bytes | str]:
        if not self.token:
            return False, "BRIDGE_SECRET_TOKEN не задан в backend/.env"
        url = f"{self.base_url}/bridge/screenshot-image"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(url, headers=self._headers())
            if resp.status_code >= 400:
                return False, f"Ошибка скриншота (HTTP {resp.status_code})"
            return True, resp.content
        except Exception as exc:
            logger.warning("Naoki bridge screenshot-image failed: %s", exc)
            return False, f"Мост Наоки 2.0 недоступен ({exc})"

    async def run_pc_command(self, action: str, target: str = "") -> dict[str, Any]:
        return await self._request(
            "POST",
            "/bridge/pc-command",
            payload={"action": action, "target": target},
            timeout=12.0,
        )

    async def jarvis_interact(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request(
            "POST",
            "/bridge/jarvis",
            payload=payload,
            timeout=75.0,
        )
