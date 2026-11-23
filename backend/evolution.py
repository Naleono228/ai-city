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

from code_analyzer import analyze_project_code, security_scan_text
from llm_client import extract_json_object

logger = logging.getLogger("ai_city.evolution")

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = PROJECT_ROOT / "backend"
FRONTEND_DIR = PROJECT_ROOT / "frontend"
WORKTREE_DIR = PROJECT_ROOT / ".evo-worktree"
EVOLUTIONS_JSON_REL = Path("frontend") / "src" / "scene" / "cityEvolutions.json"
NOTES_MD_REL = Path("backend") / "evolution_notes.md"

FORBIDDEN_PATHS = {
    "backend/.env",
    "backend/city.db",
    "backend/evolution.py",
    "backend/main.py",
    "backend/integrations.py",
    "backend/llm_client.py",
    "frontend/src/scene/cityevolutions.json",
}


def _is_path_forbidden(rel_path: str) -> bool:
    """Validate that a relative path stays strictly inside the project and avoids sensitive/core files."""
    norm = rel_path.replace("\\", "/").strip().lstrip("./")
    if not norm or norm.startswith("/") or ".." in Path(norm).parts:
        return True
    low = norm.lower()
    if low in FORBIDDEN_PATHS:
        return True
    if low.startswith(".git/") or "/.git/" in low:
        return True
    if low.startswith("node_modules/") or "/node_modules/" in low:
        return True
    if low.endswith(".env") or "/.env" in low or ".env." in low:
        return True
    if low.endswith(".db") or low.endswith(".sqlite") or low.endswith(".sqlite3"):
        return True
    return False


_FILE_KEYWORD_HINTS: dict[str, tuple[str, ...]] = {
    "frontend/src/index.css": (
        "css",
        "стил",
        "цвет",
        "шрифт",
        "кнопк",
        "панел",
        "чат",
        "мобил",
        "тень",
        "прозрач",
        "отступ",
        "размер",
    ),
    "frontend/src/components/TopControlBar.jsx": (
        "шапк",
        "верх",
        "панел",
        "кнопк",
        "счетчик",
        "правил",
        "эволюц",
        "модел",
        "статус",
        "пауза",
        "скорост",
    ),
    "frontend/src/components/MessengerPanel.jsx": (
        "чат",
        "мессенджер",
        "сообщ",
        "канал",
        "ссылк",
        "tg",
    ),
    "frontend/src/components/CityScene.jsx": (
        "сцен",
        "небо",
        "фон",
        "туман",
        "свет",
        "солнц",
        "освещ",
        "3d",
    ),
    "frontend/src/components/CameraController.jsx": (
        "камер",
        "зум",
        "приближ",
        "вращ",
        "обзор",
        "тач",
        "палец",
        "облачк",
    ),
    "frontend/src/components/ParisEnvironment.jsx": (
        "город",
        "парк",
        "дерев",
        "сена",
        "рек",
        "мост",
        "фонар",
        "бульвар",
        "клумб",
        "лавоч",
        "скам",
        "корабл",
    ),
    "frontend/src/components/EiffelTower.jsx": ("эйфел", "башн", "площад", "монумент"),
    "frontend/src/components/HaussmannBuilding.jsx": ("здан", "дом", "крыш", "окн", "вывеск", "кафе", "академ"),
    "frontend/src/components/AgentFigures.jsx": ("агент", "человеч", "фигур", "персонаж", "ходьб", "анимац"),
    "frontend/src/App.jsx": ("интерфейс", "прилож", "вкладк", "ошибк", "тост"),
    "backend/engine.py": ("движ", "задач", "цикл", "критик", "урок", "кафе", "мэр", "модел", "бот"),
    "backend/database.py": ("баз", "таблиц", "sql", "памят", "сид", "правил"),
}


