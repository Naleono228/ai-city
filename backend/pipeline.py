"""Multi-agent relay pipeline manager for AI City Paris with Athena-01 auto-retry."""

from __future__ import annotations

import asyncio
from datetime import datetime
import json
import logging
import re
import time
from typing import TYPE_CHECKING, Any

import aiosqlite

from code_analyzer import analyze_project_code
from database import get_db
from llm_client import extract_json_object
from quality import checklist_passed, run_checklist
from roster import skills_for
from web_tools import _extract_search_query, research_topic

if TYPE_CHECKING:
    from engine import AICityEngine

logger = logging.getLogger("ai_city.pipeline")

_DIGEST_RE = re.compile(r"дайджест|сводк|новост", re.IGNORECASE)
_MARKET_RE = re.compile(r"рынк|тренд|конкурент", re.IGNORECASE)
_PLAN_CACHE_TTL_S = 12 * 3600


def _refine_search_query(title: str, prev_query: str, reason: str) -> tuple[str, int]:
    """Refine search keywords and freshness window when Athena-01 rejects a news selection."""
    low = (reason or "").lower()
    crisp = _extract_search_query(title)
    if re.search(r"устарев|стар|дат|свеж", low):
        return crisp, 24
    if re.search(r"мало|не найд|нет источн|недостаточ|пуст", low):
        tokens = [t for t in crisp.split() if t]
        if len(tokens) > 2:
            return " ".join(tokens[:2]), 72
        if crisp.lower() == (prev_query or "").strip().lower():
            return "искусственный интеллект технологии", 72
        return crisp, 72
    return crisp, 48


