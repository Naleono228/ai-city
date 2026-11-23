"""Asynchronous multi-agent orchestration engine with relay pipelines,
5-stage Academy training, Chief AI Mayor evolution, smart intent routing, and LLM priority queue.
"""

from __future__ import annotations

import asyncio
from collections import deque
from datetime import datetime
import json
import logging
import os
from pathlib import Path
import re
import time
from typing import Any

import aiosqlite
from dotenv import load_dotenv

from academy import AcademyManager
from database import append_mayor_dialog, get_db, get_recent_mayor_dialog
from evolution import EvolutionManager
from integrations import IntegrationsManager
from llm_client import TieredLLMClient, extract_json_object
from naoki_bridge import NaokiBridgeClient
from pipeline import PipelineManager

logger = logging.getLogger("ai_city.engine")

ENV_PATH = Path(__file__).resolve().parent / ".env"

ACADEMY_STAND_X = [-5.8, -2.9, 0.0, 2.9, 5.8]

CAFE_TERRACE_TABLES = [
    (-6.0, -7.2),
    (-3.4, -7.2),
    (3.4, -7.2),
    (6.0, -7.2),
    (-4.7, -9.4),
    (4.7, -9.4),
]

BUILDING_METADATA: dict[str, dict[str, Any]] = {
    "Академия": {
        "door_x": 0.0,
        "door_z": -22.0,
        "boulevard_z": -14.0,
        "bank": "north",
        "channel": "#академия",
        "width": 15.0,
        "depth": 11.0,
        "stations": [
            (2.9, -3.9),
            (-6.0, 3.0),
            (-4.2, 3.0),
            (-2.5, 3.0),
            (2.5, 3.0),
            (4.2, 3.0),
            (6.0, 3.0),
        ],
    },
    "Аналитика": {
        "door_x": -30.0,
        "door_z": -22.5,
        "boulevard_z": -14.0,
        "bank": "north",
        "channel": "#аналитика",
        "width": 14.0,
        "depth": 10.0,
        "stations": [
            (-4.8, -2.2),
            (-1.6, -2.2),
            (1.6, -2.2),
            (4.8, -2.2),
            (-4.2, 1.6),
            (0.0, 2.0),
            (4.2, 1.6),
        ],
    },
    "Контент-Завод": {
        "door_x": 30.0,
        "door_z": -22.5,
        "boulevard_z": -14.0,
        "bank": "north",
        "channel": "#контент",
        "width": 14.0,
        "depth": 10.0,
        "stations": [
            (-4.8, -2.2),
            (-1.6, -2.2),
            (1.6, -2.2),
            (4.8, -2.2),
            (-4.2, 1.6),
            (0.0, 2.0),
            (4.2, 1.6),
        ],
    },
    "Разработка": {
        "door_x": -24.0,
        "door_z": 22.5,
        "boulevard_z": 14.0,
        "bank": "south",
        "channel": "#разработка",
        "width": 14.0,
        "depth": 10.0,
        "stations": [
            (-4.8, -2.2),
            (-1.6, -2.2),
            (1.6, -2.2),
            (4.8, -2.2),
            (-4.2, 1.6),
            (0.0, 2.0),
            (4.2, 1.6),
        ],
    },
    "Кафе": {
        "door_x": 24.0,
        "door_z": 22.5,
        "boulevard_z": 14.0,
        "bank": "south",
        "channel": "#кафе",
        "width": 14.0,
        "depth": 10.0,
        "stations": [
            (0.0, 4.45),
            (-4.2, -2.2),
            (0.0, -2.4),
            (4.2, -2.2),
            (-4.2, 1.4),
            (0.0, 1.8),
            (4.2, 1.4),
        ],
    },
}

CHANNEL_TO_BUILDING: dict[str, str] = {
    meta["channel"]: name for name, meta in BUILDING_METADATA.items()
}

DEPARTMENT_KEYWORDS: dict[str, tuple[str, ...]] = {
    "Аналитика": (
        "аналит",
        "метрик",
        "данн",
        "прогноз",
        "дайджест",
        "новост",
        "сводк",
        "рынк",
        "воронк",
        "дашборд",
        "отчет",
        "исслед",
    ),
    "Контент-Завод": (
        "контент",
        "пост",
        "стать",
        "сценар",
        "черновик",
        "текст",
        "тренд",
        "темы",
        "бренд",
        "публикац",
        "smm",
        "редакт",
    ),
    "Разработка": (
        "код",
        "баг",
        "api",
        "sql",
        "сервер",
        "тест",
        "синтаксис",
        "аудит код",
        "проверку код",
        "проверка код",
        "3d",
        "фронтенд",
        "бэкенд",
        "fps",
        "реакт",
    ),
    "Кафе": (
        "кафе",
        "кофе",
        "кофейн",
        "синк",
        "брейншторм",
        "нетворк",
        "иде",
        "команд",
    ),
    "Академия": (
        "урок",
        "обуч",
        "метод",
        "академ",
        "гипотез",
        "правил",
        "практик",
    ),
}

SIMULATED_CRITIC_LESSONS: dict[str, list[tuple[str, str]]] = {
    "Аналитика": [
        (
            "Проверена актуальность веб-источников и полнота сводки.",
            "В аналитических дайджестах из сети всегда фиксировать первоисточник, дату и ключевой вывод.",
        ),
        (
            "Сверена сопоставимость фактов между несколькими открытыми источниками.",
            "Сверять рыночные новости минимум по двум независимым ресурсам перед публикацией сводки.",
        ),
    ],
    "Контент-Завод": [
        (
            "Черновик опирается на актуальный инфоповод и живые ссылки.",
            "Начинать посты с главного факта из найденной статьи и прикреплять ссылку на источник.",
        ),
        (
            "Проверены структура лида и ясность целевого действия.",
            "Удерживать фокус черновика на одной ключевой теме без перегрузки терминами.",
        ),
    ],
    "Разработка": [
        (
            "Аудит кода подтвердил корректный синтаксис и выявил зоны рефакторинга.",
            "Перед любым слиянием проверять Python AST, отсутствие console.log и сборку Vite.",
        ),
        (
            "Проверены контракты API и устойчивость к сетевым таймаутам.",
            "Все внешние HTTP-запросы ограничивать таймаутом и защищать проверкой публичных URL.",
        ),
    ],
    "Кафе": [
        (
            "Идеи сгруппированы по отделам с понятными следующими шагами.",
            "После обсуждения в Кафе формулировать конкретные задачи для профильных кварталов.",
        ),
    ],
    "Академия": [
        (
            "Методика структурирована в виде проверяемых правил с тегами поиска.",
            "Каждое правило в Академии снабжать понятными тегами для точной релевантной выборки.",
        ),
    ],
}

