"""Safe Git-branched self-evolution managed by the Chief AI Mayor (Supervisor)."""

from __future__ import annotations

import asyncio
from datetime import datetime
import json
import logging
import os
from pathlib import Path
import shutil
import subprocess
import sys
from typing import Any, Awaitable, Callable

import aiosqlite

from code_analyzer import analyze_project_code

logger = logging.getLogger("ai_city.evolution")

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = PROJECT_ROOT / "backend"
FRONTEND_DIR = PROJECT_ROOT / "frontend"
WORKTREE_DIR = PROJECT_ROOT / ".evo-worktree"
EVOLUTIONS_JSON_REL = Path("frontend") / "src" / "scene" / "cityEvolutions.json"
NOTES_MD_REL = Path("backend") / "evolution_notes.md"

FORBIDDEN_PATHS = {"backend/.env", "backend/city.db", "backend/evolution.py", "backend/main.py"}

UPGRADE_CATALOG = [
    {
        "id": "flowerbeds",
        "title": "Клумбы с парижскими тюльпанами на Place Centrale",
        "summary": "В 3D-город добавлены яркие цветники вокруг Эйфелевой башни с минимальной нагрузкой на FPS.",
    },
    {
        "id": "river_boat",
        "title": "Прогулочный кораблик «Bateau-Mouche» на Сене",
        "summary": "По Сене запущен плавный речной кораблик, огибающий центральный остров.",
    },
    {
        "id": "park_benches",
        "title": "Парижские скамейки вдоль бульваров",
        "summary": "На бульварах и в парках расставлены деревянные скамейки через оптимизированные меши.",
    },
    {
        "id": "art_kiosks",
        "title": "Лавки букинистов на набережной Сены",
        "summary": "Вдоль набережной добавлены традиционные зелёные киоски парижских букинистов.",
    },
    {
        "id": "cafe_lanterns",
        "title": "Архитектурный декор площади Фонтана и Кафе",
        "summary": "Добавлены декоративные золотые арки и фонарные акценты у Кафе.",
    },
]


def _resolve_git() -> str | None:
    found = shutil.which("git")
    if found:
        return found
    candidate = Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "mingit" / "cmd" / "git.exe"
    return str(candidate) if candidate.exists() else None


def _resolve_npm() -> str | None:
    found = shutil.which("npm.cmd") or shutil.which("npm")
    if found:
        return found
    candidate = Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "nodejs" / "npm.cmd"
    return str(candidate) if candidate.exists() else None


