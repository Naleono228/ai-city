"""Two-way Telegram bot integration (@naokiagentsbot) restricted strictly to TELEGRAM_ADMIN_USER_ID
(with fallback to TELEGRAM_ADMIN_USERNAME), including LAN / Tailscale mobile URL discovery (/view),
smart Mayor routing, /task, /fix, and rollback buttons.
"""

from __future__ import annotations

import asyncio
import html
import ipaddress
import json
import logging
import os
from pathlib import Path
import re
import socket
import subprocess
from typing import Any, Awaitable, Callable
from urllib.parse import urlparse

import httpx

from database import get_setting, set_setting

logger = logging.getLogger("ai_city.integrations")

ENV_PATH = Path(__file__).resolve().parent / ".env"

_TAILSCALE_NET = ipaddress.ip_network("100.64.0.0/10")
_RADMIN_NET = ipaddress.ip_network("26.0.0.0/8")
_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)


def _detect_tailscale_dns_name() -> str | None:
    """Return this node's Tailscale MagicDNS hostname (without trailing dot) if active."""
    try:
        res = subprocess.run(
            ["tailscale", "status", "--json"],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=3,
            creationflags=_NO_WINDOW,
        )
        if res.returncode == 0 and res.stdout.strip():
            payload = json.loads(res.stdout)
            dns_name = str((payload.get("Self") or {}).get("DNSName") or "").strip().rstrip(".")
            if dns_name:
                return dns_name
    except Exception:
        pass
    fallback = os.getenv("TAILSCALE_HTTPS_HOST", "").strip().rstrip(".")
    return fallback or None

_MD_TOKEN_RE = re.compile(
    r"\[([^\]]+)\]\((https?://[^\s)]+)\)"
    r"|(https?://[^\s<>()]+)"
    r"|\*\*([^*\n]+)\*\*"
)


def _trim_at_boundary(text: str, max_len: int) -> str:
    """Trim text cleanly at sentence or word boundary without cutting mid-word."""
    clean = (text or "").strip()
    if len(clean) <= max_len:
        return clean
    if max_len <= 1:
        return clean[:max_len]

    head = clean[: max_len - 1]
    min_sent = int(max_len * 0.45)
    best_sent = -1
    for sep in (". ", "! ", "? ", "\n"):
        pos = head.rfind(sep)
        if pos >= min_sent:
            end_pos = pos if sep == "\n" else pos + 1
            if end_pos > best_sent:
                best_sent = end_pos
    if best_sent > 0:
        sent_part = head[:best_sent].rstrip()
        return sent_part if sent_part.endswith((".", "!", "?")) else sent_part + "…"

    last_space = head.rfind(" ")
    if last_space >= int(max_len * 0.35):
        return head[:last_space].rstrip(" ,;:-") + "…"
    return head.rstrip(" ,;:-") + "…"


def _markdown_links_to_html(text: str) -> str:
    """Convert Markdown links, bare URLs, and **bold** spans into safe Telegram HTML."""
    raw = text or ""
    parts: list[str] = []
    cursor = 0

    for m in _MD_TOKEN_RE.finditer(raw):
        if m.start() > cursor:
            parts.append(html.escape(raw[cursor : m.start()]))

        if m.group(1) is not None and m.group(2) is not None:
            label = html.escape(m.group(1).strip())
            url = html.escape(m.group(2).strip(), quote=True)
            parts.append(f'<a href="{url}">{label}</a>')
        elif m.group(3) is not None:
            raw_url = m.group(3)
            clean_url = raw_url.rstrip(".,;:!?)]}>\"'")
            trail = raw_url[len(clean_url) :]
            short_host = (urlparse(clean_url).hostname or clean_url).removeprefix("www.")
            parts.append(
                f'<a href="{html.escape(clean_url, quote=True)}">{html.escape(short_host)}</a>'
                f"{html.escape(trail)}"
            )
        elif m.group(4) is not None:
            parts.append(f"<b>{html.escape(m.group(4))}</b>")

        cursor = m.end()

    if cursor < len(raw):
        parts.append(html.escape(raw[cursor:]))
    return "".join(parts)