class PipelineManager:
    """Orchestrates Plan -> Research/Audit -> Execute -> Review (+1x retry) -> Record relays."""

    def __init__(self, engine: AICityEngine) -> None:
        self.engine = engine
        self._plan_cache: dict[tuple[str, str], tuple[float, dict[str, Any]]] = {}

    async def dispatch_pending(self, db: aiosqlite.Connection) -> None:
        """Start queued tasks as background pipeline jobs without holding locks across I/O."""
        running = sum(
            1 for k, t in self.engine._jobs.items() if k.startswith("task:") and not t.done()
        )
        if running >= self.engine.max_active_pipelines:
            return

        cur = await db.execute(
            "SELECT id, title, assigned_agent_id, building_id FROM tasks WHERE status = 'pending' ORDER BY id ASC LIMIT 20"
        )
        pending_rows = [dict(r) for r in await cur.fetchall()]
        if not pending_rows:
            return

        for task in pending_rows:
            if running >= self.engine.max_active_pipelines:
                break
            assigned_id = task.get("assigned_agent_id")
            if assigned_id is not None:
                a_row = await (
                    await db.execute("SELECT status FROM agents WHERE id = ?", (assigned_id,))
                ).fetchone()
                if (
                    not a_row
                    or a_row["status"] != "idle"
                    or self.engine._busy.get(int(assigned_id), 0) > 0
                ):
                    continue

            task_id = int(task["id"])
            job_key = f"task:{task_id}"
            if job_key in self.engine._jobs and not self.engine._jobs[job_key].done():
                continue

            await db.execute(
                "UPDATE tasks SET status = 'in_progress', stage = 'plan', progress = 0.05 WHERE id = ?",
                (task_id,),
            )
            await db.commit()

            bg_task = asyncio.create_task(self.run(task_id), name=f"pipeline-{task_id}")
            self.engine._jobs[job_key] = bg_task
            bg_task.add_done_callback(lambda _t, k=job_key: self.engine._jobs.pop(k, None))
            running += 1

    async def build_chain(
        self,
        db: aiosqlite.Connection,
        title: str,
        department: str,
        assigned_agent: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        """Assemble the 5-step multi-agent relay chain for a mission."""
        cur = await db.execute(
            """
            SELECT a.*, b.name AS building_name, b.color AS building_color
            FROM agents a
            JOIN buildings b ON b.id = a.building_id
            ORDER BY a.tasks_done ASC, a.id ASC
            """
        )
        all_agents = [dict(r) for r in await cur.fetchall()]
        by_name = {a["name"]: a for a in all_agents}

        def _step(key: str, label: str, ag: dict[str, Any] | None, bld: str = "Мэрия", color: str = "#f5c542") -> dict[str, Any]:
            if ag is None:
                return {
                    "key": key,
                    "label": label,
                    "agent_id": None,
                    "agent_name": "Главный ИИ-Мэр",
                    "building": bld,
                    "color": color,
                    "status": "pending",
                    "note": "",
                }
            return {
                "key": key,
                "label": label,
                "agent_id": int(ag["id"]),
                "agent_name": ag["name"],
                "building": ag["building_name"],
                "color": ag["building_color"],
                "status": "pending",
                "note": "",
            }

        def _is_idle(a: dict[str, Any]) -> bool:
            return a["status"] == "idle" and self.engine._busy.get(int(a["id"]), 0) == 0

        steps: list[dict[str, Any]] = [_step("plan", "План Мэра", None)]

        is_audit = self.engine._is_code_audit_task(title, department)
        if is_audit:
            auditor = (
                by_name.get("Щит-16")
                or next((a for a in all_agents if "qa" in skills_for(a["name"])), None)
                or next((a for a in all_agents if a["building_name"] == "Разработка"), all_agents[0])
            )
            steps.append(_step("audit", "Аудит кода", auditor))
        else:
            if _DIGEST_RE.search(title):
                preferred = "Хроник-14"
            elif _MARKET_RE.search(title):
                preferred = "Призма-07"
            else:
                preferred = "Радар-25"
            researcher = (
                by_name.get(preferred)
                or next((a for a in all_agents if "research" in skills_for(a["name"])), None)
                or all_agents[0]
            )
            steps.append(_step("research", "Поиск фактов", researcher))

        executor = assigned_agent
        if executor is None:
            dept_idle_exec = [
                a for a in all_agents
                if a["building_name"] == department and _is_idle(a) and "execute" in skills_for(a["name"])
            ]
            dept_idle_any = [a for a in all_agents if a["building_name"] == department and _is_idle(a)]
            any_idle_exec = [a for a in all_agents if _is_idle(a) and "execute" in skills_for(a["name"])]
            dept_any = [a for a in all_agents if a["building_name"] == department]
            executor = (dept_idle_exec or dept_idle_any or any_idle_exec or dept_any or all_agents)[0]
        steps.append(_step("execute", "Исполнение", executor))

        if department == "Разработка":
            rev_order = ("Страж-06", "Афина-01", "Вектор-03")
        else:
            rev_order = ("Афина-01", "Вектор-03", "Страж-06")
        reviewer = next(
            (by_name[n] for n in rev_order if n in by_name and by_name[n]["id"] != executor["id"]),
            None,
        )
        if reviewer is None:
            reviewer = next(
                (a for a in all_agents if "review" in skills_for(a["name"]) and a["id"] != executor["id"]),
                by_name.get("Вектор-03") or all_agents[0],
            )
        steps.append(_step("review", "Проверка", reviewer))

        recorder = (
            by_name.get("Архив-22")
            or by_name.get("Сократ-02")
            or next((a for a in all_agents if "record" in skills_for(a["name"])), all_agents[0])
        )
        steps.append(_step("record", "Академия", recorder))

        return steps

    async def preview_chain(
        self,
        db: aiosqlite.Connection,
        title: str,
        department: str,
        assigned_agent_id: int | None = None,
    ) -> list[str]:
        """Return ordered display names for the relay chain preview."""
        assigned = None
        if assigned_agent_id is not None:
            row = await (
                await db.execute(
                    """
                    SELECT a.*, b.name AS building_name, b.color AS building_color
                    FROM agents a JOIN buildings b ON b.id = a.building_id
                    WHERE a.id = ?
                    """,
                    (assigned_agent_id,),
                )
            ).fetchone()
            if row:
                assigned = dict(row)
        chain = await self.build_chain(db, title, department, assigned)
        return ["Мэр" if s["agent_id"] is None else s["agent_name"] for s in chain]

    async def _step_research(
        self,
        task_id: int,
        aid: int | None,
        ag: dict[str, Any],
        step_name: str,
        query: str,
        fresh_hours: int,
        max_sources: int,
        prog: float,
    ) -> tuple[dict[str, Any], list[dict[str, str]], str]:
        """Run live web search, unwrap URLs, save sources, and post summary to #аналитика."""
        self.engine.set_activity(aid, "web", "🌐 В сети…", prog, task_id)
        research_data = await research_topic(query, max_sources=max_sources, fresh_hours=fresh_hours)
        sources = [
            {"title": s["title"], "url": s["url"]}
            for s in research_data.get("sources", [])
            if s.get("url")
        ]
        context_text = research_data.get("context_text", "") or ""
        async with get_db() as db:
            await db.execute(
                "UPDATE tasks SET sources_json = ? WHERE id = ?",
                (json.dumps(sources, ensure_ascii=False), task_id),
            )
            if sources:
                titles_line = "; ".join(s["title"] for s in sources[:3])
                msg = f"Нашёл {len(sources)} источников по «{research_data.get('query', query)}»: {titles_line}"
            else:
                msg = f"Поиск по «{research_data.get('query', query)}» ничего не дал — передаю без внешних фактов"
            await self.engine._post_message(
                db,
                "#аналитика",
                msg,
                agent_id=aid,
                sender_name=ag.get("name", step_name),
                sender_role=ag.get("role", ""),
                sources=sources,
            )
            if aid is not None:
                await self.engine.award_agent_xp(db, aid, 10)
            await db.commit()
        return research_data, sources, context_text

    async def _step_execute(
        self,
        task_id: int,
        aid: int | None,
        ag: dict[str, Any],
        step_name: str,
        title: str,
        department: str,
        dept_channel: str,
        plan: dict[str, Any],
        is_code_audit: bool,
        research_data: dict[str, Any],
        audit_data: dict[str, Any],
        context_text: str,
        sources: list[dict[str, str]],
        prog: float,
        retry_feedback: str = "",
    ) -> str:
        """Draft report via WORKER_MODEL using gathered sources, rules, and optional critic feedback."""
        async with get_db() as db:
            lessons = await self.engine._load_relevant_lessons(db, title, department, limit=5)
        full_sys = self.engine._build_executor_prompt(ag, lessons)
        act_kind = "coding" if department == "Разработка" else "thinking"
        act_label = "⚡ Кодит…" if act_kind == "coding" else "🧠 Думает…"
        self.engine.set_activity(aid, "queue", "⏳ Очередь LLM…", max(0.0, prog - 0.1), task_id)

        feedback_block = (
            f"\n\nЗамечание проверяющего с прошлой попытки (исправь обязательно): {retry_feedback}"
            if retry_feedback
            else ""
        )
        if is_code_audit:
            user_p = (
                f"Задача: {title}\n"
                f"План Мэра: {json.dumps(plan, ensure_ascii=False)}\n"
                f"Результаты статического анализа кода:\n{context_text[:1800]}\n\n"
                "Используй только факты и номера строк из анализа, не выдумывай цифры. 3–6 предложений по-русски."
            )
        else:
            user_p = (
                f"Задача: «{title}».\n"
                f"План Мэра: {json.dumps(plan, ensure_ascii=False)}\n"
                f"Реальные найденные материалы из сети:\n{context_text[:2800]}\n\n"
                "Используй только факты, даты и ссылки из материалов, не выдумывай цифры. 3–6 предложений по-русски."
                f"{feedback_block}"
            )

        llm_res = await self.engine.llm.complete(
            "worker",
            full_sys,
            user_p,
            max_tokens=480,
            temperature=0.35,
            on_start=lambda a=aid, k=act_kind, lbl=act_label, p=prog: self.engine.set_activity(
                a, k, lbl, p, task_id
            ),
        )
        if llm_res:
            result_text = llm_res
        elif is_code_audit:
            result_text = self.engine._synthesize_code_report(audit_data, title)
        else:
            result_text = self.engine._synthesize_web_report(
                ag, department, title, research_data, lessons
            )

        async with get_db() as db:
            await db.execute("UPDATE tasks SET result = ? WHERE id = ?", (result_text, task_id))
            await self.engine._post_message(
                db,
                dept_channel,
                result_text,
                agent_id=aid,
                sender_name=ag.get("name", step_name),
                sender_role=ag.get("role", ""),
                sources=sources,
            )
            await db.commit()
        return result_text

    async def _step_review(
        self,
        task_id: int,
        aid: int | None,
        rev_ag: dict[str, Any],
        step_name: str,
        title: str,
        department: str,
        dept_channel: str,
        plan: dict[str, Any],
        result_text: str,
        context_text: str,
        sources: list[dict[str, str]],
        prog: float,
    ) -> tuple[list[dict[str, Any]], bool, str, str]:
        """Run deterministic quality checklist + Mayor verification and post verdicts."""
        self.engine.set_activity(aid, "review", "🔎 Проверяет…", max(0.0, prog - 0.1), task_id)
        async with get_db() as db:
            r_rows = await (
                await db.execute(
                    """
                    SELECT insight FROM lessons
                    WHERE category = ? OR source = 'user_correction'
                    ORDER BY id DESC LIMIT 20
                    """,
                    (department,),
                )
            ).fetchall()
            dept_rules = [r["insight"] for r in r_rows]
            rec_rows = await (await db.execute("SELECT insight FROM lessons ORDER BY id DESC LIMIT 10")).fetchall()
            recent_insights = {r["insight"] for r in rec_rows}

        allowed_urls = {s["url"] for s in sources if s.get("url")}
        allowed_urls.update(re.findall(r"https?://\S+", context_text))
        today_ctx = datetime.now().strftime("%d.%m.%Y %Y-%m-%d")
        full_ctx = "\n".join(
            [context_text, title, today_ctx, json.dumps(plan, ensure_ascii=False), "\n".join(dept_rules)]
        )
        checklist = run_checklist(result_text, full_ctx, allowed_urls, dept_rules)
        checklist_lines = "\n".join(
            f"{'✓' if c['ok'] else '✕'} {c['label']}: {c['detail']}" for c in checklist
        )

        self.engine.set_activity(aid, "queue", "⏳ Очередь проверки…", max(0.0, prog - 0.05), task_id)
        verify_sys = (
            "Ты Главный ИИ-Мэр AI City. Проверь отчёт исполнителя по критериям и детерминированному чек-листу.\n"
            "Ответь строго в 2 короткие строки (не более 12 слов в каждой):\n"
            "ВЕРДИКТ: OK|FAIL — краткая причина\n"
            "УРОК: одно конкретное правило до 100 символов"
        )
        verify_user = (
            f"Задача: {title}\n"
            f"Критерии: {'; '.join(plan.get('criteria', []))}\n"
            f"Отчёт:\n{result_text[:3200]}\n\n"
            f"Чек-лист:\n{checklist_lines}\n"
            f"Источники: {', '.join(s['title'] for s in sources) or 'анализ кода'}"
        )
        llm_verdict = await self.engine.llm.complete(
            "mayor",
            verify_sys,
            verify_user,
            max_tokens=260,
            temperature=0.1,
            on_start=lambda a=aid, p=prog: self.engine.set_activity(a, "review", "🔎 Проверяет…", p, task_id),
        )

        parsed_ok: bool | None = None
        verdict_reason = ""
        lesson_insight = ""
        if llm_verdict:
            vm = re.search(
                r"ВЕРДИКТ:\s*(OK|FAIL)\s*(?:[—\-:]\s*)?([^\n]*)",
                llm_verdict,
                flags=re.IGNORECASE,
            )
            lm = re.search(r"УРОК:\s*([^\n]+)", llm_verdict, flags=re.IGNORECASE)
            if vm:
                parsed_ok = vm.group(1).strip().upper() == "OK"
                verdict_reason = (vm.group(2) or "").strip()[:240]
            if lm:
                lesson_insight = lm.group(1).strip()[:200]

        if parsed_ok is None:
            verdict_ok = checklist_passed(checklist)
            if not verdict_reason:
                failed_items = [c["label"] for c in checklist if not c["ok"]]
                verdict_reason = (
                    "Все проверки чек-листа пройдены."
                    if verdict_ok
                    else f"Нарушен чек-лист: {', '.join(failed_items)}"
                )
        else:
            verdict_ok = parsed_ok
            if not verdict_reason:
                verdict_reason = "Одобрено Главным ИИ-Мэром." if verdict_ok else "Отклонено на проверке."

        if not lesson_insight:
            _fb_v, lesson_insight = self.engine._fallback_lesson(
                department, task_id, recent_insights
            )

        rev_channel = "#разработка" if rev_ag.get("name") == "Страж-06" else "#академия"
        verdict_short = (verdict_reason or "").strip().replace("\n", " ")[:90]

        async with get_db() as db:
            await self.engine._post_message(
                db,
                rev_channel,
                f"{'✓' if verdict_ok else '✕'} Проверка «{title[:42]}»: {verdict_short}",
                agent_id=aid,
                sender_name=rev_ag.get("name", step_name),
                sender_role=rev_ag.get("role", ""),
            )
            await self.engine._post_message(
                db,
                dept_channel,
                f"Итог «{title[:40]}»: {'OK' if verdict_ok else 'FAIL'} — {verdict_short}",
                agent_id=None,
                sender_name="Главный ИИ-Мэр",
                sender_role="Supervisor",
                origin="mayor",
            )
            if aid is not None:
                await self.engine.award_agent_xp(db, aid, 15)
            await db.commit()

        return checklist, verdict_ok, verdict_reason, lesson_insight

    async def run(self, task_id: int) -> None:
        """Execute a full 5-step relay pipeline in background with short DB transactions."""
        acquired: set[int] = set()
        try:
            async with get_db() as db:
                t_row = await (await db.execute("SELECT * FROM tasks WHERE id = ?", (task_id,))).fetchone()
                if not t_row:
                    return
                task = dict(t_row)
                b_rows = await (await db.execute("SELECT id, name, color FROM buildings")).fetchall()
                b_by_id = {int(r["id"]): dict(r) for r in b_rows}
                b_by_name = {r["name"]: dict(r) for r in b_rows}

                if task.get("building_id") and int(task["building_id"]) in b_by_id:
                    department = b_by_id[int(task["building_id"])]["name"]
                else:
                    department = self.engine._infer_department_name(task["title"])
                    if department in b_by_name:
                        await db.execute(
                            "UPDATE tasks SET building_id = ? WHERE id = ?",
                            (b_by_name[department]["id"], task_id),
                        )

                assigned_agent = None
                if task.get("assigned_agent_id") is not None:
                    a_row = await (
                        await db.execute(
                            """
                            SELECT a.*, b.name AS building_name, b.color AS building_color
                            FROM agents a JOIN buildings b ON b.id = a.building_id
                            WHERE a.id = ?
                            """,
                            (task["assigned_agent_id"],),
                        )
                    ).fetchone()
                    if a_row:
                        assigned_agent = dict(a_row)

                chain = await self.build_chain(db, task["title"], department, assigned_agent)
                exec_step = next((s for s in chain if s["key"] == "execute"), None)
                if exec_step and exec_step["agent_id"] is not None and task.get("assigned_agent_id") is None:
                    await db.execute(
                        "UPDATE tasks SET assigned_agent_id = ? WHERE id = ?",
                        (exec_step["agent_id"], task_id),
                    )
                await db.execute(
                    "UPDATE tasks SET pipeline_json = ?, stage = 'plan', progress = 0.05 WHERE id = ?",
                    (json.dumps(chain, ensure_ascii=False), task_id),
                )

                chain_agent_ids = [s["agent_id"] for s in chain if s["agent_id"] is not None]
                agents_by_id: dict[int, dict[str, Any]] = {}
                if chain_agent_ids:
                    ph = ",".join("?" for _ in chain_agent_ids)
                    arows = await (
                        await db.execute(
                            f"""
                            SELECT a.*, b.name AS building_name, b.color AS building_color
                            FROM agents a JOIN buildings b ON b.id = a.building_id
                            WHERE a.id IN ({ph})
                            """,
                            chain_agent_ids,
                        )
                    ).fetchall()
                    agents_by_id = {int(r["id"]): dict(r) for r in arows}

                await db.commit()

            title = task["title"]
            origin = task.get("origin") or "city"
            dept_channel = self.engine.building_channel(department)
            is_code_audit = self.engine._is_code_audit_task(title, department)

            plan: dict[str, Any] = {}
            research_data: dict[str, Any] = {"sources": [], "context_text": "", "provider": "none"}
            audit_data: dict[str, Any] = {}
            sources: list[dict[str, str]] = []
            context_text = ""
            result_text = ""
            verdict_ok = True
            verdict_reason = ""
            lesson_insight = ""
            current_query = _extract_search_query(title)
            exec_info = (
                agents_by_id.get(int(exec_step["agent_id"]))
                if exec_step and exec_step["agent_id"]
                else {}
            )

            for idx, step in enumerate(chain):
                await self.engine.wait_unpaused()
                step_t0 = time.monotonic()
                step["status"] = "active"
                aid = step["agent_id"]
                base_prog = round(idx / len(chain), 2)

                async with get_db() as db:
                    await db.execute(
                        "UPDATE tasks SET stage = ?, progress = ?, pipeline_json = ? WHERE id = ?",
                        (step["key"], base_prog, json.dumps(chain, ensure_ascii=False), task_id),
                    )
                    if aid is not None:
                        await self.engine.acquire_agent(db, aid, "working")
                        acquired.add(aid)
                    await db.commit()

                if step["key"] == "plan":
                    plan = await self._step_plan(title, department, chain, is_code_audit)
                    current_query = (plan.get("search_query") or "").strip() or _extract_search_query(title)
                    async with get_db() as db:
                        plan_steps_txt = " · ".join(str(st)[:42] for st in plan.get("steps", [])[:2])
                        await self.engine._post_message(
                            db,
                            dept_channel,
                            f"План «{title[:45]}»: {plan_steps_txt}",
                            agent_id=None,
                            sender_name="Главный ИИ-Мэр",
                            sender_role="Supervisor",
                            origin="mayor",
                        )
                        await db.commit()

                elif step["key"] == "research":
                    ag = agents_by_id.get(aid, {})
                    research_data, sources, context_text = await self._step_research(
                        task_id,
                        aid,
                        ag,
                        step["agent_name"],
                        current_query,
                        fresh_hours=48,
                        max_sources=3,
                        prog=round((idx + 0.5) / len(chain), 2),
                    )

                elif step["key"] == "audit":
                    self.engine.set_activity(
                        aid, "coding", "⚡ Кодит…", round((idx + 0.5) / len(chain), 2), task_id
                    )
                    audit_data = await asyncio.to_thread(analyze_project_code)
                    context_text = json.dumps(audit_data, ensure_ascii=False)[:1800]
                    ag = agents_by_id.get(aid, {})
                    async with get_db() as db:
                        await self.engine._post_message(
                            db,
                            "#разработка",
                            audit_data.get("summary") or "Статический аудит кода выполнен.",
                            agent_id=aid,
                            sender_name=ag.get("name", step["agent_name"]),
                            sender_role=ag.get("role", ""),
                        )
                        await self.engine.award_agent_xp(db, aid, 10)
                        await db.commit()

                elif step["key"] == "execute":
                    ag = agents_by_id.get(aid, exec_info)
                    result_text = await self._step_execute(
                        task_id,
                        aid,
                        ag,
                        step["agent_name"],
                        title,
                        department,
                        dept_channel,
                        plan,
                        is_code_audit,
                        research_data,
                        audit_data,
                        context_text,
                        sources,
                        prog=round((idx + 0.65) / len(chain), 2),
                    )

                elif step["key"] == "review":
                    rev_ag = agents_by_id.get(aid, {})
                    _cl, verdict_ok, verdict_reason, lesson_insight = await self._step_review(
                        task_id,
                        aid,
                        rev_ag,
                        step["agent_name"],
                        title,
                        department,
                        dept_channel,
                        plan,
                        result_text,
                        context_text,
                        sources,
                        prog=round((idx + 0.75) / len(chain), 2),
                    )
                    step["note"] = "OK" if verdict_ok else "FAIL"

                    # 1x automatic re-search + rewrite + re-review when Athena-01/review rejects a news selection
                    if not is_code_audit and not verdict_ok:
                        res_step = next((s for s in chain if s["key"] == "research"), None)
                        exec_s = next((s for s in chain if s["key"] == "execute"), None)
                        if res_step and exec_s:
                            refined_query, refined_hours = _refine_search_query(
                                title, current_query, verdict_reason
                            )
                            async with get_db() as db:
                                await self.engine._post_message(
                                    db,
                                    "#академия",
                                    f"Повтор — авто-перепоиск (1/1): «{refined_query[:45]}» ({verdict_reason[:50]}).",
                                    agent_id=aid,
                                    sender_name=rev_ag.get("name", step["agent_name"]),
                                    sender_role=rev_ag.get("role", ""),
                                )
                                if aid is not None and aid in acquired:
                                    await self.engine.release_agent(db, aid)
                                    acquired.discard(aid)
                                await db.commit()

                            self.engine.emit_handoff(
                                task_id=task_id,
                                from_agent_id=aid,
                                to_agent_id=res_step["agent_id"],
                                from_building=step["building"],
                                to_building=res_step["building"],
                                label=f"Перепоиск ({refined_query[:22]})",
                                color=step.get("color") or "#2563eb",
                            )

                            # Retry 1: Research with refined keywords & freshness window
                            await self.engine.wait_unpaused()
                            r_aid = res_step["agent_id"]
                            r_ag = agents_by_id.get(r_aid, {})
                            if r_aid is not None:
                                async with get_db() as db:
                                    await self.engine.acquire_agent(db, r_aid, "working")
                                    acquired.add(r_aid)
                                    await db.commit()
                            research_data, sources, context_text = await self._step_research(
                                task_id,
                                r_aid,
                                r_ag,
                                res_step["agent_name"],
                                refined_query,
                                fresh_hours=refined_hours,
                                max_sources=4,
                                prog=0.48,
                            )
                            current_query = refined_query
                            if r_aid is not None and r_aid in acquired:
                                async with get_db() as db:
                                    await self.engine.release_agent(db, r_aid)
                                    acquired.discard(r_aid)
                                    await db.commit()
                            self.engine.finish_activity(r_aid, "✅ Готово")
                            self.engine.emit_handoff(
                                task_id=task_id,
                                from_agent_id=r_aid,
                                to_agent_id=exec_s["agent_id"],
                                from_building=res_step["building"],
                                to_building=exec_s["building"],
                                label="Новые факты → Исполнение",
                                color=res_step.get("color") or "#7c3aed",
                            )

                            # Retry 2: Execute with new facts + critic feedback
                            await self.engine.wait_unpaused()
                            e_aid = exec_s["agent_id"]
                            e_ag = agents_by_id.get(e_aid, exec_info)
                            if e_aid is not None:
                                async with get_db() as db:
                                    await self.engine.acquire_agent(db, e_aid, "working")
                                    acquired.add(e_aid)
                                    await db.commit()
                            result_text = await self._step_execute(
                                task_id,
                                e_aid,
                                e_ag,
                                exec_s["agent_name"],
                                title,
                                department,
                                dept_channel,
                                plan,
                                False,
                                research_data,
                                audit_data,
                                context_text,
                                sources,
                                prog=0.66,
                                retry_feedback=verdict_reason,
                            )
                            if e_aid is not None and e_aid in acquired:
                                async with get_db() as db:
                                    await self.engine.release_agent(db, e_aid)
                                    acquired.discard(e_aid)
                                    await db.commit()
                            self.engine.finish_activity(e_aid, "✅ Готово")
                            self.engine.emit_handoff(
                                task_id=task_id,
                                from_agent_id=e_aid,
                                to_agent_id=aid,
                                from_building=exec_s["building"],
                                to_building=step["building"],
                                label="Повторная проверка",
                                color=exec_s.get("color") or "#e11d48",
                            )

                            # Retry 3: Re-Review before recording & sending Telegram
                            await self.engine.wait_unpaused()
                            if aid is not None:
                                async with get_db() as db:
                                    await self.engine.acquire_agent(db, aid, "working")
                                    acquired.add(aid)
                                    await db.commit()
                            _cl, verdict_ok, verdict_reason, lesson_insight = await self._step_review(
                                task_id,
                                aid,
                                rev_ag,
                                step["agent_name"],
                                title,
                                department,
                                dept_channel,
                                plan,
                                result_text,
                                context_text,
                                sources,
                                prog=0.82,
                            )
                            step["note"] = "OK" if verdict_ok else "FAIL"

                elif step["key"] == "record":
                    rec_ag = agents_by_id.get(aid, {})
                    self.engine.set_activity(
                        aid, "learning", "📘 Фиксирует…", round((idx + 0.5) / len(chain), 2), task_id
                    )
                    exec_id = int(exec_step["agent_id"]) if exec_step and exec_step["agent_id"] else None
                    exec_name = exec_info.get("name") or (exec_step["agent_name"] if exec_step else "Агент")
                    exec_role = exec_info.get("role") or ""
                    lesson_source = "critic" if verdict_ok else "mistake"
                    tags = self.engine.make_tags(f"{title} {department}")

                    async with get_db() as db:
                        l_cur = await db.execute(
                            "INSERT INTO lessons (agent_id, insight, category, tags, source) VALUES (?, ?, ?, ?, ?)",
                            (aid, lesson_insight, department, tags, lesson_source),
                        )
                        lesson_id = int(l_cur.lastrowid)

                        etalon_kind = "good" if verdict_ok else "bad"
                        etalon_txt = (
                            result_text.strip()[:220]
                            if verdict_ok
                            else f"{result_text.strip()[:145]} (Ошибка: {verdict_reason[:60]})"[:220]
                        )
                        if etalon_txt:
                            await db.execute(
                                "INSERT INTO academy_etalons (category, kind, text) VALUES (?, ?, ?)",
                                (department, etalon_kind, etalon_txt),
                            )
                            await db.execute(
                                """
                                DELETE FROM academy_etalons
                                WHERE category = ? AND kind = ? AND id NOT IN (
                                    SELECT id FROM academy_etalons
                                    WHERE category = ? AND kind = ?
                                    ORDER BY id DESC LIMIT 6
                                )
                                """,
                                (department, etalon_kind, department, etalon_kind),
                            )

                        if not verdict_ok and exec_id is not None:
                            case_txt = f"{title}\nИтог: {result_text[:500]}\nПричина: {verdict_reason}"
                            await self.engine.academy.enqueue_for_mistake(
                                db, exec_id, lesson_id, case_text=case_txt, sources=sources
                            )

                        leveled_up = False
                        new_level = 1
                        new_xp = 0
                        if exec_id is not None:
                            xp_delta = 35 if verdict_ok else 10
                            leveled_up, new_level, new_xp = await self.engine.award_agent_xp(
                                db, exec_id, xp_delta, inc_tasks=True
                            )

                        await self.engine.award_agent_xp(db, aid, 5)

                        final_result = f"{result_text}\n[Вердикт {'OK' if verdict_ok else 'FAIL'}]: {verdict_reason}".strip()
                        if re.search(
                            r"сохрани\s+(?:в\s+файл|отч[её]т)|на\s+рабочий\s+стол|в\s+папку",
                            title,
                            re.I,
                        ):
                            saved = await self.engine.naoki_bridge.save_report(
                                f"report_{task_id}.md",
                                f"# {title}\n\n{final_result}\n",
                            )
                            if saved.get("ok"):
                                final_result += f"\n📁 Сохранено в Наоки-папку: {saved['path']}"

                        step["status"] = "done"
                        await db.execute(
                            """
                            UPDATE tasks
                            SET status = 'done', result = ?, verdict = ?, progress = 1.0, stage = 'done',
                                pipeline_json = ?, finished_at = datetime('now')
                            WHERE id = ?
                            """,
                            (
                                final_result,
                                "ok" if verdict_ok else "fail",
                                json.dumps(chain, ensure_ascii=False),
                                task_id,
                            ),
                        )

                        rec_msg = f"Правило ({department}): «{lesson_insight[:80]}»."
                        if not verdict_ok:
                            rec_msg += f" → {exec_name} в Академию."
                        await self.engine._post_message(
                            db,
                            "#академия",
                            rec_msg,
                            agent_id=aid,
                            sender_name=rec_ag.get("name", step["agent_name"]),
                            sender_role=rec_ag.get("role", ""),
                        )

                        if leveled_up and exec_id is not None:
                            await self.engine._post_message(
                                db,
                                dept_channel,
                                f"Повышение! Достиг уровня Lv.{new_level} ({new_xp} XP) за выполнение командных эстафет.",
                                agent_id=exec_id,
                                sender_name=exec_name,
                                sender_role=exec_role,
                            )

                        await db.commit()

                    self.engine.add_log(
                        "done",
                        f"{exec_name} завершил «{title}» ({'OK' if verdict_ok else 'FAIL'}, Lv.{new_level}).",
                        agent=exec_name,
                        building=department,
                    )

                    if origin == "digest":
                        asyncio.create_task(
                            self.engine.integrations.notify_digest(title, result_text or final_result, sources)
                        )
                    else:
                        asyncio.create_task(
                            self.engine.integrations.notify_mission_done(
                                exec_name, department, title, result_text or final_result, sources
                            )
                        )

                step["status"] = "done"
                done_prog = round((idx + 1) / len(chain), 2)
                async with get_db() as db:
                    await db.execute(
                        "UPDATE tasks SET progress = ?, pipeline_json = ? WHERE id = ?",
                        (done_prog, json.dumps(chain, ensure_ascii=False), task_id),
                    )
                    if aid is not None and aid in acquired:
                        await self.engine.release_agent(db, aid)
                        acquired.discard(aid)
                    await db.commit()

                if aid is not None:
                    self.engine.finish_activity(aid, "✅ Готово")

                if idx + 1 < len(chain):
                    nxt = chain[idx + 1]
                    self.engine.emit_handoff(
                        task_id=task_id,
                        from_agent_id=aid,
                        to_agent_id=nxt["agent_id"],
                        from_building=step["building"],
                        to_building=nxt["building"],
                        label=f"{step['label']} → {nxt['label']}",
                        color=step.get("color") or "#f5c542",
                    )

                await self.engine.dwell(step_t0, base=2.5)

        except asyncio.CancelledError:
            raise
        except Exception as exc:
            logger.exception("Pipeline task %s failed: %s", task_id, exc)
            try:
                async with get_db() as db:
                    await db.execute(
                        """
                        UPDATE tasks
                        SET status = 'done', verdict = 'error', progress = 1.0, stage = 'done',
                            result = ?, finished_at = datetime('now')
                        WHERE id = ?
                        """,
                        (f"Сбой эстафеты: {exc}", task_id),
                    )
                    for aid in list(acquired):
                        await self.engine.release_agent(db, aid)
                        self.engine.clear_activity(aid)
                    acquired.clear()
                    await db.commit()
            except Exception:
                logger.exception("Failed to mark pipeline %s as error", task_id)
            self.engine.add_log("system", f"Сбой эстафеты задачи #{task_id}: {exc}")
        finally:
            if acquired:
                try:
                    async with get_db() as db:
                        for aid in list(acquired):
                            await self.engine.release_agent(db, aid)
                            self.engine.clear_activity(aid)
                        await db.commit()
                except Exception:
                    pass

    async def _step_plan(
        self,
        title: str,
        department: str,
        chain: list[dict[str, Any]],
        is_code_audit: bool,
    ) -> dict[str, Any]:
        norm_key = (re.sub(r"\s+", " ", title.strip().lower()), department)
        now_m = time.monotonic()
        cached = self._plan_cache.get(norm_key)
        if cached and (now_m - cached[0]) < _PLAN_CACHE_TTL_S:
            return dict(cached[1])

        async with get_db() as db:
            lessons = await self.engine._load_relevant_lessons(db, title, department, limit=3)

        chain_desc = ", ".join(f"{s['agent_name']} ({s['label']})" for s in chain[1:])
        rules_desc = "\n".join(f"- {l['insight']}" for l in lessons) or "- Проверять факты и ссылки."

        sys_p = (
            "Ты Главный ИИ-Мэр AI City Paris. Составь короткий план эстафеты для команды.\n"
            "Ответь строго JSON без markdown:\n"
            '{"goal": "суть задачи", "search_query": "2-5 ключевых слов темы без командных глаголов или пустая строка", '
            '"steps": ["шаг 1", "шаг 2", "шаг 3"], "criteria": ["критерий 1", "критерий 2"]}'
        )
        usr_p = (
            f"Задача: {title}\n"
            f"Квартал: {department}\n"
            f"Цепочка: {chain_desc}\n"
            f"Правила:\n{rules_desc}"
        )

        raw = await self.engine.llm.complete("mayor", sys_p, usr_p, max_tokens=300, temperature=0.2)
        parsed = extract_json_object(raw)

        raw_q = str((parsed or {}).get("search_query") or title)
        plan = {
            "goal": str((parsed or {}).get("goal") or title)[:200],
            "search_query": "" if is_code_audit else _extract_search_query(raw_q)[:120],
            "steps": (
                [str(s)[:120] for s in parsed["steps"][:4]]
                if parsed and isinstance(parsed.get("steps"), list) and parsed["steps"]
                else [s["label"] for s in chain[1:]]
            ),
            "criteria": (
                [str(c)[:120] for c in parsed["criteria"][:3]]
                if parsed and isinstance(parsed.get("criteria"), list) and parsed["criteria"]
                else [
                    "Факты подтверждены ссылками",
                    "Нет выдуманных цифр",
                    "Соблюдены правила квартала",
                ]
            ),
        }
        self._plan_cache[norm_key] = (now_m, plan)
        return dict(plan)

    async def active_pipelines_state(self, db: aiosqlite.Connection) -> list[dict[str, Any]]:
        """Serialize currently running relay pipelines for /api/state."""
        b_rows = await (await db.execute("SELECT id, name FROM buildings")).fetchall()
        b_by_id = {int(r["id"]): r["name"] for r in b_rows}

        rows = await (
            await db.execute(
                """
                SELECT id, title, stage, progress, pipeline_json, building_id
                FROM tasks
                WHERE status = 'in_progress'
                ORDER BY id ASC
                """
            )
        ).fetchall()

        result: list[dict[str, Any]] = []
        for r in rows:
            try:
                raw_steps = json.loads(r["pipeline_json"] or "[]")
            except Exception:
                raw_steps = []
            dept = (
                b_by_id.get(int(r["building_id"]))
                if r["building_id"] and int(r["building_id"]) in b_by_id
                else self.engine._infer_department_name(r["title"])
            )
            result.append(
                {
                    "task_id": int(r["id"]),
                    "title": r["title"],
                    "department": dept,
                    "stage": r["stage"] or "",
                    "progress": float(r["progress"] or 0.0),
                    "steps": [
                        {
                            "key": s.get("key", ""),
                            "label": s.get("label", ""),
                            "agent_id": s.get("agent_id"),
                            "agent_name": s.get("agent_name", ""),
                            "building": s.get("building", ""),
                            "status": s.get("status", "pending"),
                        }
                        for s in raw_steps
                        if isinstance(s, dict)
                    ],
                }
            )
        return result
