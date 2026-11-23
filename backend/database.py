"""SQLite database schema, safe migrations, and Parisian AI City seed data."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator

import aiosqlite

from roster import AGENT_ROSTER

DB_PATH = Path(__file__).resolve().parent / "city.db"

BUILDINGS_SEED = [
    ("Академия", 0.0, -28.0, "#2563eb"),
    ("Аналитика", -30.0, -28.0, "#7c3aed"),
    ("Контент-Завод", 30.0, -28.0, "#e11d48"),
    ("Разработка", -24.0, 28.0, "#059669"),
    ("Кафе", 24.0, 28.0, "#d97706"),
]

# (agent_name, category, tags, source, insight)
LESSONS_SEED = [
    (
        "Афина-01",
        "Академия",
        "правила проверка ссылки источники критерии",
        "critic",
        "Любой аналитический или новостной отчёт обязан опираться на проверенные ссылки из сети и явный критерий успеха.",
    ),
    (
        "Дата-05",
        "Аналитика",
        "данные метрики дайджест новости анализ прогноз",
        "critic",
        "В сводках и прогнозах указывать даты публикаций, размер выборки и отделять тренд от разовых всплесков.",
    ),
    (
        "Муза-09",
        "Контент-Завод",
        "контент пост черновик новости тренды текст",
        "critic",
        "Черновики постов начинать с главного инфоповода, дополнять ссылкой на первоисточник и завершать одним понятным CTA.",
    ),
    (
        "Ядро-13",
        "Разработка",
        "код аудит баги api sql python react сборка",
        "critic",
        "Любое изменение кода сначала проверять через анализатор и `npm run build` в изолированной Git-ветке без прямых правок.",
    ),
    (
        "Бариста-17",
        "Кафе",
        "кафе синк идеи команда координация",
        "critic",
        "Короткая синхронизация в Кафе после завершения сложных миссий помогает передавать свежие инсайты между отделами.",
    ),
]

# (title, assigned_agent_name, status, result)
TASKS_SEED = [
    (
        "Синхронизировать базовые метрики юнит-экономики города",
        "Дата-05",
        "done",
        "Собрана единая витрина CAC/LTV по всем 5 секторам.\n[Вердикт критика Афина-01]: Проверено. Учтены сезонные поправки.",
    ),
    (
        "Настроить 60 FPS кэширование геометрий и CORS-политику",
        "Ядро-13",
        "done",
        "Настроен быстрый API-пул и оптимизированы ответы /api/state.\n[Вердикт критика Вектор-03]: Принято. Задержки в норме.",
    ),
    (
        "Провести анализ кода проекта AI City и проверить синтаксис",
        None,
        "pending",
        None,
    ),
    (
        "Собрать свежие новости об искусственном интеллекте в сети",
        None,
        "pending",
        None,
    ),
    (
        "Найти тренды мультиагентных систем в сети и подготовить черновик поста",
        None,
        "pending",
        None,
    ),
    (
        "Систематизировать лучшие практики самообучения AI агентов",
        None,
        "pending",
        None,
    ),
    (
        "Подготовить сводку идей по развитию умных городов для команд",
        None,
        "pending",
        None,
    ),
]

# (channel, agent_name, text)
MESSAGES_SEED = [
    (
        "#академия",
        "Афина-01",
        "Добро пожаловать в AI City Paris! База выученных правил и 5-этапная Академия активны.",
    ),
    (
        "#аналитика",
        "Дата-05",
        "Готов к выходу в интернет за свежими новостями, рыночными данными и утренним дайджестом.",
    ),
    (
        "#контент",
        "Муза-09",
        "Мониторим свежие технологические тренды в сети — превращаем находки в черновики постов.",
    ),
    (
        "#разработка",
        "Пиксель-30",
        "Главный ИИ-Мэр и Страж-06 контролируют изолированные Git-ветки, безопасность и сборку перед обновлением.",
    ),
    (
        "#кафе",
        "Бариста-17",
        "На террасе Кафе «Нейро» команды синхронизируют эстафеты и делятся выводами завершённых миссий.",
    ),
]

# (name, building_name, task_template, schedule_time, interval_minutes)
SCHEDULES_SEED = [
    (
        "Утренний дайджест ИИ и технологий",
        "Аналитика",
        "Собрать утренний аналитический дайджест главных новостей ИИ и технологий из сети",
        "09:00",
        1440,
    ),
    (
        "Мониторинг трендов контента",
        "Контент-Завод",
        "Найти свежие тренды технологий в сети и написать черновик поста",
        "12:00",
        360,
    ),
    (
        "Регулярный аудит кода AI City",
        "Разработка",
        "Провести анализ кода проекта AI City и найти потенциальные баги",
        "18:00",
        720,
    ),
]

# (category, kind, text)
ETALONS_SEED = [
    (
        "Аналитика",
        "good",
        "Сводка: 3 факта из открытых источников, у каждого указаны дата публикации, число из текста и реальная ссылка.",
    ),
    (
        "Аналитика",
        "bad",
        "«Рынок вырос на 47% за квартал» — выдуманные проценты без даты, выборки и проверяемого URL.",
    ),
    (
        "Контент-Завод",
        "good",
        "Пост начинается с главного факта из найденной статьи, содержит ссылку на первоисточник и чёткий CTA без воды.",
    ),
    (
        "Контент-Завод",
        "bad",
        "Общий рекламный текст с канцеляритом («в рамках осуществления динамичного развития») без ссылки и фактуры.",
    ),
    (
        "Разработка",
        "good",
        "Точный аудит: указаны файл и строка, проверены уязвимости, python py_compile и сборка Vite в отдельной ветке.",
    ),
    (
        "Разработка",
        "bad",
        "Захардкоженный секрет в коде, shell=True или прямой фикс в main без проверки сборки и анализатора.",
    ),
    (
        "Академия",
        "good",
        "Правило сформулировано кратко и проверяемо: условие, действие, критерий контроля и теги поиска.",
    ),
    (
        "Академия",
        "bad",
        "Расплывчатый лозунг вроде «делать качественно и хорошо» без конкретного критерия проверки.",
    ),
    (
        "Кафе",
        "good",
        "Короткий вывод из реальной завершённой задачи и конкретный следующий шаг для профильного квартала.",
    ),
    (
        "Кафе",
        "bad",
        "Шаблонный разговор ни о чём про погоду и кофе без привязки к задачам и инсайтам города.",
    ),
]


@asynccontextmanager
async def get_db() -> AsyncIterator[aiosqlite.Connection]:
    """Open an async SQLite connection configured with Row factory, WAL mode, and foreign keys."""
    conn = await aiosqlite.connect(DB_PATH, timeout=15.0)
    conn.row_factory = aiosqlite.Row
    await conn.execute("PRAGMA foreign_keys = ON")
    await conn.execute("PRAGMA journal_mode = WAL")
    await conn.execute("PRAGMA busy_timeout = 15000")
    try:
        yield conn
    finally:
        await conn.close()


async def _ensure_column(
    db: aiosqlite.Connection, table: str, column: str, definition: str
) -> None:
    cur = await db.execute(f"PRAGMA table_info({table})")
    cols = {row["name"] for row in await cur.fetchall()}
    if column not in cols:
        await db.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")


async def init_db() -> None:
    """Create tables and apply safe incremental schema migrations."""
    async with get_db() as db:
        await db.executescript(
            """
            CREATE TABLE IF NOT EXISTS buildings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                x REAL NOT NULL,
                z REAL NOT NULL,
                color TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS agents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                building_id INTEGER NOT NULL REFERENCES buildings(id),
                status TEXT NOT NULL DEFAULT 'idle',
                tasks_done INTEGER NOT NULL DEFAULT 0,
                system_prompt TEXT NOT NULL,
                xp INTEGER NOT NULL DEFAULT 0,
                level INTEGER NOT NULL DEFAULT 1,
                live_status TEXT NOT NULL DEFAULT '',
                last_trained_at TEXT
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                assigned_agent_id INTEGER REFERENCES agents(id),
                status TEXT NOT NULL DEFAULT 'pending',
                result TEXT,
                pipeline_json TEXT NOT NULL DEFAULT '[]',
                stage TEXT NOT NULL DEFAULT '',
                progress REAL NOT NULL DEFAULT 0,
                verdict TEXT NOT NULL DEFAULT '',
                sources_json TEXT NOT NULL DEFAULT '[]',
                building_id INTEGER,
                origin TEXT NOT NULL DEFAULT 'city',
                created_at TEXT,
                finished_at TEXT
            );

            CREATE TABLE IF NOT EXISTS lessons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                agent_id INTEGER NOT NULL REFERENCES agents(id),
                insight TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                category TEXT NOT NULL DEFAULT '',
                tags TEXT NOT NULL DEFAULT '',
                source TEXT NOT NULL DEFAULT 'critic'
            );

            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                channel TEXT NOT NULL,
                agent_id INTEGER REFERENCES agents(id),
                sender_name TEXT NOT NULL,
                sender_role TEXT NOT NULL DEFAULT '',
                text TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                sources_json TEXT NOT NULL DEFAULT '[]',
                origin TEXT NOT NULL DEFAULT 'city',
                evolution_id INTEGER
            );

            CREATE TABLE IF NOT EXISTS evolutions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                branch_name TEXT NOT NULL,
                title TEXT NOT NULL,
                summary TEXT NOT NULL,
                mayor_verdict TEXT NOT NULL,
                diff_excerpt TEXT NOT NULL DEFAULT '',
                prev_commit TEXT NOT NULL,
                new_commit TEXT NOT NULL DEFAULT '',
                trigger_type TEXT NOT NULL DEFAULT 'manual',
                status TEXT NOT NULL,
                can_rollback INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS schedules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                building_name TEXT NOT NULL,
                task_template TEXT NOT NULL,
                schedule_time TEXT NOT NULL DEFAULT '09:00',
                interval_minutes INTEGER NOT NULL DEFAULT 1440,
                enabled INTEGER NOT NULL DEFAULT 1,
                last_run_at TEXT
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS mayor_dialog (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                role TEXT NOT NULL,
                text TEXT NOT NULL,
                intent TEXT NOT NULL DEFAULT 'chat',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE TABLE IF NOT EXISTS academy_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                agent_id INTEGER NOT NULL REFERENCES agents(id),
                lesson_id INTEGER REFERENCES lessons(id),
                rule_text TEXT NOT NULL DEFAULT '',
                case_text TEXT NOT NULL DEFAULT '',
                case_tag TEXT NOT NULL DEFAULT '',
                case_sources_json TEXT NOT NULL DEFAULT '[]',
                trigger TEXT NOT NULL DEFAULT 'schedule',
                status TEXT NOT NULL DEFAULT 'waiting',
                stage INTEGER NOT NULL DEFAULT 0,
                slot INTEGER NOT NULL DEFAULT 0,
                attempts_json TEXT NOT NULL DEFAULT '[]',
                checklist_json TEXT NOT NULL DEFAULT '[]',
                solved INTEGER NOT NULL DEFAULT 0,
                verified INTEGER NOT NULL DEFAULT 0,
                used_llm INTEGER NOT NULL DEFAULT 0,
                retries INTEGER NOT NULL DEFAULT 0,
                reviewer_agent_id INTEGER REFERENCES agents(id),
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                started_at TEXT,
                finished_at TEXT
            );

            CREATE TABLE IF NOT EXISTS agent_rules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                agent_id INTEGER NOT NULL REFERENCES agents(id),
                lesson_id INTEGER NOT NULL REFERENCES lessons(id),
                learned_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE(agent_id, lesson_id)
            );

            CREATE TABLE IF NOT EXISTS academy_etalons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category TEXT NOT NULL,
                kind TEXT NOT NULL CHECK (kind IN ('good', 'bad')),
                text TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )

        # Safe column migrations for existing city.db instances (no datetime('now') defaults in ALTER)
        await _ensure_column(db, "agents", "xp", "INTEGER NOT NULL DEFAULT 0")
        await _ensure_column(db, "agents", "level", "INTEGER NOT NULL DEFAULT 1")
        await _ensure_column(db, "agents", "live_status", "TEXT NOT NULL DEFAULT ''")
        await _ensure_column(db, "agents", "last_trained_at", "TEXT")
        await _ensure_column(db, "lessons", "category", "TEXT NOT NULL DEFAULT ''")
        await _ensure_column(db, "lessons", "tags", "TEXT NOT NULL DEFAULT ''")
        await _ensure_column(db, "lessons", "source", "TEXT NOT NULL DEFAULT 'critic'")
        await _ensure_column(db, "messages", "sources_json", "TEXT NOT NULL DEFAULT '[]'")
        await _ensure_column(db, "messages", "origin", "TEXT NOT NULL DEFAULT 'city'")
        await _ensure_column(db, "messages", "evolution_id", "INTEGER")
        await _ensure_column(db, "tasks", "pipeline_json", "TEXT NOT NULL DEFAULT '[]'")
        await _ensure_column(db, "tasks", "stage", "TEXT NOT NULL DEFAULT ''")
        await _ensure_column(db, "tasks", "progress", "REAL NOT NULL DEFAULT 0")
        await _ensure_column(db, "tasks", "verdict", "TEXT NOT NULL DEFAULT ''")
        await _ensure_column(db, "tasks", "sources_json", "TEXT NOT NULL DEFAULT '[]'")
        await _ensure_column(db, "tasks", "building_id", "INTEGER")
        await _ensure_column(db, "tasks", "origin", "TEXT NOT NULL DEFAULT 'city'")
        await _ensure_column(db, "tasks", "created_at", "TEXT")
        await _ensure_column(db, "tasks", "finished_at", "TEXT")
        await db.commit()