def _find_safe_split(text: str, max_len: int) -> int:
    """Find a split index <= max_len that never breaks inside an HTML tag or open element."""
    limit = min(len(text), max_len)
    tag_stack: list[str] = []
    best_para = 0
    best_nl = 0
    best_sent = 0
    best_space = 0
    last_safe = 0

    i = 0
    while i < limit:
        ch = text[i]
        if ch == "<":
            end_gt = text.find(">", i + 1)
            if end_gt == -1 or end_gt >= limit:
                break
            tag_body = text[i + 1 : end_gt].strip()
            if tag_body.startswith("/"):
                tag_name = tag_body[1:].strip().lower()
                if tag_stack and tag_stack[-1] == tag_name:
                    tag_stack.pop()
            elif not tag_body.endswith("/"):
                tag_name = tag_body.split(None, 1)[0].lower()
                if tag_name in ("a", "b", "i", "code", "strong", "em"):
                    tag_stack.append(tag_name)
            i = end_gt + 1
            if not tag_stack:
                last_safe = i
            continue

        if not tag_stack:
            if ch == "\n":
                if i + 1 < limit and text[i + 1] == "\n":
                    best_para = i
                best_nl = i
            elif ch == " ":
                best_space = i
                if i > 0 and text[i - 1] in ".!?":
                    best_sent = i
            last_safe = i + 1
        i += 1

    if best_para >= int(max_len * 0.25):
        return best_para
    if best_nl >= int(max_len * 0.25):
        return best_nl
    if best_sent >= int(max_len * 0.25):
        return best_sent
    if best_space >= int(max_len * 0.2):
        return best_space
    if last_safe > 0:
        return last_safe
    return limit


def _split_telegram_html(text_html: str, max_len: int = 3800) -> list[str]:
    """Split a long Telegram HTML message into <= max_len chunks on safe boundaries."""
    remaining = (text_html or "").strip()
    if not remaining:
        return []
    if len(remaining) <= max_len:
        return [remaining]

    chunks: list[str] = []
    while len(remaining) > max_len:
        split_at = _find_safe_split(remaining, max_len)
        if split_at <= 0:
            split_at = max_len
        chunk = remaining[:split_at].rstrip()
        if chunk:
            chunks.append(chunk)
        remaining = remaining[split_at:].lstrip()
    if remaining:
        chunks.append(remaining)
    return chunks


def detect_network_urls(port: int = 5173) -> dict[str, Any]:
    """Detect local Wi-Fi/LAN IPv4 and Tailscale VPN IPv4 addresses for 1-tap mobile access."""
    ips: list[str] = []
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            addr = info[4][0]
            if addr and addr not in ips:
                ips.append(addr)
    except Exception:
        pass

    # Fallback via UDP socket connect probing outbound routing without sending packets
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            primary = s.getsockname()[0]
            if primary and primary not in ips:
                ips.insert(0, primary)
    except Exception:
        pass

    tailscale_ip: str | None = None
    lan_192: str | None = None
    lan_10: str | None = None
    lan_172: str | None = None

    for raw in ips:
        try:
            ip_obj = ipaddress.ip_address(raw)
        except ValueError:
            continue
        if ip_obj.version != 4 or ip_obj.is_loopback or ip_obj.is_link_local:
            continue
        if ip_obj in _TAILSCALE_NET:
            if not tailscale_ip:
                tailscale_ip = raw
            continue
        if ip_obj in _RADMIN_NET:
            continue
        if raw.startswith("192.168.") and not lan_192:
            lan_192 = raw
        elif raw.startswith("10.") and not lan_10:
            lan_10 = raw
        elif ip_obj.is_private and not lan_172:
            lan_172 = raw

    lan_ip = lan_192 or lan_10 or lan_172
    ts_dns = _detect_tailscale_dns_name()
    return {
        "port": port,
        "lan_ip": lan_ip,
        "lan_url": f"http://{lan_ip}:{port}" if lan_ip else None,
        "tailscale_ip": tailscale_ip,
        "tailscale_url": f"http://{tailscale_ip}:{port}" if tailscale_ip else None,
        "tailscale_dns": ts_dns,
        "tailscale_https_url": f"https://{ts_dns}" if ts_dns else None,
        "mobile_https_url": f"https://{ts_dns}/mobile" if ts_dns else None,
    }