_RULE_RE = re.compile(
    r"^(?:/rule|/правило|запомни(?:\s+правило)?|правило)\s*[:\-]?\s*(.+)$", re.I
)


def compute_agent_target(
    agent: dict[str, Any],
    buildings_by_id: dict[int, dict[str, Any]],
    home_rank: dict[int, int] | None = None,
    cafe_visitors: dict[int, dict[str, int]] | None = None,
    academy_by_agent: dict[int, tuple[int, int]] | None = None,
) -> dict[str, Any]:
    """Compute target building, station_kind, station_index, Academy stage/slot, and 3D coords."""
    home = buildings_by_id[int(agent["building_id"])]
    hx, hz = float(home["x"]), float(home["z"])

    academy = next((b for b in buildings_by_id.values() if b["name"] == "Академия"), home)
    cafe = next((b for b in buildings_by_id.values() if b["name"] == "Кафе"), home)

    agent_id = int(agent["id"])
    rank = (home_rank or {}).get(agent_id, (agent_id - 1) % 7)

    academy_stage: int | None = None
    academy_slot: int | None = None

    if academy_by_agent and agent_id in academy_by_agent:
        stage, slot = academy_by_agent[agent_id]
        stage = max(1, min(5, int(stage)))
        slot = 1 if slot else 0
        station_kind = "academy"
        station_index = stage - 1
        academy_stage = stage
        academy_slot = slot
        target_b = academy
        tx = round(float(academy["x"]) + ACADEMY_STAND_X[station_index] + (0.5 if slot else -0.5), 2)
        tz = round(float(academy["z"]) - 1.2, 2)
    elif cafe_visitors and agent_id in cafe_visitors and agent.get("status") == "idle":
        seat = int(cafe_visitors[agent_id].get("seat", 0)) % len(CAFE_TERRACE_TABLES)
        station_kind = "terrace"
        station_index = seat
        target_b = cafe
        table_x, table_z = CAFE_TERRACE_TABLES[seat]
        tx = round(float(cafe["x"]) + table_x - 0.75, 2)
        tz = round(float(cafe["z"]) + table_z, 2)
    else:
        station_kind = "home"
        station_index = rank
        target_b = home
        meta = BUILDING_METADATA.get(home["name"], BUILDING_METADATA["Академия"])
        stations = meta["stations"]
        sx, sz = stations[station_index % len(stations)]
        tx = round(hx + sx, 2)
        tz = round(hz + sz, 2)

    return {
        "x": tx,
        "z": tz,
        "home_x": round(hx, 2),
        "home_z": round(hz, 2),
        "target_building_id": int(target_b["id"]),
        "target_building_name": target_b["name"],
        "station_kind": station_kind,
        "station_index": station_index,
        "academy_stage": academy_stage,
        "academy_slot": academy_slot,
    }


def _tokenize_ru_en(text: str) -> set[str]:
    return {w for w in re.findall(r"[а-яёa-z0-9]{3,}", (text or "").lower())}