async def sync_agent_roster(db: aiosqlite.Connection) -> None:
    """Idempotently synchronize the canonical 35-agent roster while preserving existing IDs and XP."""
    b_rows = await (await db.execute("SELECT id, name FROM buildings")).fetchall()
    buildings_by_name = {r["name"]: int(r["id"]) for r in b_rows}

    for entry in AGENT_ROSTER:
        building_id = buildings_by_name[entry.building]
        candidates = (entry.name, *entry.legacy_names)
        placeholders = ",".join("?" for _ in candidates)
        existing = await (
            await db.execute(
                f"SELECT id FROM agents WHERE name IN ({placeholders}) ORDER BY id ASC LIMIT 1",
                candidates,
            )
        ).fetchone()
        if existing:
            await db.execute(
                "UPDATE agents SET name = ?, role = ?, building_id = ?, system_prompt = ? WHERE id = ?",
                (entry.name, entry.role, building_id, entry.system_prompt, existing["id"]),
            )
        else:
            await db.execute(
                """
                INSERT INTO agents (name, role, building_id, status, tasks_done, system_prompt, xp, level, live_status)
                VALUES (?, ?, ?, 'idle', 0, ?, 15, 1, '')
                """,
                (entry.name, entry.role, building_id, entry.system_prompt),
            )

    roster_names = [entry.name for entry in AGENT_ROSTER]
    placeholders = ",".join("?" for _ in roster_names)
    cnt_row = await (
        await db.execute(
            f"SELECT COUNT(*) AS cnt FROM agents WHERE name IN ({placeholders})",
            roster_names,
        )
    ).fetchone()
    assert cnt_row is not None and int(cnt_row["cnt"]) == len(AGENT_ROSTER), (
        f"Expected {len(AGENT_ROSTER)} roster agents, found {cnt_row['cnt'] if cnt_row else 0}"
    )


