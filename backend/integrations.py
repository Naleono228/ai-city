"""Two-way Telegram bot integration (@naokiagentsbot) restricted strictly to TELEGRAM_ADMIN_USERNAME."""

from __future__ import annotations

import asyncio
import html
import logging
import os
from pathlib import Path
from typing import Any, Awaitable, Callable

import httpx

from database import get_setting, set_setting

logger = logging.getLogger("ai_city.integrations")

ENV_PATH = Path(__file__).resolve().parent / ".env"


class IntegrationsManager:
    """Manages two-way Telegram bot communication with admin username & chat_id persistence."""

    def __init__(self) -> None:
        self.tg_token: str = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
        self.admin_username: str = (
            os.getenv("TELEGRAM_ADMIN_USERNAME", "").strip().lstrip("@").lower()
        )
        self.tg_chat_id: str = os.getenv("TELEGRAM_CHAT_ID", "").strip()

        self._stop_event = asyncio.Event()
        self._tg_task: asyncio.Task[None] | None = None
        self._tg_offset: int = 0

    @property
    def telegram_bot_configured(self) -> bool:
        return bool(self.tg_token)

    @property
    def telegram_ready(self) -> bool:
        return bool(self.tg_token and self.tg_chat_id)

    async def load_persisted_chat_id(self) -> None:
        """Load saved admin chat_id from SQLite if TELEGRAM_CHAT_ID is empty in .env."""
        if self.tg_chat_id:
            return
        saved = await get_setting("telegram_chat_id")
        if saved:
            self.tg_chat_id = saved.strip()

    def _is_authorized_sender(self, user_obj: dict[str, Any] | None) -> bool:
        """Allow commands and callbacks strictly from TELEGRAM_ADMIN_USERNAME (case-insensitive, no @)."""
        if not self.admin_username:
            return False
        raw_username = (user_obj or {}).get("username") or ""
        normalized = raw_username.strip().lstrip("@").lower()
        return bool(normalized) and normalized == self.admin_username

    def _update_env_chat_id(self, chat_id: str) -> None:
        """Persist TELEGRAM_CHAT_ID into backend/.env without altering other entries."""
        if not ENV_PATH.exists():
            return
        try:
            lines = ENV_PATH.read_text(encoding="utf-8").splitlines()
            updated = False
            out_lines: list[str] = []
            for line in lines:
                if line.strip().startswith("TELEGRAM_CHAT_ID="):
                    out_lines.append(f"TELEGRAM_CHAT_ID={chat_id}")
                    updated = True
                else:
                    out_lines.append(line)
            if not updated:
                out_lines.append(f"TELEGRAM_CHAT_ID={chat_id}")
            ENV_PATH.write_text("\n".join(out_lines) + "\n", encoding="utf-8")
            os.environ["TELEGRAM_CHAT_ID"] = chat_id
        except Exception as exc:
            logger.warning("Failed to update TELEGRAM_CHAT_ID in .env: %s", exc)

    async def _persist_chat_id(self, chat_id: str) -> None:
        clean_id = str(chat_id).strip()
        if not clean_id:
            return
        self.tg_chat_id = clean_id
        await set_setting("telegram_chat_id", clean_id)
        await asyncio.to_thread(self._update_env_chat_id, clean_id)

    def get_status(self) -> dict[str, Any]:
        """Return non-secret configuration status for the Academy HUD."""
        missing_optional: list[str] = []
        if not os.getenv("OPENAI_API_KEY", "").strip():
            missing_optional.append("OPENAI_API_KEY")
        if not any(os.getenv(k, "").strip() for k in ("TAVILY_API_KEY", "SERPER_API_KEY", "BRAVE_API_KEY")):
            missing_optional.append("TAVILY_API_KEY / SERPER_API_KEY / BRAVE_API_KEY")
        if not self.tg_token:
            missing_optional.append("TELEGRAM_BOT_TOKEN")
        if not self.admin_username:
            missing_optional.append("TELEGRAM_ADMIN_USERNAME")
        if not self.tg_chat_id:
            missing_optional.append("TELEGRAM_CHAT_ID (напишите /start боту)")

        return {
            "openai_configured": bool(os.getenv("OPENAI_API_KEY", "").strip()),
            "web_search": "paid-key"
            if any(os.getenv(k, "").strip() for k in ("TAVILY_API_KEY", "SERPER_API_KEY", "BRAVE_API_KEY"))
            else "live-open-web",
            "telegram_bot_configured": self.telegram_bot_configured,
            "telegram_ready": self.telegram_ready,
            "telegram_bot_username": "@naokiagentsbot",
            "telegram_admin_username": self.admin_username,
            "telegram_chat_bound": bool(self.tg_chat_id),
            "missing_env_vars": missing_optional,
        }

    async def send_telegram(
        self,
        text_html: str,
        reply_markup: dict[str, Any] | None = None,
        chat_id: str | None = None,
    ) -> bool:
        """Send an HTML message (with optional inline keyboard) via Telegram Bot API."""
        target_chat = str(chat_id or self.tg_chat_id or "").strip()
        if not self.tg_token or not target_chat:
            return False

        payload: dict[str, Any] = {
            "chat_id": target_chat,
            "text": text_html[:4000],
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }
        if reply_markup:
            payload["reply_markup"] = reply_markup

        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(
                    f"https://api.telegram.org/bot{self.tg_token}/sendMessage",
                    json=payload,
                )
                resp.raise_for_status()
            return True
        except Exception as exc:
            logger.warning("Telegram send failed: %s", exc)
            return False

    async def notify_mission_done(
        self,
        agent_name: str,
        building_name: str,
        title: str,
        summary: str,
        sources: list[dict[str, str]] | None = None,
    ) -> None:
        """Send completed mission report + clickable web links to the admin Telegram chat."""
        if not self.telegram_ready:
            return
        sources = sources or []
        lines = [
            f"🏙 <b>AI City • {html.escape(building_name)}</b>",
            f"🤖 <b>{html.escape(agent_name)}</b> завершил(а): <i>{html.escape(title)}</i>",
            "",
            html.escape(summary[:1400]),
        ]
        if sources:
            lines.append("")
            lines.append("🔗 <b>Источники:</b>")
            for src in sources[:3]:
                stitle = html.escape(src.get("title", src.get("url", "Источник"))[:85])
                surl = html.escape(src.get("url", ""))
                lines.append(f'• <a href="{surl}">{stitle}</a>')
        await self.send_telegram("\n".join(lines))

    async def notify_mayor_evolution(self, evo_report: dict[str, Any]) -> None:
        """Send Chief AI Mayor evolution report with an inline «Откатить» button."""
        if not self.telegram_ready:
            return
        status = evo_report.get("status", "")
        title = evo_report.get("title", "Эволюция AI City")
        verdict = evo_report.get("mayor_verdict", "")
        evo_id = evo_report.get("id")
        can_rollback = bool(evo_report.get("can_rollback") and evo_id)

        lines = [
            "👑 <b>Главный ИИ-Мэр • Отчёт эволюции</b>",
            f"📌 <b>{html.escape(title)}</b> (статус: <code>{html.escape(status)}</code>)",
            html.escape(verdict[:1200]),
        ]
        markup = (
            {
                "inline_keyboard": [
                    [{"text": "⏪ Откатить", "callback_data": f"rollback:{evo_id}"}]
                ]
            }
            if can_rollback
            else None
        )
        await self.send_telegram("\n".join(lines), reply_markup=markup)

    async def notify_digest(
        self, title: str, summary: str, sources: list[dict[str, str]] | None = None
    ) -> None:
        """Send scheduled Analytics morning digest + links to admin Telegram."""
        await self.notify_mission_done("Аналитика • Дайджест", "Аналитика", title, summary, sources)

    def start_polling(
        self,
        on_command: Callable[[str, str], Awaitable[str]],
        on_rollback: Callable[[int | None], Awaitable[str]],
        on_status: Callable[[], Awaitable[str]],
        on_evolve: Callable[[], Awaitable[str]],
    ) -> None:
        """Start Telegram long-polling if TELEGRAM_BOT_TOKEN is configured."""
        self._stop_event.clear()
        if self.tg_token and (self._tg_task is None or self._tg_task.done()):
            self._tg_task = asyncio.create_task(
                self._poll_telegram_loop(on_command, on_rollback, on_status, on_evolve),
                name="ai-city-telegram-poll",
            )

    async def stop(self) -> None:
        """Stop Telegram polling cleanly."""
        self._stop_event.set()
        if self._tg_task is not None:
            self._tg_task.cancel()
            try:
                await self._tg_task
            except asyncio.CancelledError:
                pass
            self._tg_task = None

    async def _dispatch_remote_text(
        self,
        text: str,
        on_command: Callable[[str, str], Awaitable[str]],
        on_rollback: Callable[[int | None], Awaitable[str]],
        on_status: Callable[[], Awaitable[str]],
        on_evolve: Callable[[], Awaitable[str]],
    ) -> str:
        clean = text.strip()
        low = clean.lower()
        if low in ("/status", "/статус"):
            return await on_status()
        if low in ("/evolve", "/эволюция"):
            return await on_evolve()
        if low.startswith("/rollback") or low in ("/откат",):
            return await on_rollback(None)
        return await on_command("telegram", clean)

    async def _poll_telegram_loop(
        self,
        on_command: Callable[[str, str], Awaitable[str]],
        on_rollback: Callable[[int | None], Awaitable[str]],
        on_status: Callable[[], Awaitable[str]],
        on_evolve: Callable[[], Awaitable[str]],
    ) -> None:
        while not self._stop_event.is_set():
            try:
                async with httpx.AsyncClient(timeout=35.0) as client:
                    resp = await client.get(
                        f"https://api.telegram.org/bot{self.tg_token}/getUpdates",
                        params={"timeout": 25, "offset": self._tg_offset},
                    )
                    resp.raise_for_status()
                    updates = resp.json().get("result", [])

                for upd in updates:
                    self._tg_offset = max(self._tg_offset, int(upd["update_id"]) + 1)

                    if "callback_query" in upd:
                        cb = upd["callback_query"]
                        cb_from = cb.get("from")
                        if not self._is_authorized_sender(cb_from):
                            logger.warning(
                                "Blocked unauthorized Telegram callback from @%s",
                                (cb_from or {}).get("username"),
                            )
                            async with httpx.AsyncClient(timeout=10.0) as client:
                                await client.post(
                                    f"https://api.telegram.org/bot{self.tg_token}/answerCallbackQuery",
                                    json={"callback_query_id": cb["id"], "text": "⛔ Доступ запрещён", "show_alert": True},
                                )
                            continue

                        cb_data = cb.get("data", "")
                        cb_chat = str(cb.get("message", {}).get("chat", {}).get("id", ""))
                        if cb_data.startswith("rollback:"):
                            try:
                                evo_id = int(cb_data.split(":", 1)[1])
                            except ValueError:
                                evo_id = None
                            reply = await on_rollback(evo_id)
                            async with httpx.AsyncClient(timeout=10.0) as client:
                                await client.post(
                                    f"https://api.telegram.org/bot{self.tg_token}/answerCallbackQuery",
                                    json={"callback_query_id": cb["id"], "text": "Откат обработан"},
                                )
                            await self.send_telegram(html.escape(reply), chat_id=cb_chat or None)
                        continue

                    msg = upd.get("message") or {}
                    text = (msg.get("text") or "").strip()
                    chat_id = str(msg.get("chat", {}).get("id", ""))
                    sender = msg.get("from")
                    if not text or not chat_id:
                        continue

                    if not self._is_authorized_sender(sender):
                        logger.warning(
                            "Ignored unauthorized Telegram message from @%s (id=%s)",
                            (sender or {}).get("username"),
                            (sender or {}).get("id"),
                        )
                        continue

                    if text.lower().startswith("/start") or not self.tg_chat_id:
                        await self._persist_chat_id(chat_id)

                    if text.lower().startswith("/start"):
                        welcome = (
                            f"🏙 <b>AI City Paris подключён!</b>\n"
                            f"Администратор: <code>@{html.escape(self.admin_username)}</code>\n"
                            f"Ваш <code>chat_id</code> (<code>{html.escape(chat_id)}</code>) сохранён для уведомлений, дайджестов и отчётов Главного ИИ-Мэра.\n\n"
                            "Любое ваше сообщение становится задачей для города. Доступные команды:\n"
                            "• <code>/status</code> — состояние города\n"
                            "• <code>/digest</code> — утренний дайджест Аналитики\n"
                            "• <code>/evolve</code> — запустить цикл эволюции Мэра\n"
                            "• <code>/rollback</code> — откатить последнее обновление\n"
                            "• <code>/rule текст</code> — сохранить правило в Академию"
                        )
                        await self.send_telegram(welcome, chat_id=chat_id)
                        continue

                    reply = await self._dispatch_remote_text(
                        text, on_command, on_rollback, on_status, on_evolve
                    )
                    await self.send_telegram(html.escape(reply), chat_id=chat_id)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Telegram poll error: %s", exc)
                await asyncio.sleep(5.0)