class AICityEngine:
    """Orchestrates relay pipelines, Academy exams, Mayor evolution, Telegram routing, and LLM queue."""

    def __init__(self) -> None:
        load_dotenv(ENV_PATH)
        self.llm = TieredLLMClient()
        try:
            self.tick_seconds: float = max(1.0, float(os.getenv("ENGINE_TICK_SECONDS", "5")))
        except ValueError:
            self.tick_seconds = 5.0

        try:
            self.max_active_pipelines: int = max(1, min(6, int(os.getenv("MAX_ACTIVE_PIPELINES", "3"))))
        except ValueError:
            self.max_active_pipelines = 3

        self.speed: float = 1.0
        self.paused: bool = False
        self.logs: deque[dict[str, Any]] = deque(maxlen=60)
        self._log_seq: int = 0
        self._tick_count: int = 0
        self._lock = asyncio.Lock()
        self._stop_event = asyncio.Event()
        self._wake_event = asyncio.Event()
        self._task: asyncio.Task[None] | None = None

        self.activity: dict[int, dict[str, Any]] = {}
        self._busy: dict[int, int] = {}
        self.handoffs: deque[dict[str, Any]] = deque(maxlen=40)
        self._handoff_seq: int = 0
        self._jobs: dict[str, asyncio.Task[Any]] = {}
        self._cafe_visitors: dict[int, dict[str, int]] = {}
        self._shared_task_ids: set[int] = set()

        self.evolution = EvolutionManager()
        self.integrations = IntegrationsManager()
        self.naoki_bridge = NaokiBridgeClient()
        self.pipeline = PipelineManager(self)
        self.academy = AcademyManager(self)

        if self.llm.active_provider != "none":
            mode_label = (
                f"3-Tier {self.llm.active_provider} "
                f"(chat={self.llm.chat_model} | mayor={self.llm.mayor_model} | worker={self.llm.worker_model})"
            )
        else:
            mode_label = "Живой поиск + синтез"
        self.add_log(
            "system",
            f"AI City Paris запущен (35 агентов). Режим: {mode_label}.",
            agent="Система",
            building="Академия",
        )

    @property
    def mode(self) -> str:
        provider = self.llm.active_provider
        return provider if provider != "none" else "live-web"

    @staticmethod
    def building_channel(building_name: str) -> str:
        return BUILDING_METADATA.get(building_name, {}).get("channel", "#академия")

    @staticmethod
    def make_tags(text: str) -> str:
        return " ".join(sorted(_tokenize_ru_en(text)))

    def set_controls(self, speed: float | None = None, paused: bool | None = None) -> None:
        if speed is not None and speed in (1.0, 2.0, 4.0):
            self.speed = float(speed)
        if paused is not None:
            self.paused = bool(paused)
        self._wake_event.set()

    def set_activity(
        self,
        agent_id: int | None,
        kind: str,
        label: str,
        progress: float | None = None,
        task_id: int | None = None,
    ) -> None:
        if agent_id is None:
            return
        self.activity[int(agent_id)] = {
            "kind": kind,
            "label": label,
            "progress": progress,
            "task_id": task_id,
            "expires": None,
        }

    def finish_activity(self, agent_id: int | None, label: str = "✅ Готово") -> None:
        if agent_id is None:
            return
        self.activity[int(agent_id)] = {
            "kind": "done",
            "label": label,
            "progress": 1.0,
            "task_id": None,
            "expires": time.monotonic() + 6.0,
        }

    def clear_activity(self, agent_id: int | None) -> None:
        if agent_id is None:
            return
        self.activity.pop(int(agent_id), None)

    def get_activity(self, agent_id: int) -> dict[str, Any]:
        entry = self.activity.get(int(agent_id))
        if not entry:
            return {"kind": "", "label": "", "progress": None}
        expires = entry.get("expires")
        if expires is not None and time.monotonic() > expires:
            self.activity.pop(int(agent_id), None)
            return {"kind": "", "label": "", "progress": None}
        return {
            "kind": entry.get("kind", ""),
            "label": entry.get("label", ""),
            "progress": entry.get("progress"),
        }

    async def acquire_agent(self, db: aiosqlite.Connection, agent_id: int, status: str) -> None:
        aid = int(agent_id)
        self._busy[aid] = self._busy.get(aid, 0) + 1
        self._cafe_visitors.pop(aid, None)
        await db.execute("UPDATE agents SET status = ? WHERE id = ?", (status, aid))

    async def release_agent(self, db: aiosqlite.Connection, agent_id: int) -> None:
        aid = int(agent_id)
        cnt = max(0, self._busy.get(aid, 0) - 1)
        if cnt == 0:
            self._busy.pop(aid, None)
            await db.execute("UPDATE agents SET status = 'idle', live_status = '' WHERE id = ?", (aid,))
        else:
            self._busy[aid] = cnt

    async def award_agent_xp(
        self,
        db: aiosqlite.Connection,
        agent_id: int,
        delta: int,
        inc_tasks: bool = False,
    ) -> tuple[bool, int, int]:
        row = await (await db.execute("SELECT xp, level FROM agents WHERE id = ?", (agent_id,))).fetchone()
        if not row:
            return False, 1, 0
        old_xp = int(row["xp"] or 0)
        old_lvl = int(row["level"] or 1)
        new_xp = old_xp + int(delta)
        new_lvl = 1 + new_xp // 100
        if inc_tasks:
            await db.execute(
                "UPDATE agents SET xp = ?, level = ?, tasks_done = tasks_done + 1 WHERE id = ?",
                (new_xp, new_lvl, agent_id),
            )
        else:
            await db.execute(
                "UPDATE agents SET xp = ?, level = ? WHERE id = ?",
                (new_xp, new_lvl, agent_id),
            )
        return new_lvl > old_lvl, new_lvl, new_xp

    def emit_handoff(
        self,
        task_id: int | None,
        from_agent_id: int | None,
        to_agent_id: int | None,
        from_building: str,
        to_building: str,
        label: str,
        color: str = "#f5c542",
    ) -> dict[str, Any]:
        self._handoff_seq += 1
        ev = {
            "id": self._handoff_seq,
            "ts": int(time.time() * 1000),
            "task_id": task_id,
            "from_agent_id": from_agent_id,
            "to_agent_id": to_agent_id,
            "from_building": from_building,
            "to_building": to_building,
            "label": label,
            "color": color,
        }
        self.handoffs.append(ev)
        return ev

    async def wait_unpaused(self) -> None:
        while self.paused and not self._stop_event.is_set():
            await asyncio.sleep(0.5)

    async def dwell(self, start_monotonic: float, base: float = 2.5) -> None:
        target = base / max(1.0, self.speed)
        rem = target - (time.monotonic() - start_monotonic)
        if rem > 0 and not self._stop_event.is_set():
            try:
                await asyncio.wait_for(self._stop_event.wait(), timeout=rem)
            except asyncio.TimeoutError:
                pass

    def add_log(
        self,
        event_type: str,
        message: str,
        agent: str = "Система",
        building: str = "Академия",
    ) -> dict[str, Any]:
        self._log_seq += 1
        entry = {
            "id": self._log_seq,
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "type": event_type,
            "agent": agent,
            "building": building,
            "message": message,
        }
        self.logs.append(entry)
        return entry

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._stop_event.clear()
            self._task = asyncio.create_task(self.run_forever(), name="ai-city-engine")

        self.integrations.start_polling(
            on_smart_message=self.handle_telegram_smart_message,
            on_force_task=self.handle_force_task,
            on_force_fix=self.trigger_code_fix,
            on_rule=self._handle_remote_rule,
            on_digest=self._handle_remote_digest,
            on_rollback=self._handle_remote_rollback,
            on_status=self._handle_remote_status,
            on_evolve=self._handle_remote_evolve,
        )

    async def stop(self) -> None:
        self._stop_event.set()
        self._wake_event.set()
        await self.integrations.stop()

        for job in list(self._jobs.values()):
            job.cancel()
        if self._jobs:
            await asyncio.gather(*self._jobs.values(), return_exceptions=True)
            self._jobs.clear()

        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def run_forever(self) -> None:
        try:
            await asyncio.sleep(1.0)
            while not self._stop_event.is_set():
                if not self.paused:
                    try:
                        await self.tick()
                    except Exception as exc:
                        logger.exception("Engine tick failed: %s", exc)
                        self.add_log("system", f"Ошибка цикла движка: {exc}")

                interval = max(0.7, self.tick_seconds / max(1.0, self.speed))
                self._wake_event.clear()
                try:
                    await asyncio.wait_for(self._wake_event.wait(), timeout=interval)
                except asyncio.TimeoutError:
                    continue
        except asyncio.CancelledError:
            raise

    async def _post_message(
        self,
        db: aiosqlite.Connection,
        channel: str,
        text: str,
        agent_id: int | None = None,
        sender_name: str = "Система",
        sender_role: str = "",
        sources: list[dict[str, str]] | None = None,
        origin: str = "city",
        evolution_id: int | None = None,
    ) -> int:
        sources_json = json.dumps(sources or [], ensure_ascii=False)
        cur = await db.execute(
            """
            INSERT INTO messages (channel, agent_id, sender_name, sender_role, text, sources_json, origin, evolution_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (channel, agent_id, sender_name, sender_role, text, sources_json, origin, evolution_id),
        )
        return int(cur.lastrowid)

    async def _load_relevant_lessons(
        self,
        db: aiosqlite.Connection,
        task_title: str,
        building_name: str,
        limit: int = 5,
    ) -> list[dict[str, Any]]:
        """Score Academy rules by keyword overlap, department category, user corrections, and recency."""
        cur = await db.execute(
            """
            SELECT l.id, l.insight, l.created_at, l.category, l.tags, l.source,
                   a.name AS agent_name
            FROM lessons l
            JOIN agents a ON a.id = l.agent_id
            ORDER BY l.id DESC
            LIMIT 60
            """
        )
        rows = [dict(r) for r in await cur.fetchall()]
        if not rows:
            return []

        query_tokens = _tokenize_ru_en(task_title)
        scored: list[tuple[float, dict[str, Any]]] = []
        for idx, row in enumerate(rows):
            lesson_tokens = _tokenize_ru_en(f"{row['insight']} {row.get('tags', '')}")
            overlap = len(query_tokens & lesson_tokens)
            score = overlap * 3.0
            if row.get("category") == building_name:
                score += 2.0
            if row.get("source") == "user_correction":
                score += 2.0
            score += 1.0 / (1.0 + idx * 0.15)
            scored.append((score, row))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [item[1] for item in scored[:limit]]

    def _build_executor_prompt(self, agent: dict[str, Any], lessons: list[dict[str, Any]]) -> str:
        if lessons:
            lessons_block = "\n".join(
                f"{idx}. [{item['agent_name']} | {item.get('category') or 'Общее'}] {item['insight']}"
                for idx, item in enumerate(lessons, start=1)
            )
        else:
            lessons_block = "1. Уроков пока нет — проверяй достоверность фактов и ссылок."
        return (
            f"{agent.get('system_prompt', '')}\n\n"
            "=== Релевантные выученные правила из Академии (учитывай обязательно) ===\n"
            f"{lessons_block}"
        )

    def _is_code_audit_task(self, title: str, building_name: str) -> bool:
        low = (title or "").lower()
        return building_name == "Разработка" and any(
            kw in low for kw in ("код", "баг", "синтаксис", "аудит", "провер", "статичес", "рефактор")
        )

    def _synthesize_web_report(
        self,
        agent: dict[str, Any],
        building_name: str,
        task_title: str,
        research: dict[str, Any],
        lessons: list[dict[str, Any]],
    ) -> str:
        sources = research.get("sources", [])
        if not sources:
            return (
                f"Выполнил поиск по цели «{task_title}» ({research.get('provider')}), "
                "однако открытых результатов не нашлось."
            )

        lead = sources[0]
        bullets = "; ".join(f"{s['title']}" for s in sources[:3])
        excerpt_hint = lead.get("excerpt") or lead.get("snippet") or ""
        excerpt_hint = excerpt_hint[:180].strip()
        lesson_hint = lessons[0]["insight"][:90] if lessons else ""

        if building_name == "Контент-Завод":
            return (
                f"Черновик по теме «{task_title}» готов на основе {len(sources)} источников ({bullets}). "
                f"Ключевой тезис: {excerpt_hint}. Добавлены кликабельные ссылки и CTA."
            )
        if building_name == "Аналитика":
            return (
                f"Сводка по цели «{task_title}» ({len(sources)} источника из сети): {bullets}. "
                f"Детали: {excerpt_hint}. Правило Академии учтено ({lesson_hint}…)."
            )
        return (
            f"Изучил в сети «{task_title}» ({len(sources)} источника): {bullets}. "
            f"Выжимка: {excerpt_hint}"
        )

    def _synthesize_code_report(self, audit: dict[str, Any], task_title: str) -> str:
        findings = audit.get("findings", [])
        if findings:
            top = "; ".join(f"{f['file']}:{f['line']} — {f['message']}" for f in findings[:2])
            return f"Аудит кода («{task_title}»): {audit['summary']} Находки: {top}"
        return f"Аудит кода («{task_title}»): {audit['summary']} Критических проблем не найдено."

    def _fallback_lesson(
        self,
        building_name: str,
        task_id: int,
        recent_insights: set[str],
    ) -> tuple[str, str]:
        candidates = SIMULATED_CRITIC_LESSONS.get(building_name, SIMULATED_CRITIC_LESSONS["Академия"])
        chosen_finding, chosen_insight = candidates[task_id % len(candidates)]
        for finding, insight in candidates:
            if insight not in recent_insights:
                chosen_finding, chosen_insight = finding, insight
                break
        return chosen_finding, chosen_insight

    def _infer_department_name(self, title: str) -> str:
        lowered = (title or "").lower()
        scores: dict[str, int] = {}
        for dept, keywords in DEPARTMENT_KEYWORDS.items():
            scores[dept] = sum(1 for kw in keywords if kw in lowered)
        best_dept, best_score = max(scores.items(), key=lambda item: item[1])
        if best_score > 0:
            return best_dept
        return ("Аналитика", "Контент-Завод", "Разработка", "Кафе")[self._tick_count % 4]

    async def _check_due_schedules(self, db: aiosqlite.Connection) -> None:
        """Check scheduled background missions (e.g., daily morning digest)."""
        cur = await db.execute("SELECT * FROM schedules WHERE enabled = 1 ORDER BY id ASC")
        schedules = [dict(r) for r in await cur.fetchall()]
        now_local = datetime.now()
        today_str = now_local.strftime("%Y-%m-%d")
        hhmm_now = now_local.strftime("%H:%M")

        for sch in schedules:
            last_run = sch.get("last_run_at")
            due = False
            if last_run is not None:
                try:
                    last_dt = datetime.fromisoformat(last_run)
                except ValueError:
                    last_dt = None
                if last_dt is not None:
                    elapsed_min = (now_local - last_dt).total_seconds() / 60.0
                    if sch["interval_minutes"] >= 1440:
                        if last_dt.strftime("%Y-%m-%d") != today_str and hhmm_now >= sch["schedule_time"]:
                            due = True
                    elif elapsed_min >= sch["interval_minutes"]:
                        due = True
            else:
                if sch["interval_minutes"] >= 1440 and hhmm_now >= sch["schedule_time"]:
                    due = True

            if due:
                await self._enqueue_schedule(db, sch)

    async def _enqueue_schedule(self, db: aiosqlite.Connection, sch: dict[str, Any]) -> int:
        b_row = await (
            await db.execute("SELECT id FROM buildings WHERE name = ?", (sch["building_name"],))
        ).fetchone()
        b_id = int(b_row["id"]) if b_row else None
        origin = "digest" if sch["building_name"] == "Аналитика" else "schedule"
        cur_t = await db.execute(
            """
            INSERT INTO tasks (title, assigned_agent_id, status, result, building_id, origin, created_at)
            VALUES (?, NULL, 'pending', NULL, ?, ?, datetime('now'))
            """,
            (sch["task_template"], b_id, origin),
        )
        task_id = int(cur_t.lastrowid)

        await db.execute(
            "UPDATE schedules SET last_run_at = ? WHERE id = ?",
            (datetime.now().strftime("%Y-%m-%d %H:%M:%S"), sch["id"]),
        )
        self.add_log(
            "new_task",
            f"Расписание «{sch['name']}» запустило задачу в {sch['building_name']}.",
            agent="Планировщик",
            building=sch["building_name"],
        )
        return task_id

    async def run_schedule_now(self, schedule_id: int) -> dict[str, Any]:
        """Trigger a scheduled task immediately via API."""
        async with get_db() as db:
            row = await (
                await db.execute("SELECT * FROM schedules WHERE id = ?", (schedule_id,))
            ).fetchone()
            if not row:
                return {"ok": False, "message": "Расписание не найдено."}
            sch = dict(row)
            task_id = await self._enqueue_schedule(db, sch)
            await db.commit()
        self._wake_event.set()
        return {"ok": True, "task_id": task_id, "schedule": sch["name"]}

    async def _ambient_cafe(self, db: aiosqlite.Connection) -> None:
        """Manage Cafe terrace visitors and share real completed mission takeaways (no canned lines)."""
        expired = [aid for aid, info in self._cafe_visitors.items() if info["ttl"] <= 1]
        for aid in expired:
            self._cafe_visitors.pop(aid, None)
        for info in self._cafe_visitors.values():
            info["ttl"] -= 1

        if len(self._cafe_visitors) < 4 and self._tick_count % 2 == 1:
            rows = await (
                await db.execute(
                    """
                    SELECT a.id, a.name, a.role, b.name AS building_name
                    FROM agents a
                    JOIN buildings b ON b.id = a.building_id
                    WHERE a.status = 'idle' AND b.name != 'Кафе'
                    ORDER BY RANDOM()
                    LIMIT 6
                    """
                )
            ).fetchall()
            used_seats = {info["seat"] for info in self._cafe_visitors.values()}
            free_seat = next((s for s in range(len(CAFE_TERRACE_TABLES)) if s not in used_seats), None)
            visitor = next(
                (
                    dict(r)
                    for r in rows
                    if int(r["id"]) not in self._cafe_visitors and self._busy.get(int(r["id"]), 0) == 0
                ),
                None,
            )
            if visitor and free_seat is not None:
                vid = int(visitor["id"])
                self._cafe_visitors[vid] = {"ttl": 3, "seat": free_seat}

                done_rows = await (
                    await db.execute(
                        """
                        SELECT id, title, result FROM tasks
                        WHERE status = 'done'
                          AND finished_at IS NOT NULL
                          AND finished_at >= datetime('now', '-30 minutes')
                        ORDER BY id DESC
                        LIMIT 10
                        """
                    )
                ).fetchall()
                share_task = next(
                    (
                        dict(r)
                        for r in done_rows
                        if int(r["id"]) not in self._shared_task_ids and (r["result"] or "").strip()
                    ),
                    None,
                )
                if share_task:
                    self._shared_task_ids.add(int(share_task["id"]))
                    raw_body = (share_task["result"] or "").split("\n[Вердикт", 1)[0].strip()
                    first_sentence = re.split(r"(?<=[.!?])\s+", raw_body, maxsplit=1)[0].strip()
                    snippet = first_sentence[:160]
                    if snippet:
                        await self._post_message(
                            db,
                            "#кафе",
                            f"Делюсь итогом «{share_task['title']}»: {snippet}",
                            agent_id=vid,
                            sender_name=visitor["name"],
                            sender_role=visitor["role"],
                        )

    async def _publish_mayor_report(self, report: dict[str, Any], label: str) -> None:
        """Persist compact Mayor evolution or /fix report into 3D Messenger and notify Telegram admin."""
        if report.get("status") not in ("merged", "rejected_build", "rejected_mayor", "auto_rolled_back"):
            return
        verdict = (report.get("mayor_verdict") or report.get("summary") or "").strip().replace("\n", " ")[:110]
        rollback_note = f" Откат: {report.get('prev_commit')}." if report.get("can_rollback") else ""
        msg_text = f"{label} «{report['title']}» [{report['status']}]: {verdict}.{rollback_note}".replace("..", ".")
        async with get_db() as db:
            await self._post_message(
                db,
                "#разработка",
                msg_text,
                agent_id=None,
                sender_name="Главный ИИ-Мэр",
                sender_role="Supervisor",
                origin="mayor",
                evolution_id=report.get("id"),
            )
            await db.commit()
        self.add_log(
            "evolution",
            f"Главный ИИ-Мэр: {report['title']} ({report['status']}).",
            agent="Главный ИИ-Мэр",
            building="Разработка",
        )
        asyncio.create_task(self.integrations.notify_mayor_evolution(report))

    async def trigger_evolution(self, trigger_type: str = "manual") -> dict[str, Any]:
        """Run one Chief AI Mayor safe Git-branch evolution cycle guided by Прометей-11."""
        async with get_db() as db:
            ideas = await self.academy.prometheus_ideas(db)
            prom_row = await (
                await db.execute(
                    "SELECT id, name, role FROM agents WHERE name = 'Прометей-11' LIMIT 1"
                )
            ).fetchone()
            prom_id = int(prom_row["id"]) if prom_row else None
            ideas_short = "; ".join(it[:65] for it in ideas[:2])
            ideas_msg = f"Фокус эволюции: {ideas_short}"
            await self._post_message(
                db,
                "#академия",
                ideas_msg,
                agent_id=prom_id,
                sender_name=prom_row["name"] if prom_row else "Прометей-11",
                sender_role=prom_row["role"] if prom_row else "Стратег эволюции",
            )
            await db.commit()

        self.emit_handoff(
            task_id=None,
            from_agent_id=prom_id,
            to_agent_id=None,
            from_building="Академия",
            to_building="Мэрия",
            label="Идеи → Мэр",
            color="#2563eb",
        )

        async with get_db() as db:
            report = await self.evolution.run_evolution_cycle(
                db, trigger_type=trigger_type, llm_complete_fn=self.llm.complete, ideas=ideas
            )
        await self._publish_mayor_report(report, "Обновление")
        return report

    async def trigger_code_fix(self, instruction: str) -> dict[str, Any]:
        """Apply targeted /fix code edits in an isolated Git worktree reviewed by Страж-06 & Mayor."""
        async with get_db() as db:
            report = await self.evolution.run_code_fix_cycle(
                db, instruction=instruction, llm_complete_fn=self.llm.complete
            )
        await self._publish_mayor_report(report, "Правка (/fix)")
        return report

    async def _run_code_fix_bg(self, instruction: str) -> None:
        try:
            report = await self.trigger_code_fix(instruction)
            if report.get("status") in ("error", "skipped_limit") and self.integrations.telegram_ready:
                msg = report.get("message") or "Не удалось выполнить правку кода."
                await self.integrations.send_telegram(f"⚠️ {msg}")
        except Exception as exc:
            logger.exception("Background code_fix failed: %s", exc)
            if self.integrations.telegram_ready:
                await self.integrations.send_telegram(f"⚠️ Ошибка при правке кода: {exc}")

    async def rollback_evolution(self, evolution_id: int | None = None) -> dict[str, Any]:
        """Roll back an approved Mayor evolution to its saved previous commit."""
        async with get_db() as db:
            res = await self.evolution.rollback_evolution(db, evolution_id=evolution_id)
            if res.get("ok"):
                await self._post_message(
                    db,
                    "#разработка",
                    res["message"],
                    agent_id=None,
                    sender_name="Главный ИИ-Мэр",
                    sender_role="Supervisor",
                    origin="mayor",
                )
                await db.commit()
                self.add_log("evolution", res["message"], agent="Главный ИИ-Мэр", building="Разработка")
            return res

    @staticmethod
    def _is_rule_message(text: str) -> tuple[bool, re.Match[str] | None]:
        trimmed = text.strip()
        low = trimmed.lower()
        rule_match = _RULE_RE.match(trimmed)
        is_corr = bool(rule_match) or any(
            kw in low for kw in ("исправь", "учти,", "всегда ", "не делай", "поправка")
        )
        return is_corr, rule_match

    async def handle_user_chat(
        self,
        channel: str,
        text: str,
        origin: str = "city",
        force_task: bool = False,
        post_user_message: bool = True,
    ) -> dict[str, Any]:
        """Process a user command or rule correction from City UI or Telegram."""
        clean_channel = channel if channel in (*CHANNEL_TO_BUILDING.keys(), "#все") else "#все"
        trimmed = text.strip()

        async with get_db() as db:
            user_msg_id: int | None = None
            if post_user_message:
                user_msg_id = await self._post_message(
                    db,
                    clean_channel,
                    trimmed,
                    agent_id=None,
                    sender_name="Вы",
                    sender_role="Руководитель",
                    origin=origin,
                )

            is_correction, rule_match = self._is_rule_message(trimmed)
            if (not force_task) and is_correction:
                insight_text = (rule_match.group(1) if rule_match else trimmed).strip()[:240]
                dept_name = CHANNEL_TO_BUILDING.get(clean_channel) or self._infer_department_name(insight_text)
                responder = await (
                    await db.execute(
                        """
                        SELECT a.id, a.name, a.role
                        FROM agents a
                        JOIN buildings b ON b.id = a.building_id
                        WHERE a.name = 'Эхо-34' OR b.name = 'Академия'
                        ORDER BY CASE WHEN a.name = 'Эхо-34' THEN 0 ELSE 1 END, a.id ASC
                        LIMIT 1
                        """
                    )
                ).fetchone()
                tags = self.make_tags(f"{insight_text} {dept_name}")
                reply_msg = None
                if responder:
                    cur_l = await db.execute(
                        "INSERT INTO lessons (agent_id, insight, category, tags, source) VALUES (?, ?, ?, ?, 'user_correction')",
                        (responder["id"], insight_text, dept_name, tags),
                    )
                    lesson_id = int(cur_l.lastrowid)
                    queued_names = await self.academy.enqueue_for_rule(db, lesson_id, dept_name)
                    queued_part = (
                        f" Назначен курс в Академии: {', '.join(queued_names)}."
                        if queued_names
                        else " Профильные агенты уже знакомы с этим правилом."
                    )
                    reply_text = (
                        f"Записал правило ({dept_name}): «{insight_text}».{queued_part}"
                    )
                    reply_id = await self._post_message(
                        db,
                        "#академия",
                        reply_text,
                        agent_id=responder["id"],
                        sender_name=responder["name"],
                        sender_role=responder["role"],
                    )
                    reply_msg = {
                        "id": reply_id,
                        "channel": "#академия",
                        "agent_id": responder["id"],
                        "sender_name": responder["name"],
                        "text": reply_text,
                    }
                    await db.commit()
                    self.add_log("lesson", f"Сохранено правило: «{insight_text}»", agent=responder["name"])
                    self._wake_event.set()
                    return {
                        "user_message_id": user_msg_id,
                        "task_id": None,
                        "rule_saved": True,
                        "reply": reply_msg,
                    }

            target_building_name = CHANNEL_TO_BUILDING.get(clean_channel) or self._infer_department_name(trimmed)
            b_row = await (
                await db.execute("SELECT id, name FROM buildings WHERE name = ?", (target_building_name,))
            ).fetchone()
            building_id = int(b_row["id"]) if b_row else None

            cur_t = await db.execute(
                """
                INSERT INTO tasks (title, assigned_agent_id, status, result, building_id, origin, created_at)
                VALUES (?, NULL, 'pending', NULL, ?, ?, datetime('now'))
                """,
                (trimmed, building_id, origin),
            )
            task_id = int(cur_t.lastrowid)

            chain_names = await self.pipeline.preview_chain(db, trimmed, target_building_name, None)
            preview = " → ".join(chain_names)
            reply_channel = (
                clean_channel
                if clean_channel != "#все"
                else self.building_channel(target_building_name)
            )
            reply_text = f"Задача #{task_id} принята. Эстафета: {preview}"
            reply_id = await self._post_message(
                db,
                reply_channel,
                reply_text,
                agent_id=None,
                sender_name="Главный ИИ-Мэр",
                sender_role="Supervisor",
                origin="mayor",
            )
            reply_msg = {
                "id": reply_id,
                "channel": reply_channel,
                "agent_id": None,
                "sender_name": "Главный ИИ-Мэр",
                "building_name": target_building_name,
                "text": reply_text,
            }
            await db.commit()

        self.add_log(
            "new_task",
            f"Команда ({origin} • {clean_channel}): «{trimmed}» -> {target_building_name}.",
            agent="Вы",
            building=target_building_name,
        )
        self._wake_event.set()
        return {
            "user_message_id": user_msg_id,
            "task_id": task_id,
            "department": target_building_name,
            "reply": reply_msg,
        }

    async def _try_naoki_bridge_command(
        self, text: str, post_channel: str = "#разработка"
    ) -> tuple[bool, str | None]:
        """Execute safe owner PC commands through Naoki 2.0 local HTTP bridge."""
        trimmed = (text or "").strip()
        low = trimmed.lower()

        res: dict[str, Any] | None = None
        reply_text = ""

        if re.match(r"^(?:/pc_status|статус\s+пк|проверь(?:те)?\s+пк|состояние\s+пк)$", low):
            res = await self.naoki_bridge.get_pc_status()
            if res.get("ok"):
                reply_text = f"🖥 Через Наоки 2.0:\n{res.get('status_text', '')[:650]}"
            else:
                reply_text = f"⚠️ Наоки 2.0 мост: {res.get('error', 'ошибка статуса ПК')}"

        elif re.match(r"^(?:/pc_screen|скриншот(?:\s+пк)?|сделай\s+скриншот(?:\s+пк)?)$", low):
            res = await self.naoki_bridge.take_screenshot()
            if res.get("ok"):
                reply_text = f"📸 Скриншот ПК сохранён через Наоки 2.0: {res.get('path')}"
            else:
                reply_text = f"⚠️ Наоки 2.0 мост: {res.get('error', 'не удалось сделать скриншот')}"

        else:
            m_save = re.match(
                r"^(?:/save_report|сохрани(?:те)?\s+(?:последний\s+)?отч[её]т(?:\s+в\s+файл)?)(?:\s*[:\-]?\s*(.+))?$",
                trimmed,
                re.I | re.S,
            )
            if not m_save:
                return False, None

            arg = (m_save.group(1) or "").strip()
            filename = ""
            content = ""
            if arg:
                parts = arg.split(None, 1)
                if "." in parts[0] and len(parts[0]) <= 80:
                    filename = parts[0]
                    content = parts[1].strip() if len(parts) > 1 else ""
                else:
                    content = arg

            if not content:
                async with get_db() as db:
                    t_row = await (
                        await db.execute(
                            "SELECT id, title, result FROM tasks WHERE status = 'done' ORDER BY id DESC LIMIT 1"
                        )
                    ).fetchone()
                if not t_row or not (t_row["result"] or "").strip():
                    return True, "⚠️ Нет готового отчёта в city.db и не передан текст для сохранения."
                filename = filename or f"task_{t_row['id']}_report.md"
                content = f"# {t_row['title']}\n\n{t_row['result']}\n"
            else:
                filename = filename or f"ai_city_note_{datetime.now().strftime('%Y%m%d_%H%M%S')}.md"

            res = await self.naoki_bridge.save_report(filename, content)
            if res.get("ok"):
                reply_text = f"📁 Файл сохранён через Наоки 2.0: {res.get('path')}"
            else:
                reply_text = f"⚠️ Наоки 2.0 мост: {res.get('error', 'ошибка сохранения файла')}"

        async with get_db() as db:
            await self._post_message(
                db,
                post_channel,
                reply_text,
                agent_id=None,
                sender_name="Главный ИИ-Мэр",
                sender_role="Supervisor",
                origin="mayor",
            )
            await db.commit()
        return True, reply_text

    async def handle_city_chat(self, channel: str, text: str) -> dict[str, Any]:
        """Entrypoint for /api/chat: #все routes non-rule messages through lightweight Mayor router."""
        clean_channel = channel if channel in (*CHANNEL_TO_BUILDING.keys(), "#все") else "#все"
        trimmed = text.strip()
        is_rule, _ = self._is_rule_message(trimmed)

        if not is_rule:
            handled, _bridge_reply = await self._try_naoki_bridge_command(
                trimmed, post_channel=(clean_channel if clean_channel != "#все" else "#разработка")
            )
            if handled:
                async with get_db() as db:
                    user_msg_id = await self._post_message(
                        db, clean_channel, trimmed, None, "Вы", "Руководитель", origin="city"
                    )
                    await db.commit()
                return {"user_message_id": user_msg_id, "bridge": True}

        if clean_channel == "#все" and not is_rule:
            fix_match = re.match(r"^/fix(?:@\w+)?\s+(.+)$", trimmed, re.I)
            if fix_match:
                instruction = fix_match.group(1).strip()
                async with get_db() as db:
                    user_msg_id = await self._post_message(
                        db, "#все", trimmed, None, "Вы", "Руководитель", origin="city"
                    )
                    await self._post_message(
                        db,
                        "#все",
                        f"Запускаю правку проекта (/fix) в изолированной Git-ветке через {self.llm.worker_model}.",
                        None,
                        "Главный ИИ-Мэр",
                        "Supervisor",
                        origin="mayor",
                    )
                    await db.commit()
                asyncio.create_task(self._run_code_fix_bg(instruction))
                return {"user_message_id": user_msg_id, "queued": True}

            task_match = re.match(r"^/task(?:@\w+)?\s+(.+)$", trimmed, re.I)
            if task_match:
                return await self.handle_user_chat(
                    clean_channel, task_match.group(1).strip(), origin="city", force_task=True
                )

            async with get_db() as db:
                user_msg_id = await self._post_message(
                    db, "#все", trimmed, None, "Вы", "Руководитель", origin="city"
                )
                await db.commit()

            bg_key = f"mayor-chat:{user_msg_id}"
            bg = asyncio.create_task(
                self.handle_mayor_message(trimmed, origin="city"), name=bg_key
            )
            self._jobs[bg_key] = bg
            bg.add_done_callback(lambda _t, k=bg_key: self._jobs.pop(k, None))
            return {"user_message_id": user_msg_id, "queued": True}

        return await self.handle_user_chat(clean_channel, trimmed, origin="city")

    async def handle_force_task(
        self, text: str, department: str | None = None, origin: str = "telegram"
    ) -> str:
        """Explicitly enqueue a city task (e.g. via Telegram /task) without chat routing."""
        channel = (
            BUILDING_METADATA[department]["channel"]
            if department and department in BUILDING_METADATA
            else "#все"
        )
        res = await self.handle_user_chat(channel, text, origin=origin, force_task=True)
        dept = res.get("department") or department or "Академия"
        reply = res.get("reply")
        if reply:
            return f"Передаю в {dept}: {reply['text']}"
        return f"Передаю в {dept}: задача принята в работу."

    async def handle_mayor_message(self, text: str, origin: str = "telegram") -> str:
        """Route plain messages through Chief AI Mayor (CHAT_MODEL = Hydrogen Low) with dialog memory."""
        trimmed = text.strip()
        if not trimmed:
            return "Напишите сообщение, вопрос или команду."

        rule_match = _RULE_RE.match(trimmed)
        if rule_match:
            res = await self.handle_user_chat("#все", trimmed, origin=origin, force_task=False)
            reply = res.get("reply")
            reply_text = f"{reply['sender_name']}: {reply['text']}" if reply else "Правило сохранено в Академии."
            await append_mayor_dialog("user", trimmed, intent="rule")
            await append_mayor_dialog("mayor", reply_text, intent="rule")
            return reply_text

        handled_bridge, bridge_reply = await self._try_naoki_bridge_command(trimmed, post_channel="#разработка")
        if handled_bridge and bridge_reply is not None:
            await append_mayor_dialog("user", trimmed, intent="bridge")
            await append_mayor_dialog("mayor", bridge_reply, intent="bridge")
            return bridge_reply

        async with get_db() as db:
            done = (await (await db.execute("SELECT COUNT(*) AS c FROM tasks WHERE status = 'done'")).fetchone())["c"]
            active = (await (await db.execute("SELECT COUNT(*) AS c FROM tasks WHERE status IN ('in_progress', 'review')")).fetchone())["c"]
            lessons_cnt = (await (await db.execute("SELECT COUNT(*) AS c FROM lessons")).fetchone())["c"]
            evos_cnt = (await (await db.execute("SELECT COUNT(*) AS c FROM evolutions WHERE status = 'merged'")).fetchone())["c"]

        history = await get_recent_mayor_dialog(limit=8)
        history_text = (
            "\n".join(f"{'Пользователь' if h['role'] == 'user' else 'Мэр'}: {h['text']}" for h in history)
            if history
            else "(история пока пуста)"
        )

        router_system = (
            "Ты Главный ИИ-Мэр 3D-города AI City Paris (кварталы: Аналитика, Контент-Завод, Разработка, Академия, Кафе).\n"
            "Определи намерение сообщения пользователя и ответь строго JSON без markdown:\n"
            '{"intent": "chat" | "task" | "code_fix", "department": "Аналитика" | "Контент-Завод" | "Разработка" | "Академия" | "Кафе" | null, "reply": "краткий живой ответ на русском"}\n\n'
            "Правила выбора intent:\n"
            "- \"chat\": приветствие, болтовня, вопрос о тебе, о статусе/работе города или благодарность. Задачу НЕ создавать, ответить дружелюбно и по делу.\n"
            "- \"task\": явная или понятная просьба исследовать тему в сети, собрать новости/дайджест, написать пост/текст, сделать аудит кода или сгенерировать идеи. Выбери подходящий department, а в reply начни с «Передаю в [Квартал]».\n"
            "- \"code_fix\": просьба поправить код/интерфейс/3D-сцену/стили самого проекта AI City (кнопки, цвета, верстка, камера, баги)."
        )
        router_user = (
            f"Текущее состояние города: 35 агентов, решено задач={done}, активно={active}, правил={lessons_cnt}, эволюций={evos_cnt}.\n"
            f"Недавний диалог с Мэром:\n{history_text}\n\n"
            f"Новое сообщение пользователя:\n{trimmed}"
        )

        raw = await self.llm.complete("chat", router_system, router_user, max_tokens=320, temperature=0.3)
        parsed = extract_json_object(raw)

        intent = "chat"
        department: str | None = None
        mayor_reply = ""
        if parsed:
            raw_intent = str(parsed.get("intent", "chat")).strip().lower()
            if raw_intent in ("chat", "task", "code_fix"):
                intent = raw_intent
            raw_dept = parsed.get("department")
            if isinstance(raw_dept, str) and raw_dept.strip() in BUILDING_METADATA:
                department = raw_dept.strip()
            mayor_reply = str(parsed.get("reply") or "").strip()

        if intent == "task":
            dept = department or self._infer_department_name(trimmed)
            dept_channel = self.building_channel(dept)
            await self.handle_user_chat(
                dept_channel,
                trimmed,
                origin=origin,
                force_task=True,
                post_user_message=(origin != "city"),
            )
            final_reply = mayor_reply or f"Передаю в {dept}! Эстафета для «{trimmed[:80]}» запущена."
            if dept.lower() not in final_reply.lower():
                final_reply = f"Передаю в {dept}: {final_reply}"
            await append_mayor_dialog("user", trimmed, intent="task")
            await append_mayor_dialog("mayor", final_reply, intent="task")
            return final_reply

        if intent == "code_fix":
            final_reply = mayor_reply or (
                f"Принял как правку проекта! Запускаю в изолированной Git-ветке через "
                f"{self.llm.worker_model} с проверкой Стража-06 и Мэра."
            )
            if origin == "city":
                async with get_db() as db:
                    await self._post_message(
                        db, "#все", final_reply, None, "Главный ИИ-Мэр", "Supervisor", origin="mayor"
                    )
                    await db.commit()
            await append_mayor_dialog("user", trimmed, intent="code_fix")
            await append_mayor_dialog("mayor", final_reply, intent="code_fix")
            asyncio.create_task(self._run_code_fix_bg(trimmed))
            return final_reply

        if not mayor_reply:
            if raw and not parsed and "{" not in raw:
                mayor_reply = raw.strip()[:600]
            else:
                mayor_reply = (
                    f"Привет! Я Главный ИИ-Мэр AI City Paris (в штате 35 специалистов). Сейчас: решено {done} задач, "
                    f"в работе {active}, в Академии {lessons_cnt} правил. "
                    "Можете пообщаться со мной, дать задачу (/task) или попросить поправить код (/fix)!"
                )
        if origin == "city":
            async with get_db() as db:
                await self._post_message(
                    db, "#все", mayor_reply, None, "Главный ИИ-Мэр", "Supervisor", origin="mayor"
                )
                await db.commit()
        await append_mayor_dialog("user", trimmed, intent="chat")
        await append_mayor_dialog("mayor", mayor_reply, intent="chat")
        return mayor_reply

    async def handle_telegram_smart_message(self, text: str) -> str:
        """Backward-compatible entrypoint for Telegram and /api/integrations/incoming."""
        return await self.handle_mayor_message(text, origin="telegram")

    async def _handle_remote_rule(self, rule_text: str) -> str:
        res = await self.handle_user_chat("#все", f"/rule {rule_text}", origin="telegram", force_task=False)
        reply = res.get("reply")
        if reply:
            return f"{reply['sender_name']}: {reply['text']}"
        return "Правило сохранено в Академии."

    async def _handle_remote_digest(self) -> str:
        res = await self.run_schedule_now(1)
        return f"Утренний дайджест Аналитики запущен (задача #{res.get('task_id')})."

    async def _handle_remote_rollback(self, evo_id: int | None) -> str:
        res = await self.rollback_evolution(evolution_id=evo_id)
        return res.get("message", "Откат выполнен.")

    async def _handle_remote_status(self) -> str:
        async with get_db() as db:
            done = (await (await db.execute("SELECT COUNT(*) AS c FROM tasks WHERE status = 'done'")).fetchone())["c"]
            active = (await (await db.execute("SELECT COUNT(*) AS c FROM tasks WHERE status = 'in_progress'")).fetchone())["c"]
            lessons = (await (await db.execute("SELECT COUNT(*) AS c FROM lessons")).fetchone())["c"]
            evos = (await (await db.execute("SELECT COUNT(*) AS c FROM evolutions WHERE status = 'merged'")).fetchone())["c"]
            agents_cnt = (await (await db.execute("SELECT COUNT(*) AS c FROM agents")).fetchone())["c"]
        m = self.llm.get_status()
        q = m.get("queue", {})
        return (
            f"🏙 AI City Paris ({agents_cnt} агентов)\n"
            f"✅ Решено задач: {done}\n"
            f"⚙️ Активных эстафет: {active}\n"
            f"📘 Правил в Академии: {lessons}\n"
            f"🧬 Эволюций / правок Мэра: {evos}\n"
            f"🔖 Git коммит: {self.evolution.current_commit() or '—'}\n"
            f"🧠 Провайдер: {m['provider']} (очередь {q.get('in_flight', 0)}/{q.get('max_concurrent', 2)}, ждут {q.get('waiting', 0)}, сегодня вызовов {q.get('total_today', 0)})\n"
            f"• Chat/Router: {m['chat_model']}\n"
            f"• Мэр (план+проверка): {m['mayor_model']}\n"
            f"• Агенты (исполнение): {m['worker_model']}"
        )

    async def _handle_remote_evolve(self) -> dict[str, Any]:
        return await self.trigger_evolution(trigger_type="manual")

    async def tick(self) -> None:
        async with self._lock:
            self._tick_count += 1
            async with get_db() as db:
                await self.pipeline.dispatch_pending(db)
                await self._check_due_schedules(db)
                await self.academy.scheduler_tick(db)
                await self._ambient_cafe(db)
                await db.commit()