def select_candidate_files(worktree: Path, instruction: str, max_files: int = 3) -> list[Path]:
    """Select the top 2-3 safe editable files relevant to the user's /fix instruction."""
    candidates: list[Path] = []
    fe_src = worktree / "frontend" / "src"
    if fe_src.exists():
        for ext in ("*.js", "*.jsx", "*.css", "*.json"):
            for p in fe_src.rglob(ext):
                rel = p.relative_to(worktree).as_posix()
                if not _is_path_forbidden(rel):
                    candidates.append(Path(rel))
    be_dir = worktree / "backend"
    if be_dir.exists():
        for p in be_dir.glob("*.py"):
            rel = p.relative_to(worktree).as_posix()
            if not _is_path_forbidden(rel):
                candidates.append(Path(rel))

    low = instruction.lower()
    scored: list[tuple[int, str, Path]] = []
    for rel_path in candidates:
        rel_str = rel_path.as_posix()
        score = 0
        if rel_path.name.lower() in low or rel_str.lower() in low:
            score += 20
        for kw in _FILE_KEYWORD_HINTS.get(rel_str, ()):
            if kw in low:
                score += 4
        if rel_str.startswith("frontend/src/"):
            score += 1
        scored.append((score, rel_str, rel_path))

    scored.sort(key=lambda item: (-item[0], item[1]))
    chosen = [item[2] for item in scored[:max_files] if item[0] > 1]
    if chosen:
        return chosen

    defaults = [
        Path("backend/web_tools.py"),
        Path("backend/pipeline.py"),
        Path("backend/quality.py"),
    ]
    return [d for d in defaults if (worktree / d).exists()][:max_files]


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

    async def _collect_practical_issues(self, db: aiosqlite.Connection) -> str:
        """Gather real agent mistakes, user corrections, and failed tasks from city.db."""
        parts: list[str] = []
        l_rows = await (
            await db.execute(
                """
                SELECT category, source, insight
                FROM lessons
                WHERE source IN ('mistake', 'user_correction')
                ORDER BY id DESC LIMIT 6
                """
            )
        ).fetchall()
        for r in l_rows:
            parts.append(f"[{r['source']}/{r['category'] or 'Общее'}] {r['insight']}")

        f_rows = await (
            await db.execute(
                """
                SELECT title, verdict, substr(COALESCE(result, ''), 1, 140) AS excerpt
                FROM tasks
                WHERE verdict = 'fail'
                ORDER BY id DESC LIMIT 5
                """
            )
        ).fetchall()
        for r in f_rows:
            parts.append(f"[failed task] {r['title']}: {r['excerpt']}")

        return "\n".join(parts) or "Явных ошибок в БД нет — проверь качество поиска, чек-листов и оптимизацию кода."

    def _run_build_and_test_gate(self, worktree: Path) -> tuple[bool, str]:
        """Run frontend Vite production build and backend Python compile checks inside worktree."""
        if not self.npm_bin:
            return False, "Конвейер-31: npm.cmd не найден в окружении."

        main_nm = FRONTEND_DIR / "node_modules"
        wt_nm = worktree / "frontend" / "node_modules"
        if main_nm.exists() and not wt_nm.exists():
            link_res = self._run_sync(["cmd", "/c", "mklink", "/J", str(wt_nm), str(main_nm)], PROJECT_ROOT)
            if link_res.returncode != 0:
                return False, f"Конвейер-31: не удалось подключить node_modules в worktree: {link_res.stderr}"

        build_res = self._run_sync([self.npm_bin, "run", "build"], worktree / "frontend", timeout=120)
        if build_res.returncode != 0:
            err_tail = (build_res.stderr or build_res.stdout or "")[-400:]
            return False, f"Конвейер-31: сборка frontend завершилась с ошибкой: {err_tail}"

        py_files = [
            str(p)
            for p in (worktree / "backend").glob("*.py")
        ]
        if py_files:
            py_res = self._run_sync([sys.executable, "-m", "py_compile", *py_files], worktree / "backend", timeout=30)
            if py_res.returncode != 0:
                return False, f"Конвейер-31: ошибка компиляции Python: {py_res.stderr[:400]}"

        return True, "Конвейер-31: npm run build и Python py_compile прошли без ошибок."

    async def _record_rejected(
        self,
        db: aiosqlite.Connection,
        branch_name: str,
        title: str,
        summary: str,
        verdict: str,
        diff_excerpt: str,
        prev_commit: str,
        trigger_type: str,
        status: str,
    ) -> dict[str, Any]:
        await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
        cur = await db.execute(
            """
            INSERT INTO evolutions (branch_name, title, summary, mayor_verdict, diff_excerpt, prev_commit, new_commit, trigger_type, status, can_rollback)
            VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, 0)
            """,
            (branch_name, title, summary, verdict, diff_excerpt, prev_commit, trigger_type, status),
        )
        await db.commit()
        return {
            "id": cur.lastrowid,
            "status": status,
            "branch_name": branch_name,
            "title": title,
            "summary": summary,
            "mayor_verdict": verdict,
            "can_rollback": False,
        }

    def _build_files_context(
        self, worktree: Path, rel_paths: list[Path], max_total_chars: int = 10500
    ) -> str:
        """Read candidate files inside worktree with bounded char budget for CODE_FIX_MODEL."""
        blocks: list[str] = []
        remaining = max_total_chars
        for idx, rel in enumerate(rel_paths):
            full_path = worktree / rel
            if not full_path.is_file() or remaining < 400:
                continue
            try:
                text = full_path.read_text(encoding="utf-8", errors="replace")
            except Exception:
                continue
            share = max(800, remaining // max(1, len(rel_paths) - idx))
            if len(text) > share:
                head_len = share // 2
                tail_len = share - head_len
                snippet = (
                    f"{text[:head_len]}\n/* ... [пропущено для компактности] ... */\n{text[-tail_len:]}"
                )
            else:
                snippet = text
            rel_posix = rel.as_posix()
            blocks.append(f"=== FILE: {rel_posix} ===\n{snippet}")
            remaining -= len(blocks[-1])
        return "\n\n".join(blocks)

    def _apply_targeted_edits_sync(
        self, worktree: Path, edits: list[dict[str, Any]]
    ) -> tuple[list[str], str]:
        """Validate paths and apply exact search-and-replace edits strictly within worktree."""
        worktree_resolved = worktree.resolve()
        applied: list[str] = []
        for item in edits[:5]:
            if not isinstance(item, dict):
                continue
            raw_file = str(item.get("file", "")).replace("\\", "/").strip().lstrip("./")
            target = item.get("target")
            replacement = item.get("replacement")
            if not raw_file or not isinstance(target, str) or not isinstance(replacement, str):
                continue
            if not target or target == replacement:
                continue
            if _is_path_forbidden(raw_file):
                return [], f"Запрещено изменять защищённый файл: {raw_file}"

            candidate = (worktree / raw_file).resolve()
            if not candidate.is_relative_to(worktree_resolved) or not candidate.is_file():
                continue

            content = candidate.read_text(encoding="utf-8", errors="replace")
            if target not in content:
                continue
            new_content = content.replace(target, replacement, 1)
            candidate.write_text(new_content, encoding="utf-8")
            applied.append(raw_file)

        return applied, ""

    async def _finalize_worktree_branch(
        self,
        db: aiosqlite.Connection,
        branch_name: str,
        prev_commit: str,
        title: str,
        dev_summary: str,
        trigger_type: str,
        commit_message: str,
        llm_complete_fn: Callable[[str, str, str], Awaitable[str | None]] | None = None,
    ) -> dict[str, Any]:
        """Commit worktree changes, run build/test gate, audit diff with Mayor, merge, and verify."""
        await asyncio.to_thread(self._run_sync, [self.git_bin, "add", "-A"], WORKTREE_DIR)
        commit_res = await asyncio.to_thread(
            self._run_sync,
            [self.git_bin, "commit", "-m", commit_message],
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
        diff_excerpt = (diff_text_res.stdout or "")[:1400]

        if not build_ok:
            return await self._record_rejected(
                db,
                branch_name,
                title,
                dev_summary,
                f"Отклонено на этапе сборки: {build_msg}",
                diff_excerpt,
                prev_commit,
                trigger_type,
                "rejected_build",
            )

        forbidden_touched = [f for f in changed_files if _is_path_forbidden(f)]
        if forbidden_touched:
            return await self._record_rejected(
                db,
                branch_name,
                title,
                dev_summary,
                f"Отклонено Главным ИИ-Мэром: затронуты защищённые файлы ({', '.join(forbidden_touched)}).",
                diff_excerpt,
                prev_commit,
                trigger_type,
                "rejected_mayor",
            )

        # Страж-06 automated security & AST gate before Mayor diff review
        full_diff_text = diff_text_res.stdout or ""
        sec_findings = security_scan_text(full_diff_text)
        high_sec = [f for f in sec_findings if f.get("severity") == "high"]
        if high_sec:
            return await self._record_rejected(
                db,
                branch_name,
                title,
                dev_summary,
                f"Страж-06: найдена уязвимость — {high_sec[0]['message']}",
                diff_excerpt,
                prev_commit,
                trigger_type,
                "rejected_mayor",
            )

        wt_audit = await asyncio.to_thread(analyze_project_code, WORKTREE_DIR)
        if int(wt_audit.get("syntax_errors", 0)) > 0:
            return await self._record_rejected(
                db,
                branch_name,
                title,
                dev_summary,
                f"Страж-06: найдена синтаксическая ошибка Python ({wt_audit['syntax_errors']}).",
                diff_excerpt,
                prev_commit,
                trigger_type,
                "rejected_mayor",
            )

        warn_sec = [f["message"] for f in sec_findings if f.get("severity") == "warn"]
        security_summary = (
            f"Страж-06: предупреждений {len(warn_sec)} ({'; '.join(warn_sec[:2])})"
            if warn_sec
            else "Страж-06: уязвимостей и ошибок синтаксиса не найдено (OK)"
        )

        llm_verdict = None
        if llm_complete_fn is not None:
            llm_verdict = await llm_complete_fn(
                "mayor",
                (
                    "Ты Главный ИИ-Мэр AI City. Проверь git diff на безопасность, утечку секретов и поломки UI/API. "
                    "Если есть опасная ошибка — начни ответ с REJECT и кратко укажи причину. "
                    "Иначе дай вердикт в 1 короткое предложение (до 110 символов) на русском."
                ),
                (
                    f"Ветка: {branch_name}\nЗадача: {title}\nФайлы: {', '.join(changed_files)}\n"
                    f"Проверка безопасности: {security_summary}\n{diff_stat_res.stdout}\n\n{diff_excerpt}"
                ),
            )

        if llm_verdict and llm_verdict.strip().upper().startswith(("REJECT", "ОТКЛОНИТЬ")):
            return await self._record_rejected(
                db,
                branch_name,
                title,
                dev_summary,
                llm_verdict.strip()[:300],
                diff_excerpt,
                prev_commit,
                trigger_type,
                "rejected_mayor",
            )

        mayor_verdict = llm_verdict or (
            f"Одобрено ({len(changed_files)} файл.). Сборка и Страж-06: OK."
        )

        await asyncio.to_thread(self._cleanup_worktree, branch_name, False)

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
            "trigger_type": trigger_type,
            "branch_name": branch_name,
            "title": title,
            "summary": dev_summary,
            "mayor_verdict": mayor_verdict,
            "security": security_summary,
            "prev_commit": prev_commit[:7],
            "new_commit": new_commit[:7],
            "changed_files": changed_files,
            "can_rollback": True,
        }

    async def run_evolution_cycle(
        self,
        db: aiosqlite.Connection,
        trigger_type: str = "manual",
        llm_complete_fn: Callable[[str, str, str], Awaitable[str | None]] | None = None,
        ideas: list[str] | None = None,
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
                if llm_complete_fn is None:
                    await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                    return {
                        "status": "skipped_no_changes",
                        "message": "Нет практических правок кода для применения.",
                    }

                ideas_list = list(ideas or [])
                issues_txt = await self._collect_practical_issues(db)
                wt_audit = await asyncio.to_thread(analyze_project_code, WORKTREE_DIR)
                query_hint = f"{' '.join(ideas_list)} {issues_txt} поиск качество код оптимизация"
                candidate_pool = await asyncio.to_thread(select_candidate_files, WORKTREE_DIR, query_hint, 6)
                pool_by_posix = {p.as_posix(): p for p in candidate_pool}

                def _headers_sync() -> str:
                    chunks = []
                    for rel in candidate_pool:
                        fp = WORKTREE_DIR / rel
                        if not fp.is_file():
                            continue
                        head = fp.read_text(encoding="utf-8", errors="replace")[:360]
                        chunks.append(f"=== {rel.as_posix()} ===\n{head}")
                    return "\n\n".join(chunks)

                headers_ctx = await asyncio.to_thread(_headers_sync)
                ideas_txt = "\n".join(f"- {it}" for it in ideas_list) or "- Оптимизировать поиск и устранить ошибки."
                plan_sys = (
                    "Ты Главный ИИ-Мэр AI City Paris. На основе реальных ошибок из city.db и идей Прометея-11 "
                    "выбери ОДНУ практическую инженерную задачу (исправить баг/ошибку агента, улучшить поиск/качество ответов или оптимизировать код). "
                    "ЗАПРЕЩЕНО предлагать декорации, JSON-флаги, косметические украшательства или изменение cityEvolutions.json.\n"
                    'Верни ТОЛЬКО валидный JSON: {"title": "краткое название фикса", "plan": ["шаг 1"], "files": ["относительный/путь"]}'
                )
                plan_user = (
                    f"Идеи Прометея-11:\n{ideas_txt}\n\n"
                    f"Проблемы из city.db:\n{issues_txt}\n\n"
                    f"Аудит проекта: {wt_audit.get('summary', '')}\n\n"
                    f"Доступные файлы:\n{headers_ctx}"
                )
                plan_raw = await llm_complete_fn("mayor", plan_sys, plan_user)
                plan_parsed = extract_json_object(plan_raw) or {}

                chosen_rel: list[Path] = []
                if isinstance(plan_parsed.get("files"), list):
                    for raw_f in plan_parsed["files"]:
                        norm_f = str(raw_f).replace("\\", "/").strip().lstrip("./")
                        if norm_f in pool_by_posix and not _is_path_forbidden(norm_f):
                            chosen_rel.append(pool_by_posix[norm_f])
                        if len(chosen_rel) >= 3:
                            break
                if not chosen_rel:
                    chosen_rel = candidate_pool[:3]

                files_context = await asyncio.to_thread(self._build_files_context, WORKTREE_DIR, chosen_rel, 10500)
                plan_lines = plan_parsed.get("plan") if isinstance(plan_parsed.get("plan"), list) else []

                worker_sys = (
                    "Ты Senior-разработчик AI City Paris. Внеси минимальные точные ПРАКТИЧЕСКИЕ правки кода "
                    "(фикс ошибок, улучшение поиска/чек-листов или оптимизация), не добавляя декораций и не трогая JSON-декор.\n"
                    "Верни ТОЛЬКО валидный JSON:\n"
                    '{"title": "краткий заголовок", "summary": "что исправлено (1 короткая строка)", '
                    '"edits": [{"file": "относительный/путь", "target": "точный фрагмент", "replacement": "новый фрагмент"}]}'
                )
                worker_user = (
                    f"Задача Мэра: {plan_parsed.get('title') or ideas_list[0] if ideas_list else 'Оптимизация'}\n"
                    f"План: {json.dumps(plan_lines, ensure_ascii=False)}\n"
                    f"Проблемы city.db:\n{issues_txt}\n\n"
                    f"Файлы:\n{files_context}"
                )
                worker_raw = await llm_complete_fn("worker", worker_sys, worker_user)
                parsed = extract_json_object(worker_raw)
                if not parsed or not isinstance(parsed.get("edits"), list) or not parsed["edits"]:
                    await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                    return {
                        "status": "skipped_no_changes",
                        "message": "Нет практических правок кода для применения.",
                    }

                applied_files, forbidden_err = await asyncio.to_thread(
                    self._apply_targeted_edits_sync, WORKTREE_DIR, parsed["edits"]
                )
                if forbidden_err or not applied_files:
                    await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                    return {
                        "status": "skipped_no_changes",
                        "message": forbidden_err or "Нет практических правок кода для применения.",
                    }

                title = str(parsed.get("title") or plan_parsed.get("title") or "Практическая оптимизация")[:100]
                dev_summary = str(parsed.get("summary") or f"Обновлены: {', '.join(applied_files)}")[:160]
                return await self._finalize_worktree_branch(
                    db=db,
                    branch_name=branch_name,
                    prev_commit=prev_commit,
                    title=title,
                    dev_summary=dev_summary,
                    trigger_type=trigger_type,
                    commit_message=f"feat(evo): {title}",
                    llm_complete_fn=llm_complete_fn,
                )
            except Exception as exc:
                logger.exception("Evolution cycle failed: %s", exc)
                await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                return {"status": "error", "message": f"Сбой цикла эволюции: {exc}"}

    async def run_code_fix_cycle(
        self,
        db: aiosqlite.Connection,
        instruction: str,
        llm_complete_fn: Callable[[str, str, str], Awaitable[str | None]] | None = None,
    ) -> dict[str, Any]:
        """Apply a targeted user-requested code edit in 2 stages (Mayor plan -> Worker edits) inside Git worktree."""
        clean_instruction = instruction.strip()
        if not clean_instruction:
            return {"status": "error", "message": "Пустая инструкция для правки кода."}
        if llm_complete_fn is None:
            return {"status": "error", "message": "Не настроена модель WORKER_MODEL для правки кода."}

        async with self._lock:
            if not await asyncio.to_thread(self.ensure_git_repo):
                return {
                    "status": "error",
                    "message": "Git-репозиторий не инициализирован (проверьте наличие git.exe).",
                }

            prev_commit_res = await asyncio.to_thread(
                self._run_sync, [self.git_bin, "rev-parse", "HEAD"], PROJECT_ROOT
            )
            prev_commit = prev_commit_res.stdout.strip()
            branch_name = f"evo/fix-{datetime.now().strftime('%Y%m%d-%H%M%S')}"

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
                candidate_pool = await asyncio.to_thread(select_candidate_files, WORKTREE_DIR, clean_instruction, 6)
                pool_by_posix = {p.as_posix(): p for p in candidate_pool}

                def _headers_sync() -> str:
                    chunks = []
                    for rel in candidate_pool:
                        fp = WORKTREE_DIR / rel
                        if not fp.is_file():
                            continue
                        head = fp.read_text(encoding="utf-8", errors="replace")[:400]
                        chunks.append(f"=== {rel.as_posix()} ===\n{head}")
                    return "\n\n".join(chunks)

                headers_ctx = await asyncio.to_thread(_headers_sync)
                plan_sys = (
                    "Ты Главный ИИ-Мэр AI City Paris. Построй компактный план правки кода и выбери до 3 файлов из списка.\n"
                    "Верни ТОЛЬКО валидный JSON без markdown:\n"
                    '{"title": "краткий заголовок", "plan": ["шаг 1", "шаг 2"], '
                    '"files": ["относительный/путь"], "acceptance": ["критерий приёмки"]}'
                )
                plan_user = f"Запрос пользователя: {clean_instruction}\n\nДоступные файлы:\n{headers_ctx}"
                plan_raw = await llm_complete_fn("mayor", plan_sys, plan_user)
                plan_parsed = extract_json_object(plan_raw) or {}

                chosen_rel: list[Path] = []
                if isinstance(plan_parsed.get("files"), list):
                    for raw_f in plan_parsed["files"]:
                        norm_f = str(raw_f).replace("\\", "/").strip().lstrip("./")
                        if norm_f in pool_by_posix and not _is_path_forbidden(norm_f):
                            chosen_rel.append(pool_by_posix[norm_f])
                        if len(chosen_rel) >= 3:
                            break
                if not chosen_rel:
                    chosen_rel = candidate_pool[:3]

                files_context = await asyncio.to_thread(self._build_files_context, WORKTREE_DIR, chosen_rel, 10500)
                plan_lines = plan_parsed.get("plan") if isinstance(plan_parsed.get("plan"), list) else []
                acc_lines = plan_parsed.get("acceptance") if isinstance(plan_parsed.get("acceptance"), list) else []

                system_prompt = (
                    "Ты Senior-разработчик AI City Paris. "
                    "Внеси минимальные точные правки в показанные файлы строго по плану Мэра и запросу пользователя. "
                    "Верни ТОЛЬКО валидный JSON без пояснений вне JSON:\n"
                    '{"title": "краткий заголовок", "summary": "что изменено", '
                    '"edits": [{"file": "относительный/путь", "target": "точный фрагмент кода из файла", "replacement": "новый фрагмент"}]}'
                )
                user_prompt = (
                    f"Запрос пользователя на доработку проекта:\n{clean_instruction}\n\n"
                    f"План Главного ИИ-Мэра: {json.dumps(plan_lines, ensure_ascii=False)}\n"
                    f"Критерии приёмки: {json.dumps(acc_lines, ensure_ascii=False)}\n\n"
                    f"Доступные для правки файлы:\n{files_context}"
                )
                raw_reply = await llm_complete_fn("worker", system_prompt, user_prompt)
                parsed = extract_json_object(raw_reply)
                if not parsed or not isinstance(parsed.get("edits"), list):
                    return await self._record_rejected(
                        db,
                        branch_name,
                        str(plan_parsed.get("title") or f"Правка: {clean_instruction[:60]}"),
                        clean_instruction[:160],
                        "Модель WORKER_MODEL не вернула корректный JSON с точечными правками.",
                        "",
                        prev_commit,
                        "code_fix",
                        "rejected_mayor",
                    )

                applied_files, forbidden_err = await asyncio.to_thread(
                    self._apply_targeted_edits_sync, WORKTREE_DIR, parsed["edits"]
                )
                if forbidden_err or not applied_files:
                    reason = forbidden_err or "Не удалось точно сопоставить фрагменты target для замены — изменения не применены."
                    return await self._record_rejected(
                        db,
                        branch_name,
                        str(parsed.get("title") or plan_parsed.get("title") or f"Правка: {clean_instruction[:60]}"),
                        str(parsed.get("summary") or clean_instruction[:160]),
                        reason,
                        "",
                        prev_commit,
                        "code_fix",
                        "rejected_mayor",
                    )

                title = str(parsed.get("title") or plan_parsed.get("title") or f"Правка: {clean_instruction[:60]}")[:120]
                summary = str(parsed.get("summary") or clean_instruction[:180])[:280]
                return await self._finalize_worktree_branch(
                    db=db,
                    branch_name=branch_name,
                    prev_commit=prev_commit,
                    title=title,
                    dev_summary=summary,
                    trigger_type="code_fix",
                    commit_message=f"fix(mayor): {title}",
                    llm_complete_fn=llm_complete_fn,
                )
            except Exception as exc:
                logger.exception("Code fix cycle failed: %s", exc)
                await asyncio.to_thread(self._cleanup_worktree, branch_name, True)
                return {"status": "error", "message": f"Сбой цикла правки кода: {exc}"}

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