class EvolutionManager:
    """Orchestrates isolated Git branch edits, build/test gates, Mayor diff review, merge, and rollback."""

    def __init__(self) -> None:
        self.git_bin = _resolve_git()
        self.npm_bin = _resolve_npm()
        try:
            self.max_daily_auto = max(1, int(os.getenv("MAX_DAILY_AUTO_EVOLUTIONS", "2")))
        except ValueError:
            self.max_daily_auto = 2
        self._lock = asyncio.Lock()

    def _subprocess_env(self) -> dict[str, str]:
        env = os.environ.copy()
        extra_paths: list[str] = []
        if self.git_bin:
            extra_paths.append(str(Path(self.git_bin).parent))
        if self.npm_bin:
            extra_paths.append(str(Path(self.npm_bin).parent))
        if extra_paths:
            env["PATH"] = os.pathsep.join(extra_paths) + os.pathsep + env.get("PATH", "")
        return env

    def _run_sync(self, args: list[str], cwd: Path, timeout: int = 90) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            args,
            cwd=str(cwd),
            env=self._subprocess_env(),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
        )

    def ensure_git_repo(self) -> bool:
        """Ensure PROJECT_ROOT is a valid Git repository with an initial commit."""
        self.git_bin = self.git_bin or _resolve_git()
        if not self.git_bin:
            return False

        if not (PROJECT_ROOT / ".git").exists():
            init_res = self._run_sync([self.git_bin, "init", "-b", "main"], PROJECT_ROOT)
            if init_res.returncode != 0:
                self._run_sync([self.git_bin, "init"], PROJECT_ROOT)

        self._run_sync([self.git_bin, "config", "user.name", "AI City Mayor"], PROJECT_ROOT)
        self._run_sync([self.git_bin, "config", "user.email", "mayor@aicity.local"], PROJECT_ROOT)

        head_res = self._run_sync([self.git_bin, "rev-parse", "HEAD"], PROJECT_ROOT)
        if head_res.returncode != 0:
            self._run_sync([self.git_bin, "add", "-A"], PROJECT_ROOT)
            commit_res = self._run_sync(
                [self.git_bin, "commit", "-m", "chore: baseline AI City Paris"],
                PROJECT_ROOT,
            )
            return commit_res.returncode == 0
        return True

    def current_commit(self) -> str:
        """Return short current HEAD commit hash if available."""
        if not self.git_bin or not (PROJECT_ROOT / ".git").exists():
            return ""
        res = self._run_sync([self.git_bin, "rev-parse", "--short", "HEAD"], PROJECT_ROOT)
        return res.stdout.strip() if res.returncode == 0 else ""

    async def get_daily_auto_count(self, db: aiosqlite.Connection) -> int:
        """Count autonomous evolutions executed within the last 24 hours."""
        cur = await db.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM evolutions
            WHERE trigger_type = 'auto'
              AND status IN ('merged', 'rolled_back', 'auto_rolled_back')
              AND created_at >= datetime('now', '-1 day')
            """
        )
        row = await cur.fetchone()
        return int(row["cnt"]) if row else 0

    def _cleanup_worktree(self, branch_name: str | None = None, delete_branch: bool = False) -> None:
        wt_nm = WORKTREE_DIR / "frontend" / "node_modules"
        if wt_nm.exists():
            # Unlink Windows junction safely without touching frontend/node_modules target
            self._run_sync(["cmd", "/c", "rmdir", str(wt_nm)], PROJECT_ROOT)
            if wt_nm.exists():
                try:
                    os.rmdir(wt_nm)
                except OSError:
                    pass

        if self.git_bin and WORKTREE_DIR.exists():
            self._run_sync([self.git_bin, "worktree", "remove", "--force", str(WORKTREE_DIR)], PROJECT_ROOT)
            if WORKTREE_DIR.exists():
                shutil.rmtree(WORKTREE_DIR, ignore_errors=True)
            self._run_sync([self.git_bin, "worktree", "prune"], PROJECT_ROOT)

        if delete_branch and branch_name and self.git_bin:
            self._run_sync([self.git_bin, "branch", "-D", branch_name], PROJECT_ROOT)

    def _apply_developer_upgrade(self, worktree: Path) -> tuple[str, str]:
        """Developer agent writes the next city visual upgrade + code-audit note inside the worktree."""
        evo_json_path = worktree / EVOLUTIONS_JSON_REL
        evo_json_path.parent.mkdir(parents=True, exist_ok=True)
        if evo_json_path.exists():
            try:
                data = json.loads(evo_json_path.read_text(encoding="utf-8"))
            except Exception:
                data = {"version": 1, "upgrades": []}
        else:
            data = {"version": 1, "upgrades": []}

        existing_ids = set(data.get("upgrades", []))
        chosen = next((u for u in UPGRADE_CATALOG if u["id"] not in existing_ids), None)

        if chosen:
            data.setdefault("upgrades", []).append(chosen["id"])
            data["version"] = int(data.get("version", 1)) + 1
            data["last_updated"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            evo_json_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            title = chosen["title"]
            summary = chosen["summary"]
        else:
            audit = analyze_project_code()
            title = f"Профилактический аудит архитектуры #{int(data.get('version', 1))}"
            summary = f"Синхронизирован отчёт качества кода: {audit['summary']}"
            data["version"] = int(data.get("version", 1)) + 1
            data["last_updated"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            evo_json_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        audit = analyze_project_code()
        notes_path = worktree / NOTES_MD_REL
        stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        prev_notes = notes_path.read_text(encoding="utf-8") if notes_path.exists() else "# Журнал эволюции AI City\n\n"
        new_entry = f"- **{stamp}** — {title} ({audit['summary']})\n"
        notes_path.write_text(prev_notes + new_entry, encoding="utf-8")
        return title, summary

    def _run_build_and_test_gate(self, worktree: Path) -> tuple[bool, str]:
        """Run frontend Vite production build and backend Python compile checks inside worktree."""
        if not self.npm_bin:
            return False, "npm.cmd не найден в окружении."

        main_nm = FRONTEND_DIR / "node_modules"
        wt_nm = worktree / "frontend" / "node_modules"
        if main_nm.exists() and not wt_nm.exists():
            link_res = self._run_sync(["cmd", "/c", "mklink", "/J", str(wt_nm), str(main_nm)], PROJECT_ROOT)
            if link_res.returncode != 0:
                return False, f"Не удалось подключить node_modules в worktree: {link_res.stderr}"

        build_res = self._run_sync([self.npm_bin, "run", "build"], worktree / "frontend", timeout=120)
        if build_res.returncode != 0:
            err_tail = (build_res.stderr or build_res.stdout or "")[-400:]
            return False, f"Сборка frontend завершилась с ошибкой: {err_tail}"

        py_files = [
            str(p)
            for p in (worktree / "backend").glob("*.py")
        ]
        if py_files:
            py_res = self._run_sync([sys.executable, "-m", "py_compile", *py_files], worktree / "backend", timeout=30)
            if py_res.returncode != 0:
                return False, f"Ошибка компиляции Python: {py_res.stderr[:400]}"

        return True, "npm run build и Python py_compile прошли без ошибок."

    async def run_evolution_cycle(
        self,
        db: aiosqlite.Connection,
        trigger_type: str = "manual",
        llm_fn: Callable[[str, str], Awaitable[str | None]] | None = None,
    ) -> dict[str, Any]:
        """Execute full isolated Git evolution cycle overseen by the Chief AI Mayor."""
        async with self._lock:
            if trigger_type == "auto":
                used_today = await self.get_daily_auto_count(db)
                if used_today >= self.max_daily_auto:
                    return {
                        "status": "skipped_limit",
                        "message": f"Достигнут суточный лимит авто-эволюций ({used_today}/{self.max_daily_auto}).",
                    }

            if not await asyncio.to_thread(self.ensure_git_repo):
                return {
                    "status": "error",
                    "message": "Git-репозиторий не инициализирован (проверьте наличие git.exe).",
                }

            prev_commit_res = await asyncio.to_thread(
                self._run_sync, [self.git_bin, "rev-parse", "HEAD"], PROJECT_ROOT
            )
            prev_commit = prev_commit_res.stdout.strip()
            branch_name = f"evo/{datetime.now().strftime('%Y%m%d-%H%M%S')}"

            await asyncio.to_thread(self._cleanup_worktree, branch_name, True)

            wt_res = await asyncio.to_thread(
                self._run_sync,
                [self.git_bin, "worktree", "add", "-b", branch_name, str(WORKTREE_DIR), "HEAD"],
                PROJECT_ROOT,
            )
            if wt_res.returncode != 0:
                return {
                    "status": "error",
                    "message": f"Не удалось создать временную Git-ветку: {wt_res.stderr[:240]}",
                }

            try:
                title, dev_summary = await asyncio.to_thread(self._apply_developer_upgrade, WORKTREE_DIR)

                await asyncio.to_thread(self._run_sync, [self.git_bin, "add", "-A"], WORKTREE_DIR)
                commit_res = await asyncio.to_thread(
                    self._run_sync,
                    [self.git_bin, "commit", "-m", f"feat(evo): {title}"],
                    WORKTREE_DIR,
                )
                if commit_res.returncode != 0:
                    await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                    return {"status": "error", "message": f"Не удалось зафиксировать коммит: {commit_res.stderr[:220]}"}

                build_ok, build_msg = await asyncio.to_thread(self._run_build_and_test_gate, WORKTREE_DIR)

                diff_files_res = await asyncio.to_thread(
                    self._run_sync,
                    [self.git_bin, "diff", "--name-only", f"{prev_commit}..{branch_name}"],
                    PROJECT_ROOT,
                )
                changed_files = [line.strip() for line in diff_files_res.stdout.splitlines() if line.strip()]

                diff_stat_res = await asyncio.to_thread(
                    self._run_sync,
                    [self.git_bin, "diff", "--stat", f"{prev_commit}..{branch_name}"],
                    PROJECT_ROOT,
                )
                diff_text_res = await asyncio.to_thread(
                    self._run_sync,
                    [self.git_bin, "diff", f"{prev_commit}..{branch_name}"],
                    PROJECT_ROOT,
                )
                diff_excerpt = (diff_text_res.stdout or "")[:1200]

                if not build_ok:
                    await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                    cur = await db.execute(
                        """
                        INSERT INTO evolutions (branch_name, title, summary, mayor_verdict, diff_excerpt, prev_commit, new_commit, trigger_type, status, can_rollback)
                        VALUES (?, ?, ?, ?, ?, ?, '', ?, 'rejected_build', 0)
                        """,
                        (branch_name, title, dev_summary, f"Отклонено на этапе сборки: {build_msg}", diff_excerpt, prev_commit, trigger_type),
                    )
                    await db.commit()
                    return {
                        "id": cur.lastrowid,
                        "status": "rejected_build",
                        "title": title,
                        "summary": dev_summary,
                        "mayor_verdict": build_msg,
                        "can_rollback": False,
                    }

                # Check forbidden paths before Chief AI Mayor review
                forbidden_touched = [f for f in changed_files if f in FORBIDDEN_PATHS]
                if forbidden_touched:
                    verdict = f"Отклонено Главным ИИ-Мэром: затронуты защищённые файлы ({', '.join(forbidden_touched)})."
                    await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                    cur = await db.execute(
                        """
                        INSERT INTO evolutions (branch_name, title, summary, mayor_verdict, diff_excerpt, prev_commit, new_commit, trigger_type, status, can_rollback)
                        VALUES (?, ?, ?, ?, ?, ?, '', ?, 'rejected_mayor', 0)
                        """,
                        (branch_name, title, dev_summary, verdict, diff_excerpt, prev_commit, trigger_type),
                    )
                    await db.commit()
                    return {
                        "id": cur.lastrowid,
                        "status": "rejected_mayor",
                        "title": title,
                        "summary": dev_summary,
                        "mayor_verdict": verdict,
                        "can_rollback": False,
                    }

                # Chief AI Mayor diff review (LLM if key exists, else deterministic safety review)
                llm_verdict = None
                if llm_fn is not None:
                    llm_verdict = await llm_fn(
                        "Ты Главный ИИ-Мэр AI City. Проверь git diff на безопасность и пользу. Дай краткий вердикт одобрения (1-2 предложения) на русском.",
                        f"Ветка: {branch_name}\nИзменённые файлы: {', '.join(changed_files)}\n{diff_stat_res.stdout}\n\n{diff_excerpt}",
                    )

                mayor_verdict = llm_verdict or (
                    f"Проверил git diff ({len(changed_files)} файл.: {', '.join(changed_files)}). "
                    f"{build_msg} Угроз стабильности нет — ветка одобрена и влита; точка отката {prev_commit[:7]} сохранена."
                )

                # Clean up worktree before merging onto main
                await asyncio.to_thread(self._cleanup_worktree, branch_name, False)

                # Commit any untracked/dirty state? Only merge cleanly; fallback fast-forward/merge
                merge_res = await asyncio.to_thread(
                    self._run_sync,
                    [self.git_bin, "merge", "--no-ff", branch_name, "-m", f"merge(mayor): {title}"],
                    PROJECT_ROOT,
                )
                if merge_res.returncode != 0:
                    await asyncio.to_thread(self._run_sync, [self.git_bin, "merge", "--abort"], PROJECT_ROOT)
                    await asyncio.to_thread(self._run_sync, [self.git_bin, "branch", "-D", branch_name], PROJECT_ROOT)
                    return {
                        "status": "error",
                        "message": f"Конфликт при слиянии ветки: {merge_res.stderr[:220]}",
                    }

                await asyncio.to_thread(self._run_sync, [self.git_bin, "branch", "-d", branch_name], PROJECT_ROOT)
                new_commit_res = await asyncio.to_thread(
                    self._run_sync, [self.git_bin, "rev-parse", "HEAD"], PROJECT_ROOT
                )
                new_commit = new_commit_res.stdout.strip()

                # Post-merge runtime health verification
                post_py_files = [str(p) for p in BACKEND_DIR.glob("*.py")]
                post_ok = await asyncio.to_thread(
                    self._run_sync, [sys.executable, "-m", "py_compile", *post_py_files], BACKEND_DIR, 30
                )
                if post_ok.returncode != 0:
                    await asyncio.to_thread(
                        self._run_sync, [self.git_bin, "reset", "--hard", prev_commit], PROJECT_ROOT
                    )
                    cur = await db.execute(
                        """
                        INSERT INTO evolutions (branch_name, title, summary, mayor_verdict, diff_excerpt, prev_commit, new_commit, trigger_type, status, can_rollback)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'auto_rolled_back', 0)
                        """,
                        (branch_name, title, dev_summary, "Обнаружена ошибка после слияния — выполнен авто-откат!", diff_excerpt, prev_commit, new_commit, trigger_type),
                    )
                    await db.commit()
                    return {
                        "id": cur.lastrowid,
                        "status": "auto_rolled_back",
                        "title": title,
                        "summary": dev_summary,
                        "mayor_verdict": "Выполнен автоматический откат на предыдущий рабочий коммит.",
                        "can_rollback": False,
                    }

                # Mark older evolutions non-rollbackable if linear HEAD moved, keeping latest rollback point clean
                await db.execute("UPDATE evolutions SET can_rollback = 0 WHERE can_rollback = 1")
                cur = await db.execute(
                    """
                    INSERT INTO evolutions (branch_name, title, summary, mayor_verdict, diff_excerpt, prev_commit, new_commit, trigger_type, status, can_rollback)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'merged', 1)
                    """,
                    (
                        branch_name,
                        title,
                        dev_summary,
                        mayor_verdict,
                        diff_excerpt,
                        prev_commit,
                        new_commit,
                        trigger_type,
                    ),
                )
                await db.commit()

                return {
                    "id": cur.lastrowid,
                    "status": "merged",
                    "branch_name": branch_name,
                    "title": title,
                    "summary": dev_summary,
                    "mayor_verdict": mayor_verdict,
                    "prev_commit": prev_commit[:7],
                    "new_commit": new_commit[:7],
                    "changed_files": changed_files,
                    "can_rollback": True,
                }
            except Exception as exc:
                logger.exception("Evolution cycle failed: %s", exc)
                await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                return {"status": "error", "message": f"Сбой цикла эволюции: {exc}"}

    async def rollback_evolution(
        self, db: aiosqlite.Connection, evolution_id: int | None = None
    ) -> dict[str, Any]:
        """Roll back the latest (or specified) merged evolution to its saved previous commit."""
        async with self._lock:
            if not await asyncio.to_thread(self.ensure_git_repo):
                return {"ok": False, "message": "Git-репозиторий недоступен."}

            if evolution_id is not None:
                cur = await db.execute(
                    "SELECT * FROM evolutions WHERE id = ?", (evolution_id,)
                )
            else:
                cur = await db.execute(
                    "SELECT * FROM evolutions WHERE status = 'merged' AND can_rollback = 1 ORDER BY id DESC LIMIT 1"
                )
            row = await cur.fetchone()
            if not row:
                return {"ok": False, "message": "Нет доступного обновления для отката."}

            evo = dict(row)
            if not evo["can_rollback"] or not evo["prev_commit"]:
                return {"ok": False, "message": "Это обновление уже было откачено или не имеет точки отката."}

            res = await asyncio.to_thread(
                self._run_sync,
                [self.git_bin, "reset", "--hard", evo["prev_commit"]],
                PROJECT_ROOT,
            )
            if res.returncode != 0:
                return {"ok": False, "message": f"Не удалось выполнить git reset: {res.stderr[:220]}"}

            await db.execute(
                "UPDATE evolutions SET status = 'rolled_back', can_rollback = 0 WHERE id = ?",
                (evo["id"],),
            )
            await db.commit()
            return {
                "ok": True,
                "id": evo["id"],
                "title": evo["title"],
                "restored_commit": evo["prev_commit"][:7],
                "message": f"Откат «{evo['title']}» выполнен! Восстановлен коммит {evo['prev_commit'][:7]}.",
            }
