"""Two-way Telegram and Discord integrations for AI City remote control & notifications."""

from __future__ import annotations

import asyncio
import html
import logging
import os
from typing import Any, Awaitable, Callable

import httpx

logger = logging.getLogger("ai_city.integrations")


class IntegrationsManager:
    """Manages outbound reports and inbound command polling for Telegram and Discord."""

    def __init__(self) -> None:
        self.tg_token: str = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
        self.tg_chat_id: str = os.getenv("TELEGRAM_CHAT_ID", "").strip()
        self.discord_webhook: str = os.getenv("DISCORD_WEBHOOK_URL", "").strip()
        self.discord_token: str = os.getenv("DISCORD_BOT_TOKEN", "").strip()
        self.discord_channel_id: str = os.getenv("DISCORD_CHANNEL_ID", "").strip()

        self._stop_event = asyncio.Event()
        self._tg_task: asyncio.Task[None] | None = None
        self._dc_task: asyncio.Task[None] | None = None
        self._tg_offset: int = 0
        self._dc_last_id: str | None = None

    @property
    def telegram_ready(self) -> bool:
        return bool(self.tg_token and self.tg_chat_id)

    @property
    def discord_outbound_ready(self) -> bool:
        return bool(self.discord_webhook or (self.discord_token and self.discord_channel_id))

    @property
    def discord_two_way_ready(self) -> bool:
        return bool(self.discord_token and self.discord_channel_id)

    def get_status(self) -> dict[str, Any]:
        """Return non-secret configuration status and missing .env variable names."""
        missing_optional: list[str] = []
        if not os.getenv("OPENAI_API_KEY", "").strip():
            missing_optional.append("OPENAI_API_KEY")
        if not any(os.getenv(k, "").strip() for k in ("TAVILY_API_KEY", "SERPER_API_KEY", "BRAVE_API_KEY")):
            missing_optional.append("TAVILY_API_KEY / SERPER_API_KEY / BRAVE_API_KEY")
        if not self.tg_token:
            missing_optional.append("TELEGRAM_BOT_TOKEN")
        if not self.tg_chat_id:
            missing_optional.append("TELEGRAM_CHAT_ID")
        if not self.discord_webhook:
            missing_optional.append("DISCORD_WEBHOOK_URL")
        if not (self.discord_token and self.discord_channel_id):
            missing_optional.append("DISCORD_BOT_TOKEN + DISCORD_CHANNEL_ID")

        return {
            "openai_configured": bool(os.getenv("OPENAI_API_KEY", "").strip()),
            "web_search": "paid-key"
            if any(os.getenv(k, "").strip() for k in ("TAVILY_API_KEY", "SERPER_API_KEY", "BRAVE_API_KEY"))
            else "live-open-web",
            "telegram_ready": self.telegram_ready,
            "discord_outbound_ready": self.discord_outbound_ready,
            "discord_two_way_ready": self.discord_two_way_ready,
            "missing_env_vars": missing_optional,
        }

    async def send_telegram(
        self,
        text_html: str,
        reply_markup: dict[str, Any] | None = None,
        chat_id: str | None = None,
    ) -> bool:
        """Send an HTML message (with optional inline buttons) via Telegram Bot API."""
        target_chat = chat_id or self.tg_chat_id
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

    async def send_discord(
        self,
        content: str,
        title: str | None = None,
        color: int = 0x2563EB,
    ) -> bool:
        """Send a formatted message/embed to Discord via Webhook or Bot API."""
        if not self.discord_outbound_ready:
            return False

        payload: dict[str, Any]
        if title:
            payload = {
                "embeds": [
                    {
                        "title": title[:250],
                        "description": content[:3800],
                        "color": color,
                    }
                ]
            }
        else:
            payload = {"content": content[:1900]}

        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                if self.discord_webhook:
                    resp = await client.post(self.discord_webhook, json=payload)
                    resp.raise_for_status()
                elif self.discord_token and self.discord_channel_id:
                    resp = await client.post(
                        f"https://discord.com/api/v10/channels/{self.discord_channel_id}/messages",
                        headers={"Authorization": f"Bot {self.discord_token}"},
                        json=payload,
                    )
                    resp.raise_for_status()
            return True
        except Exception as exc:
            logger.warning("Discord send failed: %s", exc)
            return False

    async def notify_mission_done(
        self,
        agent_name: str,
        building_name: str,
        title: str,
        summary: str,
        sources: list[dict[str, str]] | None = None,
    ) -> None:
        """Broadcast completed real mission report + clickable sources to Telegram and Discord."""
        sources = sources or []
        if self.telegram_ready:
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

        if self.discord_outbound_ready:
            dc_lines = [f"**{agent_name}** ({building_name}) завершил(а): *{title}*", "", summary[:1400]]
            if sources:
                dc_lines.append("")
                dc_lines.append("**Источники:**")
                for src in sources[:3]:
                    dc_lines.append(f"• [{src.get('title', 'Источник')[:80]}]({src.get('url', '')})")
            await self.send_discord("\n".join(dc_lines), title=f"AI City • {building_name}", color=0x059669)

    async def notify_mayor_evolution(self, evo_report: dict[str, Any]) -> None:
        """Send Chief AI Mayor evolution report with rollback action to Telegram and Discord."""
        status = evo_report.get("status", "")
        title = evo_report.get("title", "Эволюция AI City")
        verdict = evo_report.get("mayor_verdict", "")
        evo_id = evo_report.get("id")
        can_rollback = bool(evo_report.get("can_rollback") and evo_id)

        if self.telegram_ready:
            lines = [
                "👑 <b>Главный ИИ-Мэр • Отчёт эволюции</b>",
                f"📌 <b>{html.escape(title)}</b> (статус: <code>{html.escape(status)}</code>)",
                html.escape(verdict[:1200]),
            ]
            markup = (
                {
                    "inline_keyboard": [
                        [{"text": "⏪ Откатить обновление", "callback_data": f"rollback:{evo_id}"}]
                    ]
                }
                if can_rollback
                else None
            )
            await self.send_telegram("\n".join(lines), reply_markup=markup)

        if self.discord_outbound_ready:
            dc_msg = (
                f"**{title}** (`{status}`)\n{verdict[:1200]}"
                + ("\n\nДля отката отправьте `!rollback`." if can_rollback else "")
            )
            await self.send_discord(dc_msg, title="👑 Главный ИИ-Мэр • Эволюция", color=0xD97706)

    async def notify_digest(
        self, title: str, summary: str, sources: list[dict[str, str]] | None = None
    ) -> None:
        """Broadcast scheduled Analytics digest to Telegram and Discord."""
        await self.notify_mission_done("Аналитика • Дайджест", "Аналитика", title, summary, sources)

    def start_polling(
        self,
        on_command: Callable[[str, str], Awaitable[str]],
        on_rollback: Callable[[int | None], Awaitable[str]],
        on_status: Callable[[], Awaitable[str]],
        on_evolve: Callable[[], Awaitable[str]],
    ) -> None:
        """Start two-way polling loops for Telegram and Discord if credentials are provided."""
        self._stop_event.clear()
        if self.tg_token and (self._tg_task is None or self._tg_task.done()):
            self._tg_task = asyncio.create_task(
                self._poll_telegram_loop(on_command, on_rollback, on_status, on_evolve),
                name="ai-city-telegram-poll",
            )
        if self.discord_two_way_ready and (self._dc_task is None or self._dc_task.done()):
            self._dc_task = asyncio.create_task(
                self._poll_discord_loop(on_command, on_rollback, on_status, on_evolve),
                name="ai-city-discord-poll",
            )

    async def stop(self) -> None:
        """Stop inbound polling loops cleanly."""
        self._stop_event.set()
        for task in (self._tg_task, self._dc_task):
            if task is not None:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass
        self._tg_task = None
        self._dc_task = None

    async def _dispatch_remote_text(
        self,
        origin: str,
        text: str,
        on_command: Callable[[str, str], Awaitable[str]],
        on_rollback: Callable[[int | None], Awaitable[str]],
        on_status: Callable[[], Awaitable[str]],
        on_evolve: Callable[[], Awaitable[str]],
    ) -> str:
        clean = text.strip()
        low = clean.lower()
        if low in ("/status", "!status", "/статус", "!статус"):
            return await on_status()
        if low in ("/evolve", "!evolve", "/эволюция", "!эволюция"):
            return await on_evolve()
        if low.startswith("/rollback") or low.startswith("!rollback") or low in ("/откат", "!откат"):
            return await on_rollback(None)
        if low.startswith("!"):
            clean = "/" + clean[1:]
        return await on_command(origin, clean)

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
                        cb_data = cb.get("data", "")
                        cb_chat = str(cb.get("message", {}).get("chat", {}).get("id", ""))
                        if self.tg_chat_id and cb_chat and cb_chat != self.tg_chat_id:
                            continue
                        if cb_data.startswith("rollback:"):
                            try:
                                evo_id = int(cb_data.split(":", 1)[1])
                            except ValueError:
                                evo_id = None
                            reply = await on_rollback(evo_id)
                            async with httpx.AsyncClient(timeout=10.0) as client:
                                await client.post(
                                    f"https://api.telegram.org/bot{self.tg_token}/answerCallbackQuery",
                                    json={"callback_query_id": cb["id"], "text": "Откат выполнен"},
                                )
                            await self.send_telegram(html.escape(reply), chat_id=cb_chat or None)
                        continue

                    msg = upd.get("message") or {}
                    text = (msg.get("text") or "").strip()
                    chat_id = str(msg.get("chat", {}).get("id", ""))
                    if not text:
                        continue
                    if self.tg_chat_id and chat_id != self.tg_chat_id:
                        continue

                    reply = await self._dispatch_remote_text(
                        "telegram", text, on_command, on_rollback, on_status, on_evolve
                    )
                    await self.send_telegram(html.escape(reply), chat_id=chat_id)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Telegram poll error: %s", exc)
                await asyncio.sleep(5.0)

    async def _poll_discord_loop(
        self,
        on_command: Callable[[str, str], Awaitable[str]],
        on_rollback: Callable[[int | None], Awaitable[str]],
        on_status: Callable[[], Awaitable[str]],
        on_evolve: Callable[[], Awaitable[str]],
    ) -> None:
        headers = {"Authorization": f"Bot {self.discord_token}"}
        while not self._stop_event.is_set():
            try:
                params: dict[str, Any] = {"limit": 10}
                if self._dc_last_id:
                    params["after"] = self._dc_last_id

                async with httpx.AsyncClient(timeout=15.0) as client:
                    resp = await client.get(
                        f"https://discord.com/api/v10/channels/{self.discord_channel_id}/messages",
                        headers=headers,
                        params=params,
                    )
                    resp.raise_for_status()
                    msgs = resp.json()

                if isinstance(msgs, list) and msgs:
                    # Discord returns newest first; process oldest first
                    ordered = list(reversed(msgs))
                    if self._dc_last_id is None:
                        # Skip backlog on initial startup
                        self._dc_last_id = ordered[-1]["id"]
                    else:
                        for msg in ordered:
                            self._dc_last_id = msg["id"]
                            author = msg.get("author") or {}
                            if author.get("bot"):
                                continue
                            text = (msg.get("content") or "").strip()
                            if not text:
                                continue
                            reply = await self._dispatch_remote_text(
                                "discord", text, on_command, on_rollback, on_status, on_evolve
                            )
                            await self.send_discord(reply)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Discord poll error: %s", exc)

            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=4.0)
            except asyncio.TimeoutError:
                continue
