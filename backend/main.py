"""FastAPI server for Parisian AI City with 35 agents, relay pipelines,
5-stage Academy training, LLM priority queue, dossier API, and Telegram bridge.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
import json
import time
from typing import Any

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import get_db, init_db, seed_db
from engine import AICityEngine, BUILDING_METADATA, compute_agent_target
from integrations import detect_network_urls
from roster import skills_for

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
    description="Мультиагентная система (35 агентов) с 5-этапной Академией, командными эстафетами и ИИ-Мэром",
    version="4.0.0",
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


class AcademyRunRequest(BaseModel):
    agent_id: int | None = None


class BridgeActionRequest(BaseModel):
    action: str = Field(..., pattern="^(pc_status|screenshot|save_file)$")
    filename: str | None = Field(default=None, max_length=120)
    content: str | None = Field(default=None, max_length=200000)


class MobilePCCommandRequest(BaseModel):
    action: str = Field(..., pattern="^(sleep|lock|launch_app|gaming_mode)$")
    target: str = Field(default="", max_length=120)


class MobileJarvisRequest(BaseModel):
    text: str | None = Field(default=None, max_length=2000)
    audio_base64: str | None = Field(default=None, max_length=12_000_000)
    mime_type: str | None = Field(default=None, max_length=80)
    want_audio: bool = True


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/view")
async def get_view_urls() -> dict[str, Any]:
    urls = detect_network_urls(5173)
    urls.setdefault("local", "http://localhost:5173")
    return urls


@app.get("/api/bridge/status")
async def get_bridge_status() -> dict[str, Any]:
    return await engine.naoki_bridge.health()


@app.post("/api/bridge/action")
async def run_bridge_action(payload: BridgeActionRequest) -> dict[str, Any]:
    if payload.action == "pc_status":
        res = await engine.naoki_bridge.get_pc_status()
    elif payload.action == "screenshot":
        res = await engine.naoki_bridge.take_screenshot()
    else:
        if not (payload.content or "").strip():
            raise HTTPException(status_code=422, detail="Содержимое файла не может быть пустым.")
        fname = (payload.filename or "").strip() or f"ai_city_report_{int(time.time())}.md"
        res = await engine.naoki_bridge.save_report(fname, payload.content or "")

    if not res.get("ok"):
        raise HTTPException(status_code=502, detail=res.get("error", "Ошибка моста Наоки 2.0"))
    return res


@app.get("/api/mobile/pc/status")
async def mobile_pc_status() -> dict[str, Any]:
    res = await engine.naoki_bridge.get_pc_status()
    if not res.get("ok"):
        return {"online": False, "error": res.get("error", "Мост Наоки 2.0 недоступен")}
    return {"online": True, **res}


@app.get("/api/mobile/pc/screenshot")
async def mobile_pc_screenshot() -> Response:
    ok, data = await engine.naoki_bridge.get_screenshot_bytes()
    if not ok or not isinstance(data, bytes):
        raise HTTPException(status_code=502, detail=str(data))
    return Response(
        content=data,
        media_type="image/png",
        headers={"Cache-Control": "no-store"},
    )


@app.post("/api/mobile/pc/command")
async def mobile_pc_command(payload: MobilePCCommandRequest) -> dict[str, Any]:
    res = await engine.naoki_bridge.run_pc_command(payload.action, payload.target)
    if not res.get("ok"):
        raise HTTPException(
            status_code=502,
            detail=res.get("message") or res.get("error") or "Ошибка команды моста Наоки 2.0",
        )
    return res


@app.post("/api/mobile/jarvis")
async def mobile_jarvis(payload: MobileJarvisRequest) -> dict[str, Any]:
    req_body = payload.model_dump(exclude_none=True)
    if not (payload.text or "").strip() and not (payload.audio_base64 or "").strip():
        raise HTTPException(status_code=422, detail="Нужен текст или голосовое сообщение.")

    res = await engine.naoki_bridge.jarvis_interact(req_body)
    if res.get("ok") or res.get("action") == "stt_empty":
        return res

    if (payload.text or "").strip():
        reply = await engine.handle_mayor_message(payload.text.strip(), origin="mobile")
        return {
            "ok": True,
            "transcript": payload.text.strip(),
            "reply": reply,
            "action": "city_fallback",
            "screenshot_available": False,
            "audio_base64": None,
            "audio_mime": None,
        }

    raise HTTPException(
        status_code=502,
        detail=res.get("error", "Мост Наоки 2.0 недоступен для распознавания голоса"),
    )


@app.get("/api/state")
async def get_city_state() -> dict[str, Any]:
    """Return full real-time state for the 3D scene, HUD, Academy, relay pipelines, and Messenger."""
    async with get_db() as db:
        buildings_rows = await (
            await db.execute("SELECT id, name, x, z, color FROM buildings ORDER BY id ASC")
        ).fetchall()
        buildings = [dict(r) for r in buildings_rows]
        buildings_by_id = {int(b["id"]): b for b in buildings}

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

        raw_agents = [dict(r) for r in agents_rows]
        agents_by_id = {int(a["id"]): a for a in raw_agents}

        # Home station rank within each building (sorted by agent id, 0..6)
        home_rank: dict[int, int] = {}
        rank_counters: dict[int, int] = {}
        for a in raw_agents:
            bid = int(a["building_id"])
            idx = rank_counters.get(bid, 0)
            home_rank[int(a["id"])] = idx
            rank_counters[bid] = idx + 1

        active_academy_rows = await (
            await db.execute(
                "SELECT agent_id, stage, slot FROM academy_sessions WHERE status = 'active'"
            )
        ).fetchall()
        academy_by_agent = {
            int(r["agent_id"]): (int(r["stage"] or 1), int(r["slot"] or 0))
            for r in active_academy_rows
        }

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
            int(r["assigned_agent_id"]): {"id": r["id"], "title": r["title"], "status": r["status"]}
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
                LIMIT 90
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
                latest_msg_by_agent[int(m["agent_id"])] = {
                    "id": m["id"],
                    "channel": m["channel"],
                    "text": m["text"],
                    "created_at": m["created_at"],
                }

        agents: list[dict[str, Any]] = []
        for agent in raw_agents:
            aid = int(agent["id"])
            target_info = compute_agent_target(
                agent,
                buildings_by_id,
                home_rank=home_rank,
                cafe_visitors=engine._cafe_visitors,
                academy_by_agent=academy_by_agent,
            )
            agent.update(target_info)
            act = engine.get_activity(aid)
            agent["live_kind"] = act["kind"]
            agent["live_status"] = act["label"] or agent.get("live_status") or ""
            agent["progress"] = act["progress"]
            agent["skills"] = skills_for(agent["name"])
            agent["current_task"] = current_task_by_agent.get(aid)
            agent["latest_message"] = latest_msg_by_agent.get(aid)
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
                SELECT t.id, t.title, t.assigned_agent_id, t.status, t.result, t.verdict,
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

        pipelines = await engine.pipeline.active_pipelines_state(db)
        academy_state = await engine.academy.state(db, agents_by_id)

    now_ms = int(time.time() * 1000)
    recent_handoffs = [h for h in engine.handoffs if h["ts"] >= now_ms - 20000]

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
        "pipelines": pipelines,
        "handoffs": recent_handoffs,
        "academy": academy_state,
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


@app.get("/api/agents/{agent_id}")
async def get_agent_dossier(agent_id: int) -> dict[str, Any]:
    """Return full agent dossier: profile, XP bar, recent tasks, learned rules, and Academy history."""
    async with get_db() as db:
        row = await (
            await db.execute(
                """
                SELECT a.id, a.name, a.role, a.building_id, a.status, a.tasks_done,
                       a.xp, a.level, a.live_status,
                       b.name AS building_name, b.color AS color
                FROM agents a
                JOIN buildings b ON b.id = a.building_id
                WHERE a.id = ?
                """,
                (agent_id,),
            )
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Агент не найден.")

        ag = dict(row)
        cur_task_row = await (
            await db.execute(
                """
                SELECT id, title, status FROM tasks
                WHERE assigned_agent_id = ? AND status IN ('in_progress', 'review')
                ORDER BY id DESC LIMIT 1
                """,
                (agent_id,),
            )
        ).fetchone()

        act = engine.get_activity(agent_id)
        agent_payload = {
            "id": int(ag["id"]),
            "name": ag["name"],
            "role": ag["role"],
            "building_name": ag["building_name"],
            "color": ag["color"],
            "xp": int(ag["xp"] or 0),
            "level": int(ag["level"] or 1),
            "tasks_done": int(ag["tasks_done"] or 0),
            "status": ag["status"],
            "live_kind": act["kind"],
            "live_status": act["label"] or ag.get("live_status") or "",
            "progress": act["progress"],
            "current_task": dict(cur_task_row) if cur_task_row else None,
            "skills": skills_for(ag["name"]),
        }

        t_rows = await (
            await db.execute(
                """
                SELECT id, title, status, verdict, finished_at, result
                FROM tasks
                WHERE assigned_agent_id = ?
                ORDER BY id DESC
                LIMIT 6
                """,
                (agent_id,),
            )
        ).fetchall()
        recent_tasks = [
            {
                "id": int(r["id"]),
                "title": r["title"],
                "status": r["status"],
                "verdict": r["verdict"] or ("ok" if r["status"] == "done" else ""),
                "finished_at": r["finished_at"],
                "result_excerpt": (r["result"] or "").strip()[:220],
            }
            for r in t_rows
        ]

        learned_rows = await (
            await db.execute(
                """
                SELECT l.id AS lesson_id, l.insight, l.category, ar.learned_at, 'academy' AS via
                FROM agent_rules ar
                JOIN lessons l ON l.id = ar.lesson_id
                WHERE ar.agent_id = ?
                UNION ALL
                SELECT l.id AS lesson_id, l.insight, l.category, l.created_at AS learned_at, 'authored' AS via
                FROM lessons l
                WHERE l.agent_id = ?
                ORDER BY learned_at DESC, lesson_id DESC
                LIMIT 20
                """,
                (agent_id, agent_id),
            )
        ).fetchall()
        learned_rules: list[dict[str, Any]] = []
        seen_lessons: set[int] = set()
        for lr in learned_rows:
            lid = int(lr["lesson_id"])
            if lid in seen_lessons:
                continue
            seen_lessons.add(lid)
            learned_rules.append(
                {
                    "lesson_id": lid,
                    "insight": lr["insight"],
                    "category": lr["category"],
                    "learned_at": lr["learned_at"],
                    "via": lr["via"],
                }
            )
            if len(learned_rules) >= 10:
                break

        ac_rows = await (
            await db.execute(
                """
                SELECT id, status, stage, solved, verified, trigger, case_tag, created_at
                FROM academy_sessions
                WHERE agent_id = ?
                ORDER BY id DESC
                LIMIT 5
                """,
                (agent_id,),
            )
        ).fetchall()
        academy_history = [
            {
                "id": int(r["id"]),
                "status": r["status"],
                "stage": int(r["stage"] or 0),
                "solved": int(r["solved"] or 0),
                "verified": bool(r["verified"]),
                "trigger": r["trigger"],
                "case_tag": r["case_tag"],
                "created_at": r["created_at"],
            }
            for r in ac_rows
        ]

    xp_val = int(ag["xp"] or 0)
    return {
        "agent": agent_payload,
        "xp_in_level": xp_val % 100,
        "next_level_xp": 100,
        "recent_tasks": recent_tasks,
        "learned_rules": learned_rules,
        "academy": academy_history,
    }


@app.post("/api/academy/run")
async def run_academy_exam(payload: AcademyRunRequest | None = None) -> dict[str, Any]:
    """Manually enqueue a 5-stage Academy training session (obeying daily LLM quota)."""
    req_agent_id = payload.agent_id if payload else None
    async with get_db() as db:
        res = await engine.academy.enqueue_manual(db, agent_id=req_agent_id, trigger="manual")
        await db.commit()
    if res.get("ok"):
        engine._wake_event.set()
    return res


@app.post("/api/task", status_code=201)
async def create_task(payload: CreateTaskRequest) -> dict[str, Any]:
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="Название задачи не может быть пустым.")

    async with get_db() as db:
        building_name = "Автовыбор"
        target_building_id = payload.building_id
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
                    SELECT a.id, a.name, a.building_id, b.name AS building_name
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
            if target_building_id is None:
                target_building_id = int(a_row["building_id"])

        origin = "dossier" if payload.assigned_agent_id is not None else "city"
        cur = await db.execute(
            """
            INSERT INTO tasks (title, assigned_agent_id, status, result, building_id, origin, created_at)
            VALUES (?, ?, 'pending', NULL, ?, ?, datetime('now'))
            """,
            (title, payload.assigned_agent_id, target_building_id, origin),
        )
        task_id = cur.lastrowid
        await db.commit()

        row = await (
            await db.execute(
                "SELECT id, title, assigned_agent_id, status, result, building_id, origin FROM tasks WHERE id = ?",
                (task_id,),
            )
        ).fetchone()

    engine.add_log(
        "new_task",
        f"Поступила новая цель: «{title}» ({building_name}).",
        agent="Диспетчер",
        building=building_name if building_name != "Автовыбор" else "Академия",
    )
    engine._wake_event.set()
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
    return await engine.handle_city_chat(payload.channel.strip(), text)


@app.post("/api/evolution/run")
async def run_evolution() -> dict[str, Any]:
    """Run one Chief AI Mayor safe Git-branched evolution cycle."""
    report = await engine.trigger_evolution(trigger_type="manual")
    return {"evolution": report}


@app.post("/api/fix")
async def run_code_fix(payload: CodeFixRequest) -> dict[str, Any]:
    """Apply a targeted project code edit via WORKER_MODEL inside an isolated Git worktree."""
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
    reply = await engine.handle_mayor_message(payload.text.strip(), origin=origin)
    return {"ok": True, "origin": origin, "reply": reply}