def format_view_message(port: int = 5173) -> str:
    """Format an HTML Telegram message with 1-tap Wi-Fi LAN, Tailscale HTTPS /mobile, and 3D URLs."""
    net = detect_network_urls(port=port)
    lines = ["📱 <b>Открыть AI City Paris с телефона:</b>", ""]
    if net.get("mobile_https_url"):
        lines.append(
            f"📱 <b>Мобильный 2D-пульт iPhone (Tailscale HTTPS):</b>\n{html.escape(net['mobile_https_url'])}"
        )
        lines.append("")
    if net.get("tailscale_https_url"):
        lines.append(
            f"🔒 <b>3D-город по HTTPS (Tailscale):</b>\n{html.escape(net['tailscale_https_url'])}"
        )
        lines.append("")
    if net["lan_url"]:
        lines.append(f"🏠 <b>Домашний Wi-Fi (локальная сеть):</b>\n{html.escape(net['lan_url'])}")
    else:
        lines.append("🏠 <b>Домашний Wi-Fi:</b> локальный IPv4 не обнаружен")
    lines.append("")
    if net["tailscale_url"]:
        lines.append(f"🌍 <b>Tailscale VPN (HTTP по IP):</b>\n{html.escape(net['tailscale_url'])}")
    else:
        lines.append("🌍 <b>Tailscale:</b> интерфейс 100.x.y.z сейчас не активен")
    lines.append("")
    lines.append("<i>API и WebSocket автоматически проксируются через порт 5173.</i>")
    return "\n".join(lines)


