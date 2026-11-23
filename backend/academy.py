"""5-stage Academy training pipeline, daily LLM quota guard, and Prometheus evolution ideas."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import json
import logging
import os
import time
from typing import TYPE_CHECKING, Any

import aiosqlite

from database import get_db
from llm_client import extract_json_object
from quality import checklist_passed, run_checklist

if TYPE_CHECKING:
    from engine import AICityEngine

logger = logging.getLogger("ai_city.academy")


class AcademyManager:
    """Manages 5-stage agent training in the Academy with event triggers and daily LLM exam limits."""

    def __init__(self, engine: AICityEngine) -> None:
        self.engine = engine
        self.daily_limit = self._read_int_env("ACADEMY_DAILY_LLM_EXAMS", 6, minimum=1, maximum=50)
        self.schedule_minutes = self._read_int_env("ACADEMY_SCHEDULE_MINUTES", 240, minimum=10, maximum=1440)
        self.max_parallel = self._read_int_env("ACADEMY_MAX_PARALLEL", 2, minimum=1, maximum=2)

    @staticmethod
    def _read_int_env(name: str, default: int, minimum: int, maximum: int) -> int:
        try:
            val = int(os.getenv(name, str(default)))
        except ValueError:
            val = default
        return max(minimum, min(maximum, val))

    async def _has_pending_session(self, db: aiosqlite.Connection, agent_id: int) -> bool:
        row = await (
            await db.execute(
                "SELECT id FROM academy_sessions WHERE agent_id = ? AND status IN ('waiting', 'active') LIMIT 1",
                (agent_id,),
            )
        ).fetchone()
        return row is not None

    async def _daily_used(self, db: aiosqlite.Connection) -> int:
        row = await (
            await db.execute(
                """
                SELECT COUNT(*) AS cnt
                FROM academy_sessions
                WHERE used_llm = 1 AND date(started_at) = date('now', 'localtime')
                """
            )
        ).fetchone()
        return int(row["cnt"]) if row else 0

    async def enqueue_for_mistake(
        self,
        db: aiosqlite.Connection,
        agent_id: int,
        lesson_id: int,
        case_text: str,
        sources: list[dict[str, str]] | None = None,
    ) -> int | None:
        """Queue an agent into the Academy because their task failed review."""
        if await self._has_pending_session(db, agent_id):
            return None
        l_row = await (await db.execute("SELECT insight FROM lessons WHERE id = ?", (lesson_id,))).fetchone()
        rule_text = l_row["insight"] if l_row else "Проверять факты и ссылки перед сдачей."
        cur = await db.execute(
            """
            INSERT INTO academy_sessions (
                agent_id, lesson_id, rule_text, case_text, case_tag, case_sources_json,
                trigger, status, stage
            )
            VALUES (?, ?, ?, ?, 'Прошлая ошибка', ?, 'mistake', 'waiting', 0)
            """,
            (
                agent_id,
                lesson_id,
                rule_text,
                case_text[:900],
                json.dumps(sources or [], ensure_ascii=False),
            ),
        )
        return int(cur.lastrowid)

    async def enqueue_for_rule(
        self,
        db: aiosqlite.Connection,
        lesson_id: int,
        dept: str,
    ) -> list[str]:
        """Queue up to 2 department agents who have not yet passed this user/rule correction."""
        l_row = await (await db.execute("SELECT insight FROM lessons WHERE id = ?", (lesson_id,))).fetchone()
        if not l_row:
            return []
        insight = l_row["insight"]

        b_row = await (await db.execute("SELECT id FROM buildings WHERE name = ?", (dept,))).fetchone()
        dept_bid = int(b_row["id"]) if b_row else None

        if dept and dept != "Академия" and dept_bid is not None:
            cand_sql = """
                SELECT a.id, a.name, a.building_id
                FROM agents a
                WHERE a.building_id = ?
                  AND NOT EXISTS (SELECT 1 FROM agent_rules ar WHERE ar.agent_id = a.id AND ar.lesson_id = ?)
                  AND NOT EXISTS (SELECT 1 FROM academy_sessions s WHERE s.agent_id = a.id AND s.status IN ('waiting', 'active'))
                ORDER BY CASE WHEN a.status = 'idle' THEN 0 ELSE 1 END,
                         COALESCE(a.last_trained_at, '') ASC, a.id ASC
                LIMIT 2
            """
            cands = await (await db.execute(cand_sql, (dept_bid, lesson_id))).fetchall()
        else:
            cand_sql = """
                SELECT a.id, a.name, a.building_id
                FROM agents a
                JOIN buildings b ON b.id = a.building_id
                WHERE b.name != 'Академия'
                  AND NOT EXISTS (SELECT 1 FROM agent_rules ar WHERE ar.agent_id = a.id AND ar.lesson_id = ?)
                  AND NOT EXISTS (SELECT 1 FROM academy_sessions s WHERE s.agent_id = a.id AND s.status IN ('waiting', 'active'))
                ORDER BY CASE WHEN a.status = 'idle' THEN 0 ELSE 1 END,
                         COALESCE(a.last_trained_at, '') ASC, a.id ASC
                LIMIT 2
            """
            cands = await (await db.execute(cand_sql, (lesson_id,))).fetchall()

        if not cands:
            return []

        task_row = None
        if dept_bid is not None:
            task_row = await (
                await db.execute(
                    "SELECT title, sources_json FROM tasks WHERE status = 'done' AND building_id = ? ORDER BY id DESC LIMIT 1",
                    (dept_bid,),
                )
            ).fetchone()
        if not task_row:
            task_row = await (
                await db.execute(
                    "SELECT title, sources_json FROM tasks WHERE status = 'done' ORDER BY id DESC LIMIT 1"
                )
            ).fetchone()

        if task_row:
            case_text = f"Перепиши итог задачи «{task_row['title']}» с учётом правила: {insight}"
            case_sources_json = task_row["sources_json"] or "[]"
        else:
            case_text = f"Подготовь ответ по стандарту квартала «{dept or 'Общее'}», соблюдая правило: {insight}"
            case_sources_json = "[]"

        queued_names: list[str] = []
        for ag in cands:
            await db.execute(
                """
                INSERT INTO academy_sessions (
                    agent_id, lesson_id, rule_text, case_text, case_tag, case_sources_json,
                    trigger, status, stage
                )
                VALUES (?, ?, ?, ?, 'Правка руководителя', ?, 'rule', 'waiting', 0)
                """,
                (ag["id"], lesson_id, insight, case_text[:900], case_sources_json),
            )
            queued_names.append(ag["name"])
        return queued_names

    async def enqueue_manual(
        self,
        db: aiosqlite.Connection,
        agent_id: int | None = None,
        trigger: str = "manual",
    ) -> dict[str, Any]:
        """Enqueue a manual or scheduled Academy refresher exam."""
        if agent_id is not None:
            ag_row = await (
                await db.execute(
                    """
                    SELECT a.*, b.name AS building_name
                    FROM agents a JOIN buildings b ON b.id = a.building_id
                    WHERE a.id = ?
                    """,
                    (agent_id,),
                )
            ).fetchone()
            if not ag_row:
                return {"ok": False, "session_id": None, "message": "Агент не найден."}
            if await self._has_pending_session(db, agent_id):
                return {"ok": False, "session_id": None, "message": "Агент уже в очереди или учится в Академии."}
            agent = dict(ag_row)
        else:
            rows = await (
                await db.execute(
                    """
                    SELECT a.*, b.name AS building_name
                    FROM agents a JOIN buildings b ON b.id = a.building_id
                    WHERE a.status = 'idle'
                      AND NOT EXISTS (SELECT 1 FROM academy_sessions s WHERE s.agent_id = a.id AND s.status IN ('waiting', 'active'))
                    ORDER BY CASE WHEN b.name != 'Академия' THEN 0 ELSE 1 END,
                             COALESCE(a.last_trained_at, '') ASC, a.tasks_done ASC, a.id ASC
                    """
                )
            ).fetchall()
            agent = next(
                (dict(r) for r in rows if self.engine._busy.get(int(r["id"]), 0) == 0),
                None,
            )
            if not agent:
                return {"ok": False, "session_id": None, "message": "Нет свободных агентов для экзамена."}

        aid = int(agent["id"])
        dept = agent["building_name"]
        l_row = await (
            await db.execute(
                """
                SELECT l.id, l.insight
                FROM lessons l
                WHERE NOT EXISTS (SELECT 1 FROM agent_rules ar WHERE ar.agent_id = ? AND ar.lesson_id = l.id)
                ORDER BY CASE l.source WHEN 'mistake' THEN 0 WHEN 'user_correction' THEN 1 ELSE 2 END,
                         CASE WHEN l.category = ? THEN 0 ELSE 1 END,
                         l.id DESC
                LIMIT 1
                """,
                (aid, dept),
            )
        ).fetchone()
        if not l_row:
            l_row = await (
                await db.execute(
                    """
                    SELECT id, insight FROM lessons
                    ORDER BY CASE WHEN category = ? THEN 0 ELSE 1 END, id DESC
                    LIMIT 1
                    """,
                    (dept,),
                )
            ).fetchone()

        lesson_id = int(l_row["id"]) if l_row else None
        rule_text = l_row["insight"] if l_row else "Опираться на проверенные факты и реальные ссылки."

        task_row = await (
            await db.execute(
                "SELECT title, sources_json FROM tasks WHERE status = 'done' AND building_id = ? ORDER BY id DESC LIMIT 1",
                (agent["building_id"],),
            )
        ).fetchone()
        if task_row:
            case_text = f"Закрепи правило «{rule_text}» на примере задачи «{task_row['title']}»."
            sources_json = task_row["sources_json"] or "[]"
        else:
            case_text = f"Подготовь практический разбор для квартала «{dept}» с опорой на правило: {rule_text}"
            sources_json = "[]"

        cur = await db.execute(
            """
            INSERT INTO academy_sessions (
                agent_id, lesson_id, rule_text, case_text, case_tag, case_sources_json,
                trigger, status, stage
            )
            VALUES (?, ?, ?, ?, 'Повторение', ?, ?, 'waiting', 0)
            """,
            (aid, lesson_id, rule_text, case_text[:900], sources_json, trigger),
        )
        sid = int(cur.lastrowid)
        used = await self._daily_used(db)
        limit_note = (
            f" (в очереди: исчерпан дневной лимит {used}/{self.daily_limit})"
            if used >= self.daily_limit
            else ""
        )
        return {
            "ok": True,
            "session_id": sid,
            "message": f"Курс в Академии назначен для {agent['name']}{limit_note}.",
        }

    async def scheduler_tick(self, db: aiosqlite.Connection) -> None:
        """Start eligible waiting Academy sessions within daily LLM quota and schedule periodic refreshers."""
        used = await self._daily_used(db)

        # Periodic refresher check
        sched_row = await (
            await db.execute("SELECT value FROM settings WHERE key = 'academy_last_schedule'")
        ).fetchone()
        due_schedule = False
        now_dt = datetime.now()
        if not sched_row:
            due_schedule = True
        else:
            try:
                last_dt = datetime.fromisoformat(sched_row["value"])
                if (now_dt - last_dt) >= timedelta(minutes=self.schedule_minutes):
                    due_schedule = True
            except ValueError:
                due_schedule = True

        if due_schedule and used < self.daily_limit and self.engine.llm.active_provider != "none":
            res = await self.enqueue_manual(db, agent_id=None, trigger="schedule")
            if res.get("ok"):
                await db.execute(
                    """
                    INSERT INTO settings (key, value) VALUES ('academy_last_schedule', ?)
                    ON CONFLICT(key) DO UPDATE SET value = excluded.value
                    """,
                    (now_dt.isoformat(timespec="seconds"),),
                )

        if used >= self.daily_limit or self.engine.llm.active_provider == "none":
            return

        active_rows = [
            dict(r)
            for r in await (
                await db.execute("SELECT id, slot FROM academy_sessions WHERE status = 'active'")
            ).fetchall()
        ]
        if len(active_rows) >= self.max_parallel:
            return

        waiting_rows = [
            dict(r)
            for r in await (
                await db.execute(
                    """
                    SELECT s.id, s.agent_id, a.status AS agent_status
                    FROM academy_sessions s
                    JOIN agents a ON a.id = s.agent_id
                    WHERE s.status = 'waiting'
                    ORDER BY s.id ASC
                    LIMIT 12
                    """
                )
            ).fetchall()
        ]
        taken_slots = {int(r["slot"]) for r in active_rows}

        for sess in waiting_rows:
            if len(active_rows) >= self.max_parallel or used >= self.daily_limit:
                break
            aid = int(sess["agent_id"])
            sid = int(sess["id"])
            job_key = f"academy:{sid}"
            if job_key in self.engine._jobs and not self.engine._jobs[job_key].done():
                continue
            if sess["agent_status"] != "idle" or self.engine._busy.get(aid, 0) > 0:
                continue

            slot = 0 if 0 not in taken_slots else 1
            taken_slots.add(slot)
            await db.execute(
                """
                UPDATE academy_sessions
                SET status = 'active', stage = 1, slot = ?, used_llm = 1,
                    started_at = datetime('now', 'localtime')
                WHERE id = ?
                """,
                (slot, sid),
            )
            await self.engine.acquire_agent(db, aid, "learning")
            await db.commit()

            active_rows.append({"id": sid, "slot": slot})
            used += 1
            bg = asyncio.create_task(self.run_session(sid), name=f"academy-{sid}")
            self.engine._jobs[job_key] = bg
            bg.add_done_callback(lambda _t, k=job_key: self.engine._jobs.pop(k, None))

    async def run_session(self, session_id: int) -> None:
        """Execute the 5-stage Academy training pipeline for a single agent."""
        agent_id: int | None = None
        reviewer_acquired: int | None = None
        aborted = True
        try:
            async with get_db() as db:
                s_row = await (await db.execute("SELECT * FROM academy_sessions WHERE id = ?", (session_id,))).fetchone()
                if not s_row:
                    aborted = False
                    return
                sess = dict(s_row)
                agent_id = int(sess["agent_id"])
                a_row = await (
                    await db.execute(
                        """
                        SELECT a.*, b.name AS building_name, b.color AS building_color
                        FROM agents a JOIN buildings b ON b.id = a.building_id
                        WHERE a.id = ?
                        """,
                        (agent_id,),
                    )
                ).fetchone()
                if not a_row:
                    return
                agent = dict(a_row)

                mentor_row = await (
                    await db.execute(
                        """
                        SELECT a.id, a.name, a.role FROM agents a
                        JOIN buildings b ON b.id = a.building_id
                        WHERE a.name = 'Ментор-21' OR b.name = 'Академия'
                        ORDER BY CASE WHEN a.name = 'Ментор-21' THEN 0 ELSE 1 END, a.id ASC
                        LIMIT 1
                        """
                    )
                ).fetchone()
                mentor = dict(mentor_row) if mentor_row else {"id": None, "name": "Ментор-21", "role": "Куратор экзаменов"}

                rev_target_name = "Страж-06" if agent["building_name"] == "Разработка" else "Афина-01"
                rev_row = await (
                    await db.execute(
                        """
                        SELECT id, name, role FROM agents
                        WHERE name IN (?, 'Афина-01', 'Вектор-03')
                        ORDER BY CASE WHEN name = ? THEN 0 WHEN name = 'Афина-01' THEN 1 ELSE 2 END
                        LIMIT 1
                        """,
                        (rev_target_name, rev_target_name),
                    )
                ).fetchone()
                reviewer = dict(rev_row) if rev_row else {"id": mentor["id"], "name": "Афина-01", "role": "Главный критик"}

            dept = agent["building_name"]
            rule_text = sess["rule_text"] or "Проверяй достоверность фактов и ссылок."
            case_text = sess["case_text"] or f"Реши типовую задачу квартала «{dept}»."
            case_tag = sess["case_tag"] or "Повторение"
            try:
                case_sources = json.loads(sess.get("case_sources_json") or "[]")
            except Exception:
                case_sources = []

            # --- STAGE 1: ЗНАНИЯ ---
            await self.engine.wait_unpaused()
            t1 = time.monotonic()
            self.engine.set_activity(agent_id, "learning", "📘 Эталоны и правила", 0.2, None)
            async with get_db() as db:
                await db.execute("UPDATE academy_sessions SET stage = 1 WHERE id = ?", (session_id,))
                await self.engine._post_message(
                    db,
                    "#академия",
                    f"{agent['name']} начинает курс: «{rule_text}» (повод: {case_tag}).",
                    agent_id=mentor.get("id"),
                    sender_name=mentor["name"],
                    sender_role=mentor.get("role", ""),
                )
                await db.commit()
            await self.engine.dwell(t1, base=4.0)

            # --- STAGE 2: ЗАДАЧА ИЗ ЖИЗНИ ---
            await self.engine.wait_unpaused()
            t2 = time.monotonic()
            self.engine.set_activity(agent_id, "learning", "📘 Разбор кейса", 0.38, None)
            async with get_db() as db:
                await db.execute("UPDATE academy_sessions SET stage = 2 WHERE id = ?", (session_id,))
                await db.commit()
            self.engine.emit_handoff(
                task_id=None,
                from_agent_id=mentor.get("id"),
                to_agent_id=agent_id,
                from_building="Академия",
                to_building="Академия",
                label=f"Кейс ({case_tag})",
                color="#2563eb",
            )
            await self.engine.dwell(t2, base=4.0)

            # --- STAGE 3: ЭКЗАМЕН (3 попытки с нуля) ---
            await self.engine.wait_unpaused()
            async with get_db() as db:
                await db.execute("UPDATE academy_sessions SET stage = 3 WHERE id = ?", (session_id,))
                good_row = await (
                    await db.execute(
                        "SELECT text FROM academy_etalons WHERE kind = 'good' ORDER BY CASE WHEN category = ? THEN 0 ELSE 1 END, id DESC LIMIT 1",
                        (dept,),
                    )
                ).fetchone()
                bad_row = await (
                    await db.execute(
                        "SELECT text FROM academy_etalons WHERE kind = 'bad' ORDER BY CASE WHEN category = ? THEN 0 ELSE 1 END, id DESC LIMIT 1",
                        (dept,),
                    )
                ).fetchone()
                r_rows = await (
                    await db.execute(
                        "SELECT insight FROM lessons WHERE category = ? OR source = 'user_correction' ORDER BY id DESC LIMIT 20",
                        (dept,),
                    )
                ).fetchall()
                dept_rules = [r["insight"] for r in r_rows]
                await db.commit()

            good_ex = good_row["text"] if good_row else "Чёткие факты, точные ссылки, соблюдение правил."
            bad_ex = bad_row["text"] if bad_row else "Выдуманные цифры и неподтверждённые ссылки."
            allowed_urls = {s["url"] for s in case_sources if isinstance(s, dict) and s.get("url")}
            source_titles_ctx = "\n".join(
                f"{s.get('title', '')} {s.get('url', '')}" for s in case_sources if isinstance(s, dict)
            )

            today_ctx = datetime.now().strftime("%d.%m.%Y %Y-%m-%d")
            exam_sys = (
                f"{agent['system_prompt']}\n\n"
                f"Обязательное правило Академии: {rule_text}\n"
                f"Эталон ХОРОШО: {good_ex}\n"
                f"Эталон ПЛОХО (так нельзя): {bad_ex}"
            )
            exam_user = (
                f"Учебный кейс ({case_tag}), дата: {today_ctx}:\n{case_text}\n"
                f"Доступные источники:\n{source_titles_ctx or '(внешние ссылки не требуются)'}\n\n"
                "Реши задачу с нуля и явно примени правило. Не выдумывай посторонних чисел, процентов или URL. "
                "Ответь строго JSON без markdown:\n"
                '{"answer": "ответ 2-4 предложения до 600 символов", "applied_rule": "как применено правило", "links": []}'
            )

            attempts: list[dict[str, Any]] = []
            attempt_checklists: list[list[dict[str, Any]]] = []
            solved = 0

            for n in (1, 2, 3):
                await self.engine.wait_unpaused()
                att_t0 = time.monotonic()
                self.engine.set_activity(
                    agent_id,
                    "queue",
                    f"⏳ Очередь экзамена ({n}/3)…",
                    round(0.4 + 0.12 * (n - 1), 2),
                    None,
                )
                raw = await self.engine.llm.complete(
                    "worker",
                    exam_sys,
                    exam_user,
                    max_tokens=320,
                    temperature=0.7,
                    priority=2,
                    on_start=lambda n=n: self.engine.set_activity(
                        agent_id,
                        "thinking",
                        f"🧠 Попытка {n}/3",
                        round(0.4 + 0.13 * n, 2),
                        None,
                    ),
                )
                if not raw:
                    ok = False
                    note = "LLM недоступна"
                    excerpt = ""
                    items: list[dict[str, Any]] = []
                else:
                    parsed = extract_json_object(raw)
                    if parsed and parsed.get("answer"):
                        answer = str(parsed.get("answer", "")).strip()
                        applied_part = str(parsed.get("applied_rule") or "").strip()
                        links_list = parsed.get("links") if isinstance(parsed.get("links"), list) else []
                        check_body = f"{answer} {applied_part} {' '.join(str(u) for u in links_list if u)}".strip()
                    else:
                        answer = raw.strip()
                        check_body = answer

                    items = run_checklist(
                        check_body,
                        f"{case_text}\n{rule_text}\n{today_ctx}\n{source_titles_ctx}",
                        allowed_urls,
                        dept_rules,
                        rule_to_apply=rule_text,
                    )
                    ok = checklist_passed(items)
                    first_fail = next((it["label"] for it in items if not it["ok"]), "ошибка проверки")
                    note = "верно" if ok else first_fail
                    excerpt = answer[:160]

                if ok:
                    solved += 1
                attempts.append({"n": n, "ok": ok, "note": note, "excerpt": excerpt})
                attempt_checklists.append(items)

                async with get_db() as db:
                    await db.execute(
                        "UPDATE academy_sessions SET attempts_json = ?, solved = ? WHERE id = ?",
                        (json.dumps(attempts, ensure_ascii=False), solved, session_id),
                    )
                    await db.commit()

                await self.engine.dwell(att_t0, base=2.0)

            # --- STAGE 4: ПРОВЕРКА ---
            await self.engine.wait_unpaused()
            t4 = time.monotonic()
            rev_id = int(reviewer["id"]) if reviewer.get("id") is not None else None
            async with get_db() as db:
                await db.execute("UPDATE academy_sessions SET stage = 4 WHERE id = ?", (session_id,))
                if rev_id is not None and rev_id != agent_id:
                    await self.engine.acquire_agent(db, rev_id, "working")
                    reviewer_acquired = rev_id
                await db.commit()

            if rev_id is not None:
                self.engine.set_activity(rev_id, "review", "🔎 Проверяет экзамен", 0.85, None)
            self.engine.emit_handoff(
                task_id=None,
                from_agent_id=agent_id,
                to_agent_id=rev_id,
                from_building="Академия",
                to_building="Академия",
                label="На проверку",
                color="#0ea5e9",
            )

            agg_defs = [
                ("numbers", "Нет выдуманных цифр"),
                ("links", "Ссылки реальные"),
                ("bans", "Запреты соблюдены"),
                ("rule", "Правило применено"),
                ("nonempty", "Ответ по делу"),
            ]
            agg_checklist: list[dict[str, Any]] = []
            for key, label in agg_defs:
                non_empty_attempts = [its for its in attempt_checklists if its]
                if len(non_empty_attempts) < 3:
                    item_ok = False
                    detail = "не все попытки выполнены"
                else:
                    matched = [next((it for it in its if it["key"] == key), None) for its in non_empty_attempts]
                    item_ok = all(it is not None and bool(it["ok"]) for it in matched)
                    bad_det = next((it["detail"] for it in matched if it and not it["ok"]), "")
                    detail = "пройдено во всех 3 попытках" if item_ok else (bad_det or "не пройдено")
                agg_checklist.append({"key": key, "label": label, "ok": item_ok, "detail": detail})

            verified = solved == 3 and all(c["ok"] for c in agg_checklist)

            async with get_db() as db:
                await db.execute(
                    """
                    UPDATE academy_sessions
                    SET checklist_json = ?, verified = ?, reviewer_agent_id = ?
                    WHERE id = ?
                    """,
                    (
                        json.dumps(agg_checklist, ensure_ascii=False),
                        1 if verified else 0,
                        rev_id,
                        session_id,
                    ),
                )
                await db.commit()

            await self.engine.dwell(t4, base=3.5)

            if reviewer_acquired is not None:
                async with get_db() as db:
                    await self.engine.release_agent(db, reviewer_acquired)
                    await db.commit()
                self.engine.finish_activity(reviewer_acquired, "✅ Проверил")
                reviewer_acquired = None

            # --- STAGE 5: ИТОГ ---
            await self.engine.wait_unpaused()
            t5 = time.monotonic()
            if verified:
                async with get_db() as db:
                    await db.execute(
                        """
                        UPDATE academy_sessions
                        SET stage = 5, status = 'passed', finished_at = datetime('now', 'localtime')
                        WHERE id = ?
                        """,
                        (session_id,),
                    )
                    await self.engine.award_agent_xp(db, agent_id, 25)
                    await db.execute(
                        "UPDATE agents SET last_trained_at = datetime('now', 'localtime') WHERE id = ?",
                        (agent_id,),
                    )
                    if sess.get("lesson_id") is not None:
                        await db.execute(
                            """
                            INSERT OR IGNORE INTO agent_rules (agent_id, lesson_id, learned_at)
                            VALUES (?, ?, datetime('now'))
                            """,
                            (agent_id, sess["lesson_id"]),
                        )
                    await self.engine._post_message(
                        db,
                        "#академия",
                        f"✓ ЗАЧЁТ: {agent['name']} 3/3 — правило «{rule_text}» записано в city.db (+25 XP).",
                        agent_id=rev_id,
                        sender_name=reviewer["name"],
                        sender_role=reviewer.get("role", ""),
                    )
                    await db.commit()

                self.engine.finish_activity(agent_id, "✅ Зачёт")
                self.engine.add_log(
                    "lesson",
                    f"{agent['name']} сдал экзамен в Академии 3/3 (+25 XP).",
                    agent=agent["name"],
                    building="Академия",
                )
                await self.engine.dwell(t5, base=3.0)
            else:
                first_fail_label = next(
                    (c["label"] for c in agg_checklist if not c["ok"]), "не все 3 попытки"
                )
                async with get_db() as db:
                    await db.execute(
                        """
                        UPDATE academy_sessions
                        SET stage = 4, status = 'failed', finished_at = datetime('now', 'localtime')
                        WHERE id = ?
                        """,
                        (session_id,),
                    )
                    await db.execute(
                        "UPDATE agents SET last_trained_at = datetime('now', 'localtime') WHERE id = ?",
                        (agent_id,),
                    )
                    await self.engine._post_message(
                        db,
                        "#академия",
                        f"Незачёт {solved}/3 для {agent['name']} — {first_fail_label}.",
                        agent_id=rev_id,
                        sender_name=reviewer["name"],
                        sender_role=reviewer.get("role", ""),
                    )
                    if int(sess.get("retries") or 0) < 1:
                        await db.execute(
                            """
                            INSERT INTO academy_sessions (
                                agent_id, lesson_id, rule_text, case_text, case_tag, case_sources_json,
                                trigger, status, stage, retries
                            )
                            VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting', 0, ?)
                            """,
                            (
                                agent_id,
                                sess.get("lesson_id"),
                                rule_text,
                                case_text,
                                case_tag,
                                sess.get("case_sources_json") or "[]",
                                sess.get("trigger") or "schedule",
                                int(sess.get("retries") or 0) + 1,
                            ),
                        )
                    await db.commit()

                self.engine.finish_activity(agent_id, "📘 Повтор")
                self.engine.add_log(
                    "lesson",
                    f"{agent['name']} получил незачёт ({solved}/3): {first_fail_label}.",
                    agent=agent["name"],
                    building="Академия",
                )

            aborted = False
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.exception("Academy session %s failed: %s", session_id, exc)
            try:
                async with get_db() as db:
                    await db.execute(
                        "UPDATE academy_sessions SET status = 'failed', finished_at = datetime('now', 'localtime') WHERE id = ?",
                        (session_id,),
                    )
                    await db.commit()
            except Exception:
                pass
        finally:
            try:
                async with get_db() as db:
                    if reviewer_acquired is not None:
                        await self.engine.release_agent(db, reviewer_acquired)
                        self.engine.clear_activity(reviewer_acquired)
                    if agent_id is not None:
                        await self.engine.release_agent(db, agent_id)
                        if aborted:
                            self.engine.clear_activity(agent_id)
                    await db.commit()
            except Exception:
                pass

    async def prometheus_ideas(self, db: aiosqlite.Connection) -> list[str]:
        """Analyze learned rules, mistakes, and failed exams locally to produce <=3 evolution ideas."""
        ideas: list[str] = []

        mistake_rows = await (
            await db.execute(
                """
                SELECT category, COUNT(*) AS cnt
                FROM lessons
                WHERE source = 'mistake'
                GROUP BY category
                ORDER BY cnt DESC
                LIMIT 2
                """
            )
        ).fetchall()
        for r in mistake_rows:
            cat = r["category"] or "Общее"
            cnt = int(r["cnt"])
            ideas.append(
                f"{cat}: зафиксировано {cnt} ошибок проверки — усилить автопроверку цифр и ссылок перед сдачей."
            )

        fail_rows = await (
            await db.execute(
                "SELECT checklist_json FROM academy_sessions WHERE status = 'failed' ORDER BY id DESC LIMIT 10"
            )
        ).fetchall()
        fail_counts: dict[str, int] = {}
        for fr in fail_rows:
            try:
                cl = json.loads(fr["checklist_json"] or "[]")
            except Exception:
                cl = []
            first_bad = next((it.get("label") for it in cl if isinstance(it, dict) and not it.get("ok")), None)
            if first_bad:
                fail_counts[first_bad] = fail_counts.get(first_bad, 0) + 1
        if fail_counts:
            top_item, top_cnt = max(fail_counts.items(), key=lambda x: x[1])
            ideas.append(
                f"Академия: {top_cnt} незачётов по пункту «{top_item}» — добавить подсказку в эталонах и промптах."
            )

        corr_rows = await (
            await db.execute(
                "SELECT category, insight FROM lessons WHERE source = 'user_correction' ORDER BY id DESC LIMIT 2"
            )
        ).fetchall()
        for cr in corr_rows:
            if len(ideas) >= 3:
                break
            ideas.append(
                f"Правка руководителя ({cr['category'] or 'Город'}): «{cr['insight'][:110]}» — закрепить в чек-листе."
            )

        if not ideas:
            ideas.append(
                "Повысить выразительность парижской среды и добавить живые детали на набережной и в Кафе «Нейро»."
            )
        return ideas[:3]

    def _serialize_session(self, row: dict[str, Any], agents_by_id: dict[int, dict[str, Any]]) -> dict[str, Any]:
        aid = int(row["agent_id"])
        ag = agents_by_id.get(aid, {})
        rev_id = row.get("reviewer_agent_id")
        rev_name = agents_by_id.get(int(rev_id), {}).get("name") if rev_id and int(rev_id) in agents_by_id else None
        try:
            attempts = json.loads(row.get("attempts_json") or "[]")
        except Exception:
            attempts = []
        try:
            checklist = json.loads(row.get("checklist_json") or "[]")
        except Exception:
            checklist = []
        return {
            "id": int(row["id"]),
            "agent_id": aid,
            "agent_name": ag.get("name", f"Агент-{aid}"),
            "agent_role": ag.get("role", ""),
            "building": ag.get("building_name", ""),
            "color": ag.get("color", "#2563eb"),
            "status": row["status"],
            "stage": int(row.get("stage") or 0),
            "slot": int(row.get("slot") or 0),
            "trigger": row.get("trigger") or "schedule",
            "case_tag": row.get("case_tag") or "Повторение",
            "case_text": row.get("case_text") or "",
            "rule_text": row.get("rule_text") or "",
            "attempts": attempts,
            "checklist": checklist,
            "solved": int(row.get("solved") or 0),
            "verified": bool(row.get("verified")),
            "reviewer_name": rev_name,
            "created_at": row.get("created_at"),
            "finished_at": row.get("finished_at"),
        }

    async def state(self, db: aiosqlite.Connection, agents_by_id: dict[int, dict[str, Any]]) -> dict[str, Any]:
        """Build the full academy block for GET /api/state."""
        used = await self._daily_used(db)
        wait_row = await (await db.execute("SELECT COUNT(*) AS cnt FROM academy_sessions WHERE status = 'waiting'")).fetchone()
        waiting_cnt = int(wait_row["cnt"]) if wait_row else 0

        active_rows = [
            dict(r)
            for r in await (
                await db.execute("SELECT * FROM academy_sessions WHERE status = 'active' ORDER BY slot ASC, id ASC")
            ).fetchall()
        ]
        recent_rows = [
            dict(r)
            for r in await (
                await db.execute(
                    "SELECT * FROM academy_sessions WHERE status IN ('passed', 'failed') ORDER BY id DESC LIMIT 8"
                )
            ).fetchall()
        ]
        learner_rows = [
            dict(r)
            for r in await (
                await db.execute(
                    """
                    SELECT * FROM academy_sessions
                    WHERE status = 'active'
                       OR (status IN ('passed', 'failed') AND created_at >= datetime('now', '-7 days'))
                    ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, id DESC
                    """
                )
            ).fetchall()
        ]
        learners: list[dict[str, Any]] = []
        seen_agents: set[int] = set()
        for lr in learner_rows:
            aid = int(lr["agent_id"])
            if aid in seen_agents:
                continue
            seen_agents.add(aid)
            ag = agents_by_id.get(aid, {})
            status = lr["status"]
            stage = 5 if status == "passed" else (4 if status == "failed" else max(1, int(lr.get("stage") or 1)))
            learners.append(
                {
                    "agent_id": aid,
                    "name": ag.get("name", f"Агент-{aid}"),
                    "role": ag.get("role", ""),
                    "building": ag.get("building_name", ""),
                    "color": ag.get("color", "#2563eb"),
                    "stage": stage,
                    "solved": int(lr.get("solved") or 0),
                    "verified": bool(lr.get("verified")),
                    "passed": status == "passed",
                    "status": status,
                }
            )

        etalon_rows = await (
            await db.execute("SELECT id, category, kind, text FROM academy_etalons ORDER BY id DESC LIMIT 20")
        ).fetchall()
        last_pass_row = await (
            await db.execute(
                "SELECT finished_at FROM academy_sessions WHERE status = 'passed' ORDER BY id DESC LIMIT 1"
            )
        ).fetchone()

        return {
            "daily": {"llm_exams_used": used, "limit": self.daily_limit},
            "waiting": waiting_cnt,
            "max_parallel": self.max_parallel,
            "active": [self._serialize_session(r, agents_by_id) for r in active_rows],
            "recent": [self._serialize_session(r, agents_by_id) for r in recent_rows],
            "learners": learners,
            "etalons": [dict(r) for r in etalon_rows],
            "last_pass_at": last_pass_row["finished_at"] if last_pass_row else None,
        }
