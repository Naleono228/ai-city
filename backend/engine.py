"""Asynchronous multi-agent orchestration engine with live web search, relevant memory,
Chief AI Mayor Git self-evolution, smart Telegram intent routing, 3-tier models, and XP leveling.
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
from typing import Any

import aiosqlite
from dotenv import load_dotenv

from code_analyzer import analyze_project_code
from database import append_mayor_dialog, get_db, get_recent_mayor_dialog
from evolution import EvolutionManager
from integrations import IntegrationsManager
from llm_client import TieredLLMClient, extract_json_object
from web_tools import research_topic

logger = logging.getLogger("ai_city.engine")

ENV_PATH = Path(__file__).resolve().parent / ".env"

BUILDING_METADATA: dict[str, dict[str, Any]] = {
    "Академия": {
        "door_x": 0.0,
        "door_z": -22.0,
        "boulevard_z": -14.0,
        "bank": "north",
        "channel": "#академия",
        "width": 15.0,
        "depth": 11.0,
        "stations": [(-4.2, -2.2), (0.0, -3.2), (4.2, -2.2), (-4.2, 1.8), (4.2, 1.8), (0.0, 2.5)],
    },
    "Аналитика": {
        "door_x": -30.0,
        "door_z": -22.5,
        "boulevard_z": -14.0,
        "bank": "north",
        "channel": "#аналитика",
        "width": 14.0,
        "depth": 10.0,
        "stations": [(-4.2, -2.2), (0.0, -2.4), (4.2, -2.2), (-4.2, 1.4), (0.0, 1.8), (4.2, 1.4)],
    },
    "Контент-Завод": {
        "door_x": 30.0,
        "door_z": -22.5,
        "boulevard_z": -14.0,
        "bank": "north",
        "channel": "#контент",
        "width": 14.0,
        "depth": 10.0,
        "stations": [(-4.2, -2.2), (0.0, -2.4), (4.2, -2.2), (-4.2, 1.4), (0.0, 1.8), (4.2, 1.4)],
    },
    "Разработка": {
        "door_x": -24.0,
        "door_z": 22.5,
        "boulevard_z": 14.0,
        "bank": "south",
        "channel": "#разработка",
        "width": 14.0,
        "depth": 10.0,
        "stations": [(-4.2, -2.2), (0.0, -2.4), (4.2, -2.2), (-4.2, 1.4), (0.0, 1.8), (4.2, 1.4)],
    },
    "Кафе": {
        "door_x": 24.0,
        "door_z": 22.5,
        "boulevard_z": 14.0,
        "bank": "south",
        "channel": "#кафе",
        "width": 14.0,
        "depth": 10.0,
        "stations": [(-4.2, -2.2), (0.0, -2.4), (4.2, -2.2), (-4.2, 1.4), (0.0, 1.8), (4.2, 1.4)],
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
            "После мозгового штурма в Кафе формулировать конкретные задачи для профильных кварталов.",
        ),
    ],
    "Академия": [
        (
            "Методика структурирована в виде проверяемых правил с тегами поиска.",
            "Каждое правило в Академии снабжать понятными тегами для точной релевантной выборки.",
        ),
    ],
}

CAFE_CHAT_LINES = [
    "Заглянул в Кафе за свежим эспрессо — делимся находками из сети с командой!",
    "Отличная погода над Сеной! Обсуждаем, какие улучшения предложить Главному ИИ-Мэру.",
]


def compute_agent_target(
    agent: dict[str, Any],
    buildings_by_id: dict[int, dict[str, Any]],
    cafe_visitors: dict[int, int] | None = None,
) -> dict[str, Any]:
    """Compute target building, interior station index, and exact 3D station coordinates."""
    home = buildings_by_id[agent["building_id"]]
    hx, hz = float(home["x"]), float(home["z"])

    academy = next((b for b in buildings_by_id.values() if b["name"] == "Академия"), home)
    cafe = next((b for b in buildings_by_id.values() if b["name"] == "Кафе"), home)

    agent_id = int(agent["id"])
    station_index = (agent_id - 1) % 6
    status = agent["status"]

    if status == "learning":
        if home["name"] != "Академия":
            target_b = academy
        else:
            outer = sorted(
                (b for b in buildings_by_id.values() if b["name"] != "Академия"),
                key=lambda b: b["id"],
            )
            target_b = outer[agent_id % len(outer)] if outer else academy
    elif status == "idle" and cafe_visitors and agent_id in cafe_visitors:
        target_b = cafe
    else:
        target_b = home

    target_name = target_b["name"]
    meta = BUILDING_METADATA.get(target_name, BUILDING_METADATA["Академия"])
    stations = meta["stations"]
    sx, sz = stations[station_index % len(stations)]
    tx = round(float(target_b["x"]) + sx, 2)
    tz = round(float(target_b["z"]) + sz, 2)

    return {
        "x": tx,
        "z": tz,
        "home_x": round(hx, 2),
        "home_z": round(hz, 2),
        "target_building_id": target_b["id"],
        "target_building_name": target_name,
        "station_index": station_index,
    }


def _tokenize_ru_en(text: str) -> set[str]:
    return {w for w in re.findall(r"[а-яёa-z0-9]{3,}", (text or "").lower())}


class AICityEngine:
    """Orchestrates live web missions, relevant memory, Chief AI Mayor evolution, schedules, and external bridges."""

    def __init__(self) -> None:
        load_dotenv(ENV_PATH)
        self.llm = TieredLLMClient()
        try:
            self.tick_seconds: float = max(1.0, float(os.getenv("ENGINE_TICK_SECONDS", "5")))
        except ValueError:
            self.tick_seconds = 5.0

        self.speed: float = 1.0
        self.paused: bool = False
        self.max_concurrent_tasks: int = 4
        self.logs: deque[dict[str, Any]] = deque(maxlen=60)
        self._log_seq: int = 0
        self._tick_count: int = 0
        self._lock = asyncio.Lock()
        self._stop_event = asyncio.Event()
        self._wake_event = asyncio.Event()
        self._task: asyncio.Task[None] | None = None
        self._preferred_building_by_task: dict[int, int] = {}
        self._task_sources: dict[int, list[dict[str, str]]] = {}
        self._digest_task_ids: set[int] = set()
        self._cafe_visitors: dict[int, int] = {}

        self.evolution = EvolutionManager()
        self.integrations = IntegrationsManager()

        if self.llm.active_provider != "none":
            mode_label = (
                f"3-Tier {self.llm.active_provider} "
                f"({self.llm.chat_model} / {self.llm.task_model} / {self.llm.code_fix_model})"
            )
        else:
            mode_label = "Живой поиск + синтез"
        self.add_log("system", f"AI City Paris запущен. Режим: {mode_label}.", agent="Система", building="Академия")

    @property
    def mode(self) -> str:
        provider = self.llm.active_provider
        return provider if provider != "none" else "live-web"

    def set_controls(self, speed: float | None = None, paused: bool | None = None) -> None:
        if speed is not None and speed in (1.0, 2.0, 4.0):
            self.speed = float(speed)
        if paused is not None:
            self.paused = bool(paused)
        self._wake_event.set()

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

    def set_task_preferred_building(self, task_id: int, building_id: int | None) -> None:
        if building_id is not None:
            self._preferred_building_by_task[task_id] = building_id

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
        return cur.lastrowid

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
            f"{agent['system_prompt']}\n\n"
            "=== Релевантные выученные правила из Академии (учитывай обязательно) ===\n"
            f"{lessons_block}"
        )

    def _is_code_audit_task(self, title: str, building_name: str) -> bool:
        low = title.lower()
        return building_name == "Разработка" and any(
            kw in low for kw in ("код", "баг", "синтаксис", "аудит", "провер", "статичес", "рефактор")
        )

    def _needs_web_search(self, title: str, building_name: str) -> bool:
        if self._is_code_audit_task(title, building_name):
            return False
        return True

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

    def _simulate_critic(
        self,
        critic: dict[str, Any],
        building_name: str,
        task_id: int,
        task_title: str,
        recent_insights: set[str],
    ) -> tuple[str, str]:
        candidates = SIMULATED_CRITIC_LESSONS.get(building_name, SIMULATED_CRITIC_LESSONS["Академия"])
        chosen_finding, chosen_insight = candidates[task_id % len(candidates)]
        for finding, insight in candidates:
            if insight not in recent_insights:
                chosen_finding, chosen_insight = finding, insight
                break
        verdict = f"Критик {critic['name']} проверил «{task_title}»: {chosen_finding} Принято."
        return verdict, chosen_insight

    def _infer_department_name(self, title: str) -> str:
        lowered = title.lower()
        scores: dict[str, int] = {}
        for dept, keywords in DEPARTMENT_KEYWORDS.items():
            scores[dept] = sum(1 for kw in keywords if kw in lowered)
        best_dept, best_score = max(scores.items(), key=lambda item: item[1])
        if best_score > 0:
            return best_dept
        return ("Аналитика", "Контент-Завод", "Разработка", "Кафе")[self._tick_count % 4]

    async def _pick_agent_for_task(
        self,
        db: aiosqlite.Connection,
        title: str,
        busy_agent_ids: set[int],
        preferred_building_id: int | None = None,
    ) -> dict[str, Any] | None:
        cur = await db.execute(
            """
            SELECT a.*, b.name AS building_name
            FROM agents a
            JOIN buildings b ON b.id = a.building_id
            ORDER BY a.tasks_done ASC, a.id ASC
            """
        )
        agents = [dict(r) for r in await cur.fetchall()]
        idle_agents = [a for a in agents if a["id"] not in busy_agent_ids and a["status"] == "idle"]
        if not idle_agents:
            return None

        if preferred_building_id is not None:
            dept_matches = [a for a in idle_agents if a["building_id"] == preferred_building_id]
            if dept_matches:
                return dept_matches[0]

        target_dept = self._infer_department_name(title)
        dept_matches = [a for a in idle_agents if a["building_name"] == target_dept]
        if dept_matches:
            return dept_matches[0]
        return idle_agents[0]

    async def _pick_critic(self, db: aiosqlite.Connection, exclude_agent_id: int | None) -> dict[str, Any]:
        cur = await db.execute(
            """
            SELECT a.*, b.name AS building_name
            FROM agents a
            JOIN buildings b ON b.id = a.building_id
            WHERE b.name = 'Академия'
            ORDER BY a.id ASC
            """
        )
        critics = [dict(r) for r in await cur.fetchall()]
        for critic in critics:
            if critic["id"] != exclude_agent_id:
                return critic
        return critics[0]

    async def _stage_review_to_done(self, db: aiosqlite.Connection) -> None:
        cur = await db.execute(
            """
            SELECT t.*, a.id AS exec_id, a.name AS exec_name, a.role AS exec_role,
                   a.xp AS exec_xp, a.level AS exec_level, b.name AS building_name
            FROM tasks t
            JOIN agents a ON a.id = t.assigned_agent_id
            JOIN buildings b ON b.id = a.building_id
            WHERE t.status = 'review'
            ORDER BY t.id ASC
            """
        )
        review_tasks = [dict(r) for r in await cur.fetchall()]
        if not review_tasks:
            return

        recent_cur = await db.execute("SELECT insight FROM lessons ORDER BY id DESC LIMIT 10")
        recent_insights = {r["insight"] for r in await recent_cur.fetchall()}

        # Pick critics first, then run TASK_MODEL critic calls concurrently before writing to SQLite
        prepared_reviews: list[tuple[dict[str, Any], dict[str, Any]]] = []
        for task in review_tasks:
            critic = await self._pick_critic(db, task["exec_id"])
            prepared_reviews.append((task, critic))

        async def _eval_critic(item: tuple[dict[str, Any], dict[str, Any]]) -> tuple[dict[str, Any], dict[str, Any], str | None]:
            task, critic = item
            llm_reply = await self.llm.complete(
                "task",
                critic["system_prompt"],
                (
                    f"Задача: {task['title']}\nИсполнитель ({task['building_name']}): {task['exec_name']}\n"
                    f"Результат:\n{(task['result'] or '')[:1400]}\n\n"
                    "Дай краткий вердикт и 1 правило:\nВЕРДИКТ: ...\nУРОК: ..."
                ),
                max_tokens=280,
            )
            return task, critic, llm_reply

        evaluated = await asyncio.gather(*(_eval_critic(it) for it in prepared_reviews))

        for task, critic, llm_reply in evaluated:
            verdict_text = ""
            lesson_insight = ""
            if llm_reply:
                vm = re.search(r"ВЕРДИКТ:\s*(.+?)(?:\n|УРОК:|$)", llm_reply, re.DOTALL)
                lm = re.search(r"УРОК:\s*(.+)", llm_reply, re.DOTALL)
                lesson_insight = (lm.group(1).strip().splitlines()[0] if lm else llm_reply.strip().splitlines()[-1])[:240]
                verdict_text = (vm.group(1).strip() if vm else llm_reply.strip())[:280]
            else:
                verdict_text, lesson_insight = self._simulate_critic(
                    critic, task["building_name"], task["id"], task["title"], recent_insights
                )

            recent_insights.add(lesson_insight)
            final_result = f"{task['result'] or ''}\n[Вердикт критика {critic['name']}]: {verdict_text}".strip()
            tags = " ".join(_tokenize_ru_en(f"{task['title']} {task['building_name']}"))

            await db.execute(
                "INSERT INTO lessons (agent_id, insight, category, tags, source) VALUES (?, ?, ?, ?, 'critic')",
                (critic["id"], lesson_insight, task["building_name"], tags),
            )
            await db.execute(
                "UPDATE tasks SET status = 'done', result = ? WHERE id = ?",
                (final_result, task["id"]),
            )

            new_xp = int(task["exec_xp"]) + 35
            new_level = 1 + new_xp // 100
            leveled_up = new_level > int(task["exec_level"])

            await db.execute(
                "UPDATE agents SET status = 'idle', live_status = '', tasks_done = tasks_done + 1, xp = ?, level = ? WHERE id = ?",
                (new_xp, new_level, task["exec_id"]),
            )
            await db.execute(
                "UPDATE agents SET xp = xp + 20, level = 1 + ((xp + 20) / 100) WHERE id = ?",
                (critic["id"],),
            )

            self._preferred_building_by_task.pop(task["id"], None)
            sources = self._task_sources.pop(task["id"], [])
            is_digest = task["id"] in self._digest_task_ids
            self._digest_task_ids.discard(task["id"])

            await self._post_message(
                db,
                "#академия",
                f"@{task['exec_name']}, проверил «{task['title']}» (+35 XP)! Правило: {lesson_insight}",
                agent_id=critic["id"],
                sender_name=critic["name"],
                sender_role=critic["role"],
            )

            if leveled_up:
                dept_ch = BUILDING_METADATA.get(task["building_name"], {}).get("channel", "#академия")
                await self._post_message(
                    db,
                    dept_ch,
                    f"Повышение! Достиг уровня Lv.{new_level} ({new_xp} XP) за выполнение реальных миссий.",
                    agent_id=task["exec_id"],
                    sender_name=task["exec_name"],
                    sender_role=task["exec_role"],
                )

            self.add_log(
                "done",
                f"{task['exec_name']} завершил «{task['title']}» (+35 XP, Lv.{new_level}).",
                agent=task["exec_name"],
                building=task["building_name"],
            )

            # Notify Telegram / Discord if configured
            if is_digest:
                asyncio.create_task(
                    self.integrations.notify_digest(task["title"], task["result"] or final_result, sources)
                )
            else:
                asyncio.create_task(
                    self.integrations.notify_mission_done(
                        task["exec_name"],
                        task["building_name"],
                        task["title"],
                        task["result"] or final_result,
                        sources,
                    )
                )

    async def _stage_progress_to_review(self, db: aiosqlite.Connection) -> None:
        cur = await db.execute(
            """
            SELECT t.*, a.id AS exec_id, a.name AS exec_name, a.role AS exec_role,
                   a.system_prompt AS exec_prompt, b.name AS building_name
            FROM tasks t
            JOIN agents a ON a.id = t.assigned_agent_id
            JOIN buildings b ON b.id = a.building_id
            WHERE t.status = 'in_progress'
            ORDER BY t.id ASC
            """
        )
        active_tasks = [dict(r) for r in await cur.fetchall()]
        if not active_tasks:
            return

        prepared: list[dict[str, Any]] = []
        for task in active_tasks:
            lessons = await self._load_relevant_lessons(db, task["title"], task["building_name"], limit=5)
            prepared.append({"task": task, "lessons": lessons})

        # Run real web research & code analysis concurrently outside write lock
        async def _execute_one(item: dict[str, Any]) -> dict[str, Any]:
            task = item["task"]
            lessons = item["lessons"]
            agent_dict = {
                "id": task["exec_id"],
                "name": task["exec_name"],
                "role": task["exec_role"],
                "system_prompt": task["exec_prompt"],
            }
            full_prompt = self._build_executor_prompt(agent_dict, lessons)

            sources: list[dict[str, str]] = []
            if self._is_code_audit_task(task["title"], task["building_name"]):
                audit = await asyncio.to_thread(analyze_project_code)
                llm_res = await self.llm.complete(
                    "task",
                    full_prompt,
                    f"Задача: {task['title']}\nРезультаты статического анализа кода:\n{json.dumps(audit, ensure_ascii=False)[:1800]}\nСформулируй краткий отчет (2-3 предложения).",
                    max_tokens=340,
                )
                result_text = llm_res or self._synthesize_code_report(audit, task["title"])
            else:
                research = await research_topic(task["title"], max_sources=3)
                sources = [
                    {"title": s["title"], "url": s["url"]}
                    for s in research.get("sources", [])
                    if s.get("url")
                ]
                llm_res = await self.llm.complete(
                    "task",
                    full_prompt,
                    (
                        f"Задача: «{task['title']}».\n"
                        f"Реальные найденные материалы из сети:\n{research.get('context_text', '')[:2600]}\n\n"
                        "Сформулируй полезную выжимку в 2-3 предложениях на русском языке с опорой на источники и правила Академии."
                    ),
                    max_tokens=360,
                )
                result_text = llm_res or self._synthesize_web_report(
                    agent_dict, task["building_name"], task["title"], research, lessons
                )

            return {"task": task, "result_text": result_text, "sources": sources}

        executed = await asyncio.gather(*(_execute_one(it) for it in prepared))

        for res in executed:
            task = res["task"]
            result_text = res["result_text"]
            sources = res["sources"]
            self._task_sources[task["id"]] = sources

            await db.execute(
                "UPDATE tasks SET status = 'review', result = ? WHERE id = ?",
                (result_text, task["id"]),
            )
            await db.execute(
                "UPDATE agents SET status = 'learning', live_status = '' WHERE id = ?",
                (task["exec_id"],),
            )
            self._cafe_visitors.pop(task["exec_id"], None)

            dept_channel = BUILDING_METADATA.get(task["building_name"], {}).get("channel", "#академия")
            await self._post_message(
                db,
                dept_channel,
                result_text,
                agent_id=task["exec_id"],
                sender_name=task["exec_name"],
                sender_role=task["exec_role"],
                sources=sources,
            )

            self.add_log(
                "review",
                f"{task['exec_name']} завершил исследование «{task['title']}» и несет отчет в Академию.",
                agent=task["exec_name"],
                building="Академия",
            )

    async def _stage_pending_to_progress(self, db: aiosqlite.Connection) -> None:
        cur = await db.execute(
            "SELECT assigned_agent_id FROM tasks WHERE status IN ('in_progress', 'review')"
        )
        active_rows = await cur.fetchall()
        active_count = len(active_rows)
        busy_agent_ids = {r["assigned_agent_id"] for r in active_rows if r["assigned_agent_id"] is not None}

        slots = max(0, self.max_concurrent_tasks - active_count)
        if slots == 0:
            return

        cur = await db.execute(
            "SELECT * FROM tasks WHERE status = 'pending' ORDER BY id ASC LIMIT ?",
            (slots * 2,),
        )
        pending_tasks = [dict(r) for r in await cur.fetchall()]
        if not pending_tasks:
            return

        claimed = 0
        for task in pending_tasks:
            if claimed >= slots:
                break

            assigned_agent: dict[str, Any] | None = None
            if task["assigned_agent_id"] is not None:
                if task["assigned_agent_id"] in busy_agent_ids:
                    continue
                cur_a = await db.execute(
                    """
                    SELECT a.*, b.name AS building_name
                    FROM agents a
                    JOIN buildings b ON b.id = a.building_id
                    WHERE a.id = ?
                    """,
                    (task["assigned_agent_id"],),
                )
                row_a = await cur_a.fetchone()
                if row_a:
                    assigned_agent = dict(row_a)
            else:
                preferred_building_id = self._preferred_building_by_task.get(task["id"])
                assigned_agent = await self._pick_agent_for_task(
                    db,
                    task["title"],
                    busy_agent_ids,
                    preferred_building_id=preferred_building_id,
                )

            if not assigned_agent:
                continue

            busy_agent_ids.add(assigned_agent["id"])
            claimed += 1
            self._cafe_visitors.pop(assigned_agent["id"], None)

            lessons = await self._load_relevant_lessons(
                db, task["title"], assigned_agent["building_name"], limit=5
            )
            _ = self._build_executor_prompt(assigned_agent, lessons)

            is_code = self._is_code_audit_task(task["title"], assigned_agent["building_name"])
            live_status = "🔍 Анализирует код..." if is_code else "🌐 Ищет в сети..."

            await db.execute(
                "UPDATE tasks SET status = 'in_progress', assigned_agent_id = ? WHERE id = ?",
                (assigned_agent["id"], task["id"]),
            )
            await db.execute(
                "UPDATE agents SET status = 'working', live_status = ? WHERE id = ?",
                (live_status, assigned_agent["id"]),
            )

            channel = BUILDING_METADATA.get(assigned_agent["building_name"], {}).get(
                "channel", "#академия"
            )
            await self._post_message(
                db,
                channel,
                f"{live_status} Взял задачу «{task['title']}» (релевантных правил: {len(lessons)}).",
                agent_id=assigned_agent["id"],
                sender_name=assigned_agent["name"],
                sender_role=assigned_agent["role"],
            )

            self.add_log(
                "task_start",
                f"{assigned_agent['name']}: {live_status} («{task['title']}»).",
                agent=assigned_agent["name"],
                building=assigned_agent["building_name"],
            )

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
        cur_t = await db.execute(
            "INSERT INTO tasks (title, assigned_agent_id, status, result) VALUES (?, NULL, 'pending', NULL)",
            (sch["task_template"],),
        )
        task_id = cur_t.lastrowid
        if b_row:
            self.set_task_preferred_building(task_id, b_row["id"])
        if sch["building_name"] == "Аналитика":
            self._digest_task_ids.add(task_id)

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

    async def _ambient_cafe_sync(self, db: aiosqlite.Connection) -> None:
        expired = [aid for aid, ttl in self._cafe_visitors.items() if ttl <= 1]
        for aid in expired:
            self._cafe_visitors.pop(aid, None)
        for aid in list(self._cafe_visitors.keys()):
            self._cafe_visitors[aid] -= 1

        if len(self._cafe_visitors) < 2 and self._tick_count % 3 == 1:
            cur = await db.execute(
                """
                SELECT a.id, a.name, a.role, b.name AS building_name
                FROM agents a
                JOIN buildings b ON b.id = a.building_id
                WHERE a.status = 'idle' AND b.name != 'Кафе'
                ORDER BY RANDOM()
                LIMIT 1
                """
            )
            visitor = await cur.fetchone()
            if visitor and visitor["id"] not in self._cafe_visitors:
                self._cafe_visitors[visitor["id"]] = 3
                line = CAFE_CHAT_LINES[self._tick_count % len(CAFE_CHAT_LINES)]
                await self._post_message(
                    db,
                    "#кафе",
                    line,
                    agent_id=visitor["id"],
                    sender_name=visitor["name"],
                    sender_role=visitor["role"],
                )

    async def _publish_mayor_report(self, report: dict[str, Any], label: str) -> None:
        """Persist Mayor evolution or /fix report into 3D Messenger and notify Telegram admin."""
        if report.get("status") not in ("merged", "rejected_build", "rejected_mayor", "auto_rolled_back"):
            return
        rollback_note = (
            f"Можно откатить к коммиту {report.get('prev_commit')}."
            if report.get("can_rollback")
            else "Ветка отклонена / откат уже применён."
        )
        msg_text = (
            f"{label} «{report['title']}» ({report['status']}): "
            f"{report.get('summary', '')} {report.get('mayor_verdict', '')} {rollback_note}"
        ).strip()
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
        """Run one Chief AI Mayor safe Git-branch evolution cycle."""
        async with get_db() as db:
            report = await self.evolution.run_evolution_cycle(
                db, trigger_type=trigger_type, llm_complete_fn=self.llm.complete
            )
        await self._publish_mayor_report(report, "Обновление")
        return report

    async def trigger_code_fix(self, instruction: str) -> dict[str, Any]:
        """Apply targeted /fix code edits in an isolated Git worktree reviewed by Chief AI Mayor."""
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

    async def handle_user_chat(
        self,
        channel: str,
        text: str,
        origin: str = "city",
        force_task: bool = False,
    ) -> dict[str, Any]:
        """Process a user message/correction/command from City UI or Telegram."""
        clean_channel = channel if channel in (*CHANNEL_TO_BUILDING.keys(), "#все") else "#все"
        trimmed = text.strip()
        low = trimmed.lower()

        async with get_db() as db:
            user_msg_id = await self._post_message(
                db,
                clean_channel,
                trimmed,
                agent_id=None,
                sender_name="Вы",
                sender_role="Руководитель",
                origin=origin,
            )

            rule_match = re.match(r"^(?:/rule|/правило|запомни(?:\s+правило)?|правило)\s*[:\-]?\s*(.+)$", trimmed, re.I)
            is_correction = (not force_task) and (
                bool(rule_match)
                or any(kw in low for kw in ("исправь", "учти,", "всегда ", "не делай", "поправка"))
            )
            if is_correction:
                insight_text = (rule_match.group(1) if rule_match else trimmed).strip()[:240]
                dept_name = CHANNEL_TO_BUILDING.get(clean_channel) or self._infer_department_name(insight_text)
                academy_agent = await (
                    await db.execute(
                        """
                        SELECT a.id, a.name, a.role
                        FROM agents a
                        JOIN buildings b ON b.id = a.building_id
                        WHERE b.name = 'Академия'
                        ORDER BY a.id ASC LIMIT 1
                        """
                    )
                ).fetchone()
                tags = " ".join(_tokenize_ru_en(f"{insight_text} {dept_name}"))
                if academy_agent:
                    await db.execute(
                        "INSERT INTO lessons (agent_id, insight, category, tags, source) VALUES (?, ?, ?, ?, 'user_correction')",
                        (academy_agent["id"], insight_text, dept_name, tags),
                    )
                    reply_text = f"Записал ваше правило в память Академии ({dept_name}): «{insight_text}». Буду учитывать в следующих задачах!"
                    reply_id = await self._post_message(
                        db,
                        "#академия",
                        reply_text,
                        agent_id=academy_agent["id"],
                        sender_name=academy_agent["name"],
                        sender_role=academy_agent["role"],
                    )
                    await db.commit()
                    self.add_log("lesson", f"Сохранена поправка пользователя: «{insight_text}»", agent=academy_agent["name"])
                    return {
                        "user_message_id": user_msg_id,
                        "task_id": None,
                        "rule_saved": True,
                        "reply": {
                            "id": reply_id,
                            "channel": "#академия",
                            "agent_id": academy_agent["id"],
                            "sender_name": academy_agent["name"],
                            "text": reply_text,
                        },
                    }

            target_building_name = CHANNEL_TO_BUILDING.get(clean_channel) or self._infer_department_name(trimmed)
            b_row = await (
                await db.execute("SELECT id, name FROM buildings WHERE name = ?", (target_building_name,))
            ).fetchone()
            building_id = b_row["id"] if b_row else None

            cur_t = await db.execute(
                "INSERT INTO tasks (title, assigned_agent_id, status, result) VALUES (?, NULL, 'pending', NULL)",
                (trimmed,),
            )
            task_id = cur_t.lastrowid
            if building_id is not None:
                self.set_task_preferred_building(task_id, building_id)

            responder = await (
                await db.execute(
                    """
                    SELECT a.id, a.name, a.role, b.name AS building_name
                    FROM agents a
                    JOIN buildings b ON b.id = a.building_id
                    WHERE b.name = ?
                    ORDER BY CASE WHEN a.status = 'idle' THEN 0 ELSE 1 END, a.tasks_done ASC, a.id ASC
                    LIMIT 1
                    """,
                    (target_building_name,),
                )
            ).fetchone()

            reply_channel = (
                clean_channel
                if clean_channel != "#все"
                else BUILDING_METADATA.get(target_building_name, {}).get("channel", "#академия")
            )
            reply_msg = None
            if responder:
                reply_text = f"Принял задачу «{trimmed}»! Передаю в {responder['building_name']} и выхожу в работу."
                reply_id = await self._post_message(
                    db,
                    reply_channel,
                    reply_text,
                    agent_id=responder["id"],
                    sender_name=responder["name"],
                    sender_role=responder["role"],
                )
                reply_msg = {
                    "id": reply_id,
                    "channel": reply_channel,
                    "agent_id": responder["id"],
                    "sender_name": responder["name"],
                    "building_name": responder["building_name"],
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
            return f"Передаю в {dept}: {reply['sender_name']} — {reply['text']}"
        return f"Передаю в {dept}: задача принята в работу."

    async def handle_telegram_smart_message(self, text: str) -> str:
        """Route plain Telegram messages through Chief AI Mayor (CHAT_MODEL) with dialog memory."""
        trimmed = text.strip()
        if not trimmed:
            return "Напишите сообщение, вопрос или команду."

        # Respect explicit Academy rules / corrections right away
        rule_match = re.match(
            r"^(?:/rule|/правило|запомни(?:\s+правило)?|правило)\s*[:\-]?\s*(.+)$",
            trimmed,
            re.I,
        )
        if rule_match:
            res = await self.handle_user_chat("#все", trimmed, origin="telegram", force_task=False)
            reply = res.get("reply")
            reply_text = f"{reply['sender_name']}: {reply['text']}" if reply else "Правило сохранено в Академии."
            await append_mayor_dialog("user", trimmed, intent="rule")
            await append_mayor_dialog("mayor", reply_text, intent="rule")
            return reply_text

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
            f"Текущее состояние города: решено задач={done}, активно={active}, правил={lessons_cnt}, эволюций={evos_cnt}.\n"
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
            dept_channel = BUILDING_METADATA[dept]["channel"]
            res = await self.handle_user_chat(dept_channel, trimmed, origin="telegram", force_task=True)
            final_reply = mayor_reply or f"Передаю в {dept}! Агенты уже берут задачу «{trimmed[:80]}» в работу."
            if dept.lower() not in final_reply.lower():
                final_reply = f"Передаю в {dept}: {final_reply}"
            await append_mayor_dialog("user", trimmed, intent="task")
            await append_mayor_dialog("mayor", final_reply, intent="task")
            return final_reply

        if intent == "code_fix":
            final_reply = mayor_reply or (
                f"Принял как правку проекта! Запускаю в изолированной Git-ветке через "
                f"{self.llm.code_fix_model}. После проверки сборки и diff пришлю отчёт с кнопкой отката."
            )
            await append_mayor_dialog("user", trimmed, intent="code_fix")
            await append_mayor_dialog("mayor", final_reply, intent="code_fix")
            asyncio.create_task(self._run_code_fix_bg(trimmed))
            return final_reply

        # Conversational chat intent: NO task created, NO web search triggered
        if not mayor_reply:
            if raw and not parsed and "{" not in raw:
                mayor_reply = raw.strip()[:600]
            else:
                mayor_reply = (
                    f"Привет! Я Главный ИИ-Мэр AI City Paris. Сейчас в городе: решено {done} задач, "
                    f"в работе {active}, в Академии {lessons_cnt} правил. "
                    "Можете пообщаться со мной, дать задачу (/task) или попросить поправить код (/fix)!"
                )
        await append_mayor_dialog("user", trimmed, intent="chat")
        await append_mayor_dialog("mayor", mayor_reply, intent="chat")
        return mayor_reply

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
            active = (await (await db.execute("SELECT COUNT(*) AS c FROM tasks WHERE status IN ('in_progress', 'review')")).fetchone())["c"]
            lessons = (await (await db.execute("SELECT COUNT(*) AS c FROM lessons")).fetchone())["c"]
            evos = (await (await db.execute("SELECT COUNT(*) AS c FROM evolutions WHERE status = 'merged'")).fetchone())["c"]
        m = self.llm.get_status()
        return (
            f"🏙 AI City Paris\n"
            f"✅ Решено задач: {done}\n"
            f"⚙️ В работе: {active}\n"
            f"📘 Правил в Академии: {lessons}\n"
            f"🧬 Эволюций / правок Мэра: {evos}\n"
            f"🔖 Git коммит: {self.evolution.current_commit() or '—'}\n"
            f"🧠 Провайдер: {m['provider']}\n"
            f"• Chat/Router: {m['chat_model']}\n"
            f"• Quarter Task: {m['task_model']}\n"
            f"• Code Fix: {m['code_fix_model']}"
        )

    async def _handle_remote_evolve(self) -> dict[str, Any]:
        return await self.trigger_evolution(trigger_type="manual")

    async def tick(self) -> None:
        async with self._lock:
            self._tick_count += 1
            async with get_db() as db:
                await self._stage_review_to_done(db)
                await db.commit()
                await self._stage_progress_to_review(db)
                await db.commit()
                await self._stage_pending_to_progress(db)
                await self._check_due_schedules(db)
                await self._ambient_cafe_sync(db)
                await db.commit()
