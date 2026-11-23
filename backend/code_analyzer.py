"""Real static code analysis and diff security scanning tools for «Разработка»."""

from __future__ import annotations

import ast
from pathlib import Path
import re
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent

_SECURITY_HIGH_RULES: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"sk-[A-Za-z0-9]{16,}"), "Обнаружен потенциальный OpenAI API-ключ (sk-...)"),
    (re.compile(r"\d{8,10}:[A-Za-z0-9_-]{30,}"), "Обнаружен потенциальный токен Telegram-бота"),
    (
        re.compile(r"(?:API_KEY|TOKEN|SECRET)\s*=\s*['\"][^'\"]{8,}['\"]"),
        "Обнаружен жёстко зашитый секрет (API_KEY/TOKEN/SECRET)",
    ),
    (re.compile(r"\beval\s*\("), "Опасный вызов eval()"),
    (re.compile(r"\bexec\s*\("), "Опасный вызов exec()"),
    (re.compile(r"shell\s*=\s*True"), "Небезопасный вызов subprocess с shell=True"),
    (re.compile(r"dangerouslySetInnerHTML"), "Потенциальный XSS через dangerouslySetInnerHTML"),
)

_SECURITY_WARN_RULES: tuple[tuple[re.Pattern[str], str], ...] = (
    (
        re.compile(r"http://(?!(?:localhost|127\.0\.0\.1)\b)[A-Za-z0-9.\-]+"),
        "Незащищённый внешний HTTP URL (предпочтителен HTTPS)",
    ),
)


def security_scan_text(text: str) -> list[dict[str, str]]:
    """Scan code or added lines of a unified git diff for secrets and unsafe constructs."""
    raw = text or ""
    lines = raw.splitlines()
    is_diff = any(
        line.startswith(("diff --git ", "@@ ", "+++ ", "--- ")) for line in lines[:40]
    )
    if is_diff:
        target_text = "\n".join(
            line[1:]
            for line in lines
            if line.startswith("+") and not line.startswith("+++")
        )
    else:
        target_text = raw

    if not target_text.strip():
        return []

    findings: list[dict[str, str]] = []
    seen: set[str] = set()
    for pat, msg in _SECURITY_HIGH_RULES:
        if pat.search(target_text) and msg not in seen:
            seen.add(msg)
            findings.append({"severity": "high", "message": msg})
    for pat, msg in _SECURITY_WARN_RULES:
        if pat.search(target_text) and msg not in seen:
            seen.add(msg)
            findings.append({"severity": "warn", "message": msg})
    return findings


def analyze_project_code(root: Path | None = None) -> dict[str, Any]:
    """Scan backend Python and frontend React/Three.js files for syntax, complexity, and warnings."""
    base_root = Path(root) if root is not None else PROJECT_ROOT
    backend_dir = base_root / "backend"
    frontend_src_dir = base_root / "frontend" / "src"

    findings: list[dict[str, Any]] = []
    syntax_errors = 0
    files_scanned = 0
    total_lines = 0

    py_files = (
        sorted(
            p
            for p in backend_dir.rglob("*.py")
            if ".venv" not in p.parts and "__pycache__" not in p.parts
        )
        if backend_dir.exists()
        else []
    )
    for py_path in py_files:
        files_scanned += 1
        rel = py_path.relative_to(base_root).as_posix()
        try:
            text = py_path.read_text(encoding="utf-8")
        except Exception as exc:
            findings.append(
                {"file": rel, "line": 1, "severity": "error", "message": f"Не удалось прочитать файл: {exc}"}
            )
            continue

        lines = text.splitlines()
        total_lines += len(lines)

        try:
            tree = ast.parse(text, filename=rel)
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    end_line = getattr(node, "end_lineno", node.lineno) or node.lineno
                    length = end_line - node.lineno + 1
                    if length > 95:
                        findings.append(
                            {
                                "file": rel,
                                "line": node.lineno,
                                "severity": "info",
                                "message": f"Функция `{node.name}` занимает {length} строк — можно разбить при рефакторинге.",
                            }
                        )
                elif isinstance(node, ast.ExceptHandler) and node.type is None:
                    findings.append(
                        {
                            "file": rel,
                            "line": node.lineno,
                            "severity": "warning",
                            "message": "Обнаружен голый `except:` — рекомендуется ловить конкретный Exception.",
                        }
                    )
        except SyntaxError as exc:
            syntax_errors += 1
            findings.append(
                {
                    "file": rel,
                    "line": exc.lineno or 1,
                    "severity": "error",
                    "message": f"Синтаксическая ошибка Python: {exc.msg}",
                }
            )

    js_files = (
        sorted(
            p
            for p in frontend_src_dir.rglob("*")
            if p.suffix in (".js", ".jsx", ".css") and "node_modules" not in p.parts
        )
        if frontend_src_dir.exists()
        else []
    )
    for js_path in js_files:
        files_scanned += 1
        rel = js_path.relative_to(base_root).as_posix()
        try:
            text = js_path.read_text(encoding="utf-8")
        except Exception:
            continue
        lines = text.splitlines()
        total_lines += len(lines)
        if len(lines) > 480:
            findings.append(
                {
                    "file": rel,
                    "line": 1,
                    "severity": "info",
                    "message": f"Крупный модуль ({len(lines)} строк) — при дальнейшем росте стоит декомпозировать.",
                }
            )
        for idx, line in enumerate(lines, start=1):
            if "console.log(" in line:
                findings.append(
                    {
                        "file": rel,
                        "line": idx,
                        "severity": "warning",
                        "message": "Найден отладочный вызов `console.log(...)`.",
                    }
                )
            if re.search(r"\b(TODO|FIXME)\b", line):
                findings.append(
                    {
                        "file": rel,
                        "line": idx,
                        "severity": "info",
                        "message": f"Маркер задачи в коде: {line.strip()[:90]}",
                    }
                )

    summary = (
        f"Проверено файлов: {files_scanned} ({total_lines} строк). "
        f"Синтаксических ошибок Python: {syntax_errors}. "
        f"Замечаний анализатора: {len(findings)}."
    )
    return {
        "files_scanned": files_scanned,
        "total_lines": total_lines,
        "syntax_errors": syntax_errors,
        "findings": findings[:8],
        "summary": summary,
    }
