"""Real static code analysis tool for the «Разработка» department."""

from __future__ import annotations

import ast
from pathlib import Path
import re
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = PROJECT_ROOT / "backend"
FRONTEND_SRC_DIR = PROJECT_ROOT / "frontend" / "src"


def analyze_project_code() -> dict[str, Any]:
    """Scan backend Python and frontend React/Three.js files for syntax, complexity, and warnings."""
    findings: list[dict[str, Any]] = []
    syntax_errors = 0
    files_scanned = 0
    total_lines = 0

    py_files = sorted(
        p for p in BACKEND_DIR.rglob("*.py")
        if ".venv" not in p.parts and "__pycache__" not in p.parts
    )
    for py_path in py_files:
        files_scanned += 1
        rel = py_path.relative_to(PROJECT_ROOT).as_posix()
        try:
            text = py_path.read_text(encoding="utf-8")
        except Exception as exc:
            findings.append({"file": rel, "line": 1, "severity": "error", "message": f"Не удалось прочитать файл: {exc}"})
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

    js_files = sorted(
        p for p in FRONTEND_SRC_DIR.rglob("*")
        if p.suffix in (".js", ".jsx", ".css") and "node_modules" not in p.parts
    )
    for js_path in js_files:
        files_scanned += 1
        rel = js_path.relative_to(PROJECT_ROOT).as_posix()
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