async def _seed_etalons_if_empty(db: aiosqlite.Connection) -> None:
    row = await (await db.execute("SELECT COUNT(*) AS cnt FROM academy_etalons")).fetchone()
    if row and int(row["cnt"]) > 0:
        return
    for category, kind, text in ETALONS_SEED:
        await db.execute(
            "INSERT INTO academy_etalons (category, kind, text) VALUES (?, ?, ?)",
            (category, kind, text),
        )


async def get_setting(key: str) -> str | None:
    """Read a persisted key-value setting from SQLite."""
    async with get_db() as db:
        row = await (await db.execute("SELECT value FROM settings WHERE key = ?", (key,))).fetchone()
        return str(row["value"]) if row else None


async def set_setting(key: str, value: str) -> None:
    """Upsert a persisted key-value setting in SQLite."""
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO settings (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """,
            (key, value),
        )
        await db.commit()


async def append_mayor_dialog(role: str, text: str, intent: str = "chat") -> None:
    """Append a conversational turn between the user and Chief AI Mayor to SQLite memory."""
    async with get_db() as db:
        await db.execute(
            "INSERT INTO mayor_dialog (role, text, intent) VALUES (?, ?, ?)",
            (role, text[:1500], intent),
        )
        await db.commit()


async def get_recent_mayor_dialog(limit: int = 10) -> list[dict[str, Any]]:
    """Return recent Chief AI Mayor conversation turns in chronological order."""
    async with get_db() as db:
        cur = await db.execute(
            "SELECT id, role, text, intent, created_at FROM mayor_dialog ORDER BY id DESC LIMIT ?",
            (max(1, int(limit)),),
        )
        rows = [dict(r) for r in await cur.fetchall()]
    rows.reverse()
    return rows


async def seed_db() -> None:
    """Populate Parisian buildings, 35-agent roster, starter lessons, etalons, tasks, chat, and schedules."""
    async with get_db() as db:
        for name, building_name, task_template, schedule_time, interval_minutes in SCHEDULES_SEED:
            await db.execute(
                """
                INSERT OR IGNORE INTO schedules (name, building_name, task_template, schedule_time, interval_minutes, enabled)
                VALUES (?, ?, ?, ?, ?, 1)
                """,
                (name, building_name, task_template, schedule_time, interval_minutes),
            )

        cursor = await db.execute("SELECT COUNT(*) AS cnt FROM buildings")
        row = await cursor.fetchone()
        if row["cnt"] > 0:
            await sync_agent_roster(db)
            await _seed_etalons_if_empty(db)
            await db.execute(
                "UPDATE tasks SET status = 'pending', stage = '', progress = 0, pipeline_json = '[]' WHERE status IN ('in_progress', 'review')"
            )
            await db.execute(
                "UPDATE academy_sessions SET status = 'waiting', stage = 0, attempts_json = '[]', checklist_json = '[]', solved = 0, verified = 0 WHERE status = 'active'"
            )
            await db.execute("UPDATE agents SET status = 'idle', live_status = ''")
            await db.commit()
            return

        building_ids: dict[str, int] = {}
        for name, x, z, color in BUILDINGS_SEED:
            cur = await db.execute(
                "INSERT INTO buildings (name, x, z, color) VALUES (?, ?, ?, ?)",
                (name, x, z, color),
            )
            building_ids[name] = cur.lastrowid

        await sync_agent_roster(db)
        await _seed_etalons_if_empty(db)

        a_rows = await (await db.execute("SELECT id, name, role, building_id FROM agents")).fetchall()
        agent_ids = {r["name"]: int(r["id"]) for r in a_rows}
        agent_roles = {r["name"]: r["role"] for r in a_rows}
        agent_buildings = {r["name"]: int(r["building_id"]) for r in a_rows}

        for agent_name, category, tags, source, insight in LESSONS_SEED:
            await db.execute(
                """
                INSERT INTO lessons (agent_id, insight, category, tags, source)
                VALUES (?, ?, ?, ?, ?)
                """,
                (agent_ids[agent_name], insight, category, tags, source),
            )

        for title, agent_name, status, result in TASKS_SEED:
            assigned_id = agent_ids[agent_name] if agent_name else None
            bld_id = agent_buildings[agent_name] if agent_name else None
            is_done = status == "done"
            await db.execute(
                """
                INSERT INTO tasks (title, assigned_agent_id, status, result, building_id, stage, progress, verdict, origin, created_at, finished_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'city', datetime('now'), ?)
                """,
                (
                    title,
                    assigned_id,
                    status,
                    result,
                    bld_id,
                    "done" if is_done else "",
                    1.0 if is_done else 0.0,
                    "ok" if is_done else "",
                    "2026-11-23 00:00:00" if is_done else None,
                ),
            )
            if is_done and assigned_id is not None:
                await db.execute(
                    "UPDATE agents SET tasks_done = tasks_done + 1, xp = xp + 45 WHERE id = ?",
                    (assigned_id,),
                )

        for channel, agent_name, text in MESSAGES_SEED:
            await db.execute(
                """
                INSERT INTO messages (channel, agent_id, sender_name, sender_role, text, origin)
                VALUES (?, ?, ?, ?, ?, 'city')
                """,
                (channel, agent_ids[agent_name], agent_name, agent_roles[agent_name], text),
            )

        await db.commit()
