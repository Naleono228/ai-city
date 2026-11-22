"""FastAPI server for Parisian AI City with live web search, memory, Mayor evolution,
scheduled missions, XP leveling, and two-way Telegram integration.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
import json
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import get_db, init_db, seed_db
from engine import AICityEngine, BUILDING_METADATA, compute_agent_target

engine = AICityEngine()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite schema/seed data, load saved Telegram chat_id, and manage background loops."""
    await init_db()
    await seed_db()
    await engine.integrations.load_persisted_chat_id()
    engine.start()
    try:
        yield
    finally:
        await engine.stop()


app = FastAPI(
    title="AI City Paris API",
    description="Мультиагентная система с доступом к интернету, памятью, ИИ-Мэром и Telegram",
    version="3.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CreateTaskRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=300)
    assigned_agent_id: int | None = None
    building_id: int | None = None


class ControlRequest(BaseModel):
    speed: float | None = None
    paused: bool | None = None


class ChatRequest(BaseModel):
    channel: str = Field(default="#все", max_length=40)
    text: str = Field(..., min_length=1, max_length=400)


class IncomingExternalRequest(BaseModel):
    origin: str = Field(default="telegram", max_length=20)
    text: str = Field(..., min_length=1, max_length=400)


class CodeFixRequest(BaseModel):
    instruction: str = Field(..., min_length=2, max_length=500)


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/state")
async def get_city_state() -> dict[str, Any]:
    """Return full real-time state for the 3D scene, HUD, Academy memory, Mayor evolutions, and Messenger."""
    async with get_db() as db:
        buildings_rows = await (
            await db.execute("SELECT id, name, x, z, color FROM buildings ORDER BY id ASC")
        ).fetchall()
        buildings = [dict(r) for r in buildings_rows]
        buildings_by_id = {b["id"]: b for b in buildings}

        agents_rows = await (
            await db.execute(
                """
                SELECT a.id, a.name, a.role, a.building_id, a.status, a.tasks_done, a.system_prompt,
                       a.xp, a.level, a.live_status,
                       b.name AS building_name, b.color AS color
                FROM agents a
                JOIN buildings b ON b.id = a.building_id
                ORDER BY a.id ASC
                """
            )
        ).fetchall()

        active_tasks_rows = await (
            await db.execute(
                """
                SELECT id, title, assigned_agent_id, status
                FROM tasks
                WHERE status IN ('in_progress', 'review') AND assigned_agent_id IS NOT NULL
                ORDER BY id DESC
                """
            )
        ).fetchall()
        current_task_by_agent = {
            r["assigned_agent_id"]: {"id": r["id"], "title": r["title"], "status": r["status"]}
            for r in active_tasks_rows
        }

        messages_rows = await (
            await db.execute(
                """
                SELECT m.id, m.channel, m.agent_id, m.sender_name, m.sender_role, m.text,
                       m.created_at, m.sources_json, m.origin, m.evolution_id,
                       b.color AS building_color,
                       COALESCE(e.can_rollback, 0) AS can_rollback
                FROM messages m
                LEFT JOIN agents a ON a.id = m.agent_id
                LEFT JOIN buildings b ON b.id = a.building_id
                LEFT JOIN evolutions e ON e.id = m.evolution_id
                ORDER BY m.id DESC
                LIMIT 70
                """
            )
        ).fetchall()

        messages: list[dict[str, Any]] = []
        latest_msg_by_agent: dict[int, dict[str, Any]] = {}
        for row in reversed(messages_rows):
            m = dict(row)
            try:
                m["sources"] = json.loads(m.pop("sources_json", "[]") or "[]")
            except Exception:
                m["sources"] = []
            m["can_rollback"] = bool(m.get("can_rollback"))
            messages.append(m)
            if m["agent_id"] is not None:
                latest_msg_by_agent[m["agent_id"]] = {
                    "id": m["id"],
                    "channel": m["channel"],
                    "text": m["text"],
                    "created_at": m["created_at"],
                }

        agents: list[dict[str, Any]] = []
        for row in agents_rows:
            agent = dict(row)
            target_info = compute_agent_target(agent, buildings_by_id, engine._cafe_visitors)
            agent.update(target_info)
            agent["current_task"] = current_task_by_agent.get(agent["id"])
            agent["latest_message"] = latest_msg_by_agent.get(agent["id"])
            agents.append(agent)

        for b in buildings:
            meta = BUILDING_METADATA.get(b["name"], {})
            b["door_x"] = meta.get("door_x", b["x"])
            b["door_z"] = meta.get("door_z", b["z"])
            b["boulevard_z"] = meta.get("boulevard_z", b["z"])
            b["bank"] = meta.get("bank", "north")
            b["channel"] = meta.get("channel", "#все")
            b["width"] = meta.get("width", 14.0)
            b["depth"] = meta.get("depth", 10.0)
            dept_agents = [a for a in agents if a["building_id"] == b["id"]]
            b["total_agents"] = len(dept_agents)
            b["active_agents"] = sum(1 for a in dept_agents if a["status"] != "idle")
            b["tasks_done"] = sum(a["tasks_done"] for a in dept_agents)

        tasks_rows = await (
            await db.execute(
                """
                SELECT t.id, t.title, t.assigned_agent_id, t.status, t.result,
                       a.name AS agent_name, b.name AS building_name
                FROM tasks t
                LEFT JOIN agents a ON a.id = t.assigned_agent_id
                LEFT JOIN buildings b ON b.id = a.building_id
                ORDER BY t.id DESC
                LIMIT 30
                """
            )
        ).fetchall()
        tasks = [dict(r) for r in tasks_rows]

        counts_rows = await (
            await db.execute("SELECT status, COUNT(*) AS cnt FROM tasks GROUP BY status")
        ).fetchall()
        counts = {r["status"]: r["cnt"] for r in counts_rows}

        lessons_rows = await (
            await db.execute(
                """
                SELECT l.id, l.agent_id, l.insight, l.created_at, l.category, l.tags, l.source,
                       a.name AS agent_name, a.role AS agent_role,
                       b.name AS building_name, b.color AS building_color
                FROM lessons l
                JOIN agents a ON a.id = l.agent_id
                JOIN buildings b ON b.id = a.building_id
                ORDER BY l.id DESC
                LIMIT 35
                """
            )
        ).fetchall()
        lessons = [dict(r) for r in lessons_rows]
        total_lessons_row = await (await db.execute("SELECT COUNT(*) AS cnt FROM lessons")).fetchone()

        evolutions_rows = await (
            await db.execute("SELECT * FROM evolutions ORDER BY id DESC LIMIT 15")
        ).fetchall()
        evolutions = []
        for row in evolutions_rows:
            ev = dict(row)
            ev["can_rollback"] = bool(ev.get("can_rollback"))
            evolutions.append(ev)

        auto_used_today = await engine.evolution.get_daily_auto_count(db)

        schedules_rows = await (
            await db.execute("SELECT * FROM schedules ORDER BY id ASC")
        ).fetchall()
        schedules = [dict(r) for r in schedules_rows]

    return {
        "mode": engine.mode,
        "tick_interval": engine.tick_seconds,
        "simulation": {
            "speed": engine.speed,
            "paused": engine.paused,
        },
        "stats": {
            "tasks_done": counts.get("done", 0),
            "tasks_in_progress": counts.get("in_progress", 0),
            "tasks_review": counts.get("review", 0),
            "tasks_pending": counts.get("pending", 0),
            "total_agents": len(agents),
            "active_agents": sum(1 for a in agents if a["status"] != "idle"),
            "total_lessons": total_lessons_row["cnt"] if total_lessons_row else len(lessons),
            "total_evolutions": sum(1 for e in evolutions if e["status"] == "merged"),
        },
        "buildings": buildings,
        "agents": agents,
        "tasks": tasks,
        "lessons": lessons,
        "messages": messages,
        "evolutions": evolutions,
        "evolution_quota": {
            "auto_used_today": auto_used_today,
            "auto_max_daily": engine.evolution.max_daily_auto,
            "git_ready": bool(engine.evolution.git_bin),
            "current_commit": engine.evolution.current_commit(),
        },
        "schedules": schedules,
        "models": engine.llm.get_status(),
        "integrations": engine.integrations.get_status(),
        "logs": list(reversed(engine.logs))[:40],
    }


@app.post("/api/task", status_code=201)
async def create_task(payload: CreateTaskRequest) -> dict[str, Any]:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="Название задачи не может быть пустым.")

    async with get_db() as db:
        building_name = "Автовыбор"
        if payload.building_id is not None:
            b_row = await (
                await db.execute("SELECT id, name FROM buildings WHERE id = ?", (payload.building_id,))
            ).fetchone()
            if not b_row:
                raise HTTPException(status_code=404, detail="Указанный отдел не найден.")
            building_name = b_row["name"]

        if payload.assigned_agent_id is not None:
            a_row = await (
                await db.execute(
                    """
                    SELECT a.id, a.name, b.name AS building_name
                    FROM agents a
                    JOIN buildings b ON b.id = a.building_id
                    WHERE a.id = ?
                    """,
                    (payload.assigned_agent_id,),
                )
            ).fetchone()
            if not a_row:
                raise HTTPException(status_code=404, detail="Указанный агент не найден.")
            building_name = a_row["building_name"]

        cur = await db.execute(
            "INSERT INTO tasks (title, assigned_agent_id, status, result) VALUES (?, ?, 'pending', NULL)",
            (title, payload.assigned_agent_id),
        )
        task_id = cur.lastrowid
        await db.commit()

        row = await (
            await db.execute(
                "SELECT id, title, assigned_agent_id, status, result FROM tasks WHERE id = ?",
                (task_id,),
            )
        ).fetchone()

    engine.set_task_preferred_building(task_id, payload.building_id)
    engine.add_log(
        "new_task",
        f"Поступила новая цель: «{title}» ({building_name}).",
        agent="Диспетчер",
        building=building_name if building_name != "Автовыбор" else "Академия",
    )
    return {"task": dict(row)}


