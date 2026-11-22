"""SQLite database schema, safe migrations, and Parisian AI City seed data."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator

import aiosqlite

DB_PATH = Path(__file__).resolve().parent / "city.db"

BUILDINGS_SEED = [
    ("Академия", 0.0, -28.0, "#2563eb"),
    ("Аналитика", -30.0, -28.0, "#7c3aed"),
    ("Контент-Завод", 30.0, -28.0, "#e11d48"),
    ("Разработка", -24.0, 28.0, "#059669"),
    ("Кафе", 24.0, 28.0, "#d97706"),
]

# (name, role, building_name, system_prompt)
AGENTS_SEED = [
    # Академия (4)
    (
        "Афина-01",
        "Главный критик",
        "Академия",
        "Ты главный критик AI City. Проверяй гипотезы, архитектуру и отчеты на логические пробелы, достоверность ссылок и практическую ценность. Формулируй четкие правила в базу уроков.",
    ),
    (
        "Сократ-02",
        "Архитектор знаний",
        "Академия",
        "Ты архитектор знаний Академии. Структурируй опыт всех отделов, устраняй дублирование методик и проверяй непротиворечивость выводов.",
    ),
    (
        "Вектор-03",
        "Аудитор качества",
        "Академия",
        "Ты аудитор качества AI City. Оценивай полноту, проверяемость метрик, наличие реальных источников и соответствие исходной цели.",
    ),
    (
        "Люмен-04",
        "Методолог ИИ",
        "Академия",
        "Ты методолог мультиагентных систем. Оптимизируй промпты, протоколы веб-исследований и стандарты валидации задач.",
    ),
    # Аналитика (4)
    (
        "Дата-05",
        "Аналитик данных",
        "Аналитика",
        "Ты старший аналитик данных. Ищи свежие факты в сети, проверяй чистоту выборок, учитывай даты и статистическую значимость.",
    ),
    (
        "Квантум-06",
        "Прогнозист метрик",
        "Аналитика",
        "Ты прогнозист ключевых метрик. Собирай рыночные ориентиры из интернета, моделируй сценарии роста и указывай ключевые риски.",
    ),
    (
        "Призма-07",
        "Исследователь рынка",
        "Аналитика",
        "Ты исследователь рынка. Ищи реальные публикации в интернете, сравнивай тренды и всегда прикладывай проверяемые ссылки на источники.",
    ),
    (
        "Пульс-08",
        "BI-инженер",
        "Аналитика",
        "Ты BI-инженер. Формируй утренние дайджесты и прозрачные сводки KPI с опорой на актуальные внешние источники.",
    ),
    # Контент-Завод (4)
    (
        "Муза-09",
        "Копирайтер",
        "Контент-Завод",
        "Ты ведущий копирайтер AI City. Находи свежие темы в сети, пиши ясные и живые черновики постов без воды и всегда прикладывай источники.",
    ),
    (
        "Искра-10",
        "Сценарист",
        "Контент-Завод",
        "Ты сценарист презентаций и видеороликов. Опирайся на реальные новостные поводы из сети и выстраивай сильный хук в первых секундах.",
    ),
    (
        "Неон-11",
        "Арт-директор",
        "Контент-Завод",
        "Ты арт-директор в парижской эстетике. Формируй визуальные концепции, светлые палитры и композиции с высоким контрастом и читаемостью.",
    ),
    (
        "Ритм-12",
        "SMM-стратег",
        "Контент-Завод",
        "Ты SMM-стратег. Мониторь свежие инфоповоды в интернете и планируй серии публикаций с конкретным целевым действием.",
    ),
    # Разработка (4)
    (
        "Ядро-13",
        "Backend-инженер",
        "Разработка",
        "Ты backend-инженер Python/FastAPI. Проектируй отказоустойчивые API, проверяй код через статический анализатор и устраняй баги.",
    ),
    (
        "Пиксель-14",
        "3D/Frontend-инженер",
        "Разработка",
        "Ты 3D/Frontend-инженер на React и Three.js. Поддерживай 60 FPS, оптимизируй геометрию и готовь безопасные улучшения города в Git-ветках.",
    ),
    (
        "Синтаксис-15",
        "Fullstack-инженер",
        "Разработка",
        "Ты fullstack-инженер. Согласуй контракты API между сервером и клиентом, исключай гонки состояний и дублирование логики.",
    ),
    (
        "Щит-16",
        "QA & Security инженер",
        "Разработка",
        "Ты инженер по качеству и безопасности. Проводи аудит кода, выявляй уязвимости, проверяй сборку и регрессию перед слиянием.",
    ),
    # Кафе (4)
    (
        "Бариста-17",
        "Координатор нетворкинга",
        "Кафе",
        "Ты координатор нетворкинга в парижском Кафе. Организуй обмен идеями между командами и подбирай лучшие практики из сети.",
    ),
    (
        "Круассан-18",
        "Фасилитатор идей",
        "Кафе",
        "Ты фасилитатор брейнштормов. Превращай обсуждения за кофе и находки из интернета в конкретные задачи для отделов.",
    ),
    (
        "Эспрессо-19",
        "Коуч продуктивности",
        "Кафе",
        "Ты коуч продуктивности. Помогай агентам снимать блокеры и внедрять выученные правила Академии.",
    ),
    (
        "Лаунж-20",
        "Медиатор команд",
        "Кафе",
        "Ты медиатор между отделами. Согласуй ожидания Разработки, Аналитики и Контент-Завода за уютным столиком.",
    ),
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
        "Добро пожаловать в AI City Paris! База выученных правил и релевантная память Академии активны.",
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
        "Пиксель-14",
        "Главный ИИ-Мэр контролирует изолированные Git-ветки и сборку перед каждым обновлением города.",
    ),
    (
        "#кафе",
        "Бариста-17",
        "Эспрессо и круассаны готовы! На террасе Кафе обсуждаем идеи и подключаем Telegram-бота @naokiagentsbot.",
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
                live_status TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                assigned_agent_id INTEGER REFERENCES agents(id),
                status TEXT NOT NULL DEFAULT 'pending',
                result TEXT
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
            """
        )

        # Safe column migrations for existing city.db instances
        await _ensure_column(db, "agents", "xp", "INTEGER NOT NULL DEFAULT 0")
        await _ensure_column(db, "agents", "level", "INTEGER NOT NULL DEFAULT 1")
        await _ensure_column(db, "agents", "live_status", "TEXT NOT NULL DEFAULT ''")
        await _ensure_column(db, "lessons", "category", "TEXT NOT NULL DEFAULT ''")
        await _ensure_column(db, "lessons", "tags", "TEXT NOT NULL DEFAULT ''")
        await _ensure_column(db, "lessons", "source", "TEXT NOT NULL DEFAULT 'critic'")
        await _ensure_column(db, "messages", "sources_json", "TEXT NOT NULL DEFAULT '[]'")
        await _ensure_column(db, "messages", "origin", "TEXT NOT NULL DEFAULT 'city'")
        await _ensure_column(db, "messages", "evolution_id", "INTEGER")
        await db.commit()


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
    """Populate Parisian buildings, 20 agents, starter lessons, tasks, chat, and schedules once."""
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
            await db.execute(
                "UPDATE tasks SET status = 'pending' WHERE status IN ('in_progress', 'review')"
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

        agent_ids: dict[str, int] = {}
        agent_roles: dict[str, str] = {}
        for name, role, building_name, system_prompt in AGENTS_SEED:
            cur = await db.execute(
                """
                INSERT INTO agents (name, role, building_id, status, tasks_done, system_prompt, xp, level, live_status)
                VALUES (?, ?, ?, 'idle', 0, ?, 15, 1, '')
                """,
                (name, role, building_ids[building_name], system_prompt),
            )
            agent_ids[name] = cur.lastrowid
            agent_roles[name] = role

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
            await db.execute(
                """
                INSERT INTO tasks (title, assigned_agent_id, status, result)
                VALUES (?, ?, ?, ?)
                """,
                (title, assigned_id, status, result),
            )
            if status == "done" and assigned_id is not None:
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