class IntegrationsManager:
    """Manages two-way Telegram bot communication with numeric admin user_id & chat_id persistence."""

    def __init__(self) -> None:
        self.tg_token: str = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
        raw_admin_id = os.getenv("TELEGRAM_ADMIN_USER_ID", "").strip()
        self.admin_user_id: int | None = int(raw_admin_id) if raw_admin_id.isdigit() else None
        self.admin_username: str = (
            os.getenv("TELEGRAM_ADMIN_USERNAME", "").strip().lstrip("@").lower()
        )
        self.tg_chat_id: str = os.getenv("TELEGRAM_CHAT_ID", "").strip()

        self._stop_event = asyncio.Event()
        self._tg_task: asyncio.Task[None] | None = None
        self._bg_tasks: set[asyncio.Task[Any]] = set()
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
        """Allow commands and callbacks strictly from TELEGRAM_ADMIN_USER_ID (fallback: TELEGRAM_ADMIN_USERNAME)."""
        if self.admin_user_id is not None:
            return bool(user_obj) and user_obj.get("id") == self.admin_user_id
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
            missing_optional.append("OPENAI_API_KEY (опционально при активном agy CLI)")
        if not any(os.getenv(k, "").strip() for k in ("TAVILY_API_KEY", "SERPER_API_KEY", "BRAVE_API_KEY")):
            missing_optional.append("TAVILY_API_KEY / SERPER_API_KEY / BRAVE_API_KEY")
        if not self.tg_token:
            missing_optional.append("TELEGRAM_BOT_TOKEN")
        if self.admin_user_id is None and not self.admin_username:
            missing_optional.append("TELEGRAM_ADMIN_USER_ID")
        if not self.tg_chat_id:
            missing_optional.append("TELEGRAM_CHAT_ID (напишите /start боту)")

        net = detect_network_urls(port=5173)
        return {
            "openai_configured": bool(os.getenv("OPENAI_API_KEY", "").strip()),
            "web_search": "paid-key"
            if any(os.getenv(k, "").strip() for k in ("TAVILY_API_KEY", "SERPER_API_KEY", "BRAVE_API_KEY"))
            else "live-open-web",
            "telegram_bot_configured": self.telegram_bot_configured,
            "telegram_ready": self.telegram_ready,
            "telegram_bot_username": "@naokiagentsbot",
            "telegram_admin_user_id": self.admin_user_id,
            "telegram_admin_username": self.admin_username,
            "telegram_chat_bound": bool(self.tg_chat_id),
            "lan_url": net["lan_url"],
            "tailscale_url": net["tailscale_url"],
            "missing_env_vars": missing_optional,
        }

    async def send_chat_action(self, chat_id: str, action: str = "typing") -> None:
        """Show typing status in Telegram while LLM router or agent replies."""
        if not self.tg_token or not chat_id:
            return
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                await client.post(
                    f"https://api.telegram.org/bot{self.tg_token}/sendChatAction",
                    json={"chat_id": chat_id, "action": action},
                )
        except Exception:
            pass

    async def send_telegram(
        self,
        text_html: str,
        reply_markup: dict[str, Any] | None = None,
        chat_id: str | None = None,
    ) -> bool:
        """Send an HTML message (splitting cleanly if >3800 chars) via Telegram Bot API."""
        target_chat = str(chat_id or self.tg_chat_id or "").strip()
        if not self.tg_token or not target_chat:
            return False

        chunks = _split_telegram_html(text_html, max_len=3800)
        if not chunks:
            return False

        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                for idx, chunk in enumerate(chunks):
                    is_last = idx == len(chunks) - 1
                    payload: dict[str, Any] = {
                        "chat_id": target_chat,
                        "text": chunk,
                        "parse_mode": "HTML",
                        "disable_web_page_preview": True,
                    }
                    if reply_markup and is_last:
                        payload["reply_markup"] = reply_markup

                    resp = await client.post(
                        f"https://api.telegram.org/bot{self.tg_token}/sendMessage",
                        json=payload,
                    )
                    if resp.status_code == 400:
                        plain_text = html.unescape(re.sub(r"<[^>]+>", "", chunk))
                        fallback_payload: dict[str, Any] = {
                            "chat_id": target_chat,
                            "text": plain_text[:4000],
                            "disable_web_page_preview": True,
                        }
                        if reply_markup and is_last:
                            fallback_payload["reply_markup"] = reply_markup
                        resp = await client.post(
                            f"https://api.telegram.org/bot{self.tg_token}/sendMessage",
                            json=fallback_payload,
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
            _markdown_links_to_html(summary),
        ]
        if sources:
            lines.append("")
            lines.append("🔗 <b>Источники:</b>")
            for src in sources[:4]:
                raw_url = (src.get("url") or "").strip()
                if not raw_url:
                    continue
                stitle = html.escape(_trim_at_boundary(src.get("title") or raw_url, 95))
                surl = html.escape(raw_url, quote=True)
                lines.append(f'• <a href="{surl}">{stitle}</a>')
        await self.send_telegram("\n".join(lines))

    async def notify_mayor_evolution(self, evo_report: dict[str, Any]) -> None:
        """Send Chief AI Mayor evolution or /fix report with an inline «Откатить» button."""
        if not self.telegram_ready:
            return
        status = evo_report.get("status", "")
        trigger_type = evo_report.get("trigger_type", "manual")
        title = evo_report.get("title", "Эволюция AI City")
        summary = evo_report.get("summary", "")
        verdict = evo_report.get("mayor_verdict", "")
        evo_id = evo_report.get("id")
        changed_files = evo_report.get("changed_files") or []
        can_rollback = bool(evo_report.get("can_rollback") and evo_id)

        header = (
            "🛠 <b>Главный ИИ-Мэр • Правка кода (/fix)</b>"
            if trigger_type == "code_fix"
            else "👑 <b>Главный ИИ-Мэр • Отчёт эволюции</b>"
        )
        lines = [
            header,
            f"📌 <b>{html.escape(title)}</b> (статус: <code>{html.escape(status)}</code>)",
        ]
        if summary:
            lines.append(_markdown_links_to_html(_trim_at_boundary(summary, 500)))
        if changed_files:
            lines.append(f"📁 Файлы: <code>{html.escape(', '.join(changed_files[:4]))}</code>")
        if verdict:
            lines.append(f"🏛 Вердикт Мэра: {_markdown_links_to_html(_trim_at_boundary(verdict, 900))}")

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

    def _spawn_background(self, coro: Awaitable[Any]) -> None:
        task = asyncio.create_task(coro)
        self._bg_tasks.add(task)
        task.add_done_callback(self._bg_tasks.discard)

    def start_polling(
        self,
        on_smart_message: Callable[[str], Awaitable[str]],
        on_force_task: Callable[[str], Awaitable[str]],
        on_force_fix: Callable[[str], Awaitable[dict[str, Any]]],
        on_rule: Callable[[str], Awaitable[str]],
        on_digest: Callable[[], Awaitable[str]],
        on_rollback: Callable[[int | None], Awaitable[str]],
        on_status: Callable[[], Awaitable[str]],
        on_evolve: Callable[[], Awaitable[dict[str, Any]]],
    ) -> None:
        """Start Telegram long-polling if TELEGRAM_BOT_TOKEN is configured."""
        self._stop_event.clear()
        if self.tg_token and (self._tg_task is None or self._tg_task.done()):
            self._tg_task = asyncio.create_task(
                self._poll_telegram_loop(
                    on_smart_message=on_smart_message,
                    on_force_task=on_force_task,
                    on_force_fix=on_force_fix,
                    on_rule=on_rule,
                    on_digest=on_digest,
                    on_rollback=on_rollback,
                    on_status=on_status,
                    on_evolve=on_evolve,
                ),
                name="ai-city-telegram-poll",
            )

    async def stop(self) -> None:
        """Stop Telegram polling and background command tasks cleanly."""
        self._stop_event.set()
        for t in list(self._bg_tasks):
            t.cancel()
        if self._tg_task is not None:
            self._tg_task.cancel()
            try:
                await self._tg_task
            except asyncio.CancelledError:
                pass
            self._tg_task = None

    @staticmethod
    def _split_command(text: str) -> tuple[str, str]:
        """Parse '/cmd@bot arg text' into normalized command ('/cmd') and argument string."""
        parts = text.strip().split(maxsplit=1)
        cmd_raw = parts[0].lower()
        cmd = cmd_raw.split("@", 1)[0]
        arg = parts[1].strip() if len(parts) > 1 else ""
        return cmd, arg

    async def _run_fix_and_report_errors(
        self,
        chat_id: str,
        arg: str,
        on_force_fix: Callable[[str], Awaitable[dict[str, Any]]],
    ) -> None:
        try:
            report = await on_force_fix(arg)
            status = report.get("status", "")
            if status in ("error", "skipped_limit"):
                msg = report.get("message") or report.get("mayor_verdict") or "Не удалось выполнить /fix."
                await self.send_telegram(f"⚠️ {html.escape(msg)}", chat_id=chat_id)
        except Exception as exc:
            logger.exception("Background /fix failed: %s", exc)
            await self.send_telegram(f"⚠️ Сбой при правке кода: {html.escape(str(exc))}", chat_id=chat_id)

    async def _run_evolve_and_report_errors(
        self,
        chat_id: str,
        on_evolve: Callable[[], Awaitable[dict[str, Any]]],
    ) -> None:
        try:
            report = await on_evolve()
            status = report.get("status", "")
            if status in ("error", "skipped_limit"):
                msg = report.get("message") or "Не удалось запустить эволюцию."
                await self.send_telegram(f"⚠️ {html.escape(msg)}", chat_id=chat_id)
        except Exception as exc:
            logger.exception("Background /evolve failed: %s", exc)
            await self.send_telegram(f"⚠️ Сбой эволюции: {html.escape(str(exc))}", chat_id=chat_id)

    async def _poll_telegram_loop(
        self,
        on_smart_message: Callable[[str], Awaitable[str]],
        on_force_task: Callable[[str], Awaitable[str]],
        on_force_fix: Callable[[str], Awaitable[dict[str, Any]]],
        on_rule: Callable[[str], Awaitable[str]],
        on_digest: Callable[[], Awaitable[str]],
        on_rollback: Callable[[int | None], Awaitable[str]],
        on_status: Callable[[], Awaitable[str]],
        on_evolve: Callable[[], Awaitable[dict[str, Any]]],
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

                    if text.startswith("/"):
                        cmd, arg = self._split_command(text)

                        if cmd in ("/start", "/help", "/помощь"):
                            admin_label = (
                                f"ID {self.admin_user_id}"
                                if self.admin_user_id is not None
                                else f"@{self.admin_username}"
                            )
                            welcome = (
                                f"🏙 <b>AI City Paris подключён!</b>\n"
                                f"Администратор: <code>{html.escape(admin_label)}</code>\n\n"
                                "Обычные сообщения без команды сначала читает <b>Главный ИИ-Мэр</b>: "
                                "на вопросы и болтовню он отвечает сразу (без создания лишних задач), "
                                "а просьбы к отделам или правки кода направляет по адресу.\n\n"
                                "<b>Команды управления:</b>\n"
                                "• <code>/view</code> — ссылки для входа с телефона (Wi-Fi + Tailscale)\n"
                                "• <code>/task текст</code> — принудительно поставить задачу агентам\n"
                                "• <code>/fix текст</code> — попросить Мэра безопасно поправить код\n"
                                "• <code>/status</code> — состояние города и активные модели\n"
                                "• <code>/digest</code> — утренний дайджест Аналитики\n"
                                "• <code>/evolve</code> — запустить авто-эволюцию Мэра\n"
                                "• <code>/rollback</code> — откатить последнюю правку\n"
                                "• <code>/rule текст</code> — записать правило в Академию"
                            )
                            await self.send_telegram(welcome, chat_id=chat_id)
                            continue

                        if cmd in ("/view", "/вид"):
                            await self.send_telegram(format_view_message(5173), chat_id=chat_id)
                            continue

                        if cmd in ("/status", "/статус"):
                            await self.send_telegram(html.escape(await on_status()), chat_id=chat_id)
                            continue

                        if cmd in ("/digest", "/дайджест"):
                            await self.send_telegram(html.escape(await on_digest()), chat_id=chat_id)
                            continue

                        if cmd in ("/rollback", "/откат"):
                            await self.send_telegram(html.escape(await on_rollback(None)), chat_id=chat_id)
                            continue

                        if cmd in ("/rule", "/правило"):
                            if not arg:
                                await self.send_telegram(
                                    "📘 Укажите правило после команды, например:\n<code>/rule Всегда добавляй источники со ссылками</code>",
                                    chat_id=chat_id,
                                )
                                continue
                            await self.send_telegram(html.escape(await on_rule(arg)), chat_id=chat_id)
                            continue

                        if cmd in ("/task", "/задача"):
                            if not arg:
                                await self.send_telegram(
                                    "🤖 Укажите текст задачи после команды, например:\n<code>/task Найди свежие новости про AI агентов</code>",
                                    chat_id=chat_id,
                                )
                                continue
                            await self.send_telegram(html.escape(await on_force_task(arg)), chat_id=chat_id)
                            continue

                        if cmd in ("/fix", "/правки"):
                            if not arg:
                                await self.send_telegram(
                                    "🛠 Опишите, что поправить в проекте, например:\n<code>/fix Сделай кнопку чата чуть ярче</code>",
                                    chat_id=chat_id,
                                )
                                continue
                            await self.send_telegram(
                                "👑 <b>Главный ИИ-Мэр</b> принял <code>/fix</code>: создаю изолированную Git-ветку, "
                                "вношу точечные правки, проверяю сборку и diff… Отчёт с кнопкой отката придёт сюда.",
                                chat_id=chat_id,
                            )
                            self._spawn_background(self._run_fix_and_report_errors(chat_id, arg, on_force_fix))
                            continue

                        if cmd in ("/evolve", "/эволюция"):
                            await self.send_telegram(
                                "🧬 Запускаю цикл безопасной Git-эволюции Главного ИИ-Мэра… Отчёт придёт после проверки сборки.",
                                chat_id=chat_id,
                            )
                            self._spawn_background(self._run_evolve_and_report_errors(chat_id, on_evolve))
                            continue

                    await self.send_chat_action(chat_id, "typing")
                    reply = await on_smart_message(text)
                    await self.send_telegram(html.escape(reply), chat_id=chat_id)

            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.warning("Telegram poll error: %s", exc)
                await asyncio.sleep(5.0)