@app.post("/api/control")
async def update_simulation_control(payload: ControlRequest) -> dict[str, Any]:
    if payload.speed is not None and payload.speed not in (1, 2, 4, 1.0, 2.0, 4.0):
        raise HTTPException(status_code=422, detail="Допустимые скорости: 1, 2 или 4.")
    engine.set_controls(speed=payload.speed, paused=payload.paused)
    return {"simulation": {"speed": engine.speed, "paused": engine.paused}}


@app.post("/api/chat", status_code=201)
async def send_chat_command(payload: ChatRequest) -> dict[str, Any]:
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="Сообщение не может быть пустым.")
    return await engine.handle_user_chat(payload.channel.strip(), text, origin="city")


@app.post("/api/evolution/run")
async def run_evolution() -> dict[str, Any]:
    """Run one Chief AI Mayor safe Git-branched evolution cycle."""
    report = await engine.trigger_evolution(trigger_type="manual")
    return {"evolution": report}


@app.post("/api/fix")
async def run_code_fix(payload: CodeFixRequest) -> dict[str, Any]:
    """Apply a targeted project code edit via CODE_FIX_MODEL inside an isolated Git worktree."""
    report = await engine.trigger_code_fix(payload.instruction.strip())
    return {"evolution": report}


@app.post("/api/evolution/{evo_id}/rollback")
async def rollback_evolution(evo_id: int) -> dict[str, Any]:
    """Roll back an approved Mayor evolution to its saved previous commit."""
    res = await engine.rollback_evolution(evolution_id=evo_id)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("message", "Не удалось выполнить откат."))
    return res


@app.post("/api/schedules/{schedule_id}/run")
async def run_schedule(schedule_id: int) -> dict[str, Any]:
    """Trigger a scheduled mission (e.g. morning digest) immediately."""
    res = await engine.run_schedule_now(schedule_id)
    if not res.get("ok"):
        raise HTTPException(status_code=404, detail=res.get("message", "Расписание не найдено."))
    return res


@app.post("/api/integrations/incoming", status_code=201)
async def incoming_external_command(payload: IncomingExternalRequest) -> dict[str, Any]:
    """Receive or simulate an external message routed via Chief AI Mayor."""
    origin = "telegram"
    reply = await engine.handle_telegram_smart_message(payload.text.strip())
    return {"ok": True, "origin": origin, "reply": reply}
