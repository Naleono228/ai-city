# AI City Paris — Автономный 3D-город мультиагентов (60 FPS)

Локальная мультиагентная система в детализированном светлом парижском стиле с **реальным выходом в интернет**, релевантной памятью Академии, безопасным саморазвитием через Git-ветки под контролем **Главного ИИ-Мэра**, расписанием миссий, системой XP/уровней и защищённой двусторонней интеграцией с Telegram-ботом **`@naokiagentsbot`**.

## Возможности

1. **Реальный доступ к интернету (`backend/web_tools.py`)**
   - Поиск через `TAVILY_API_KEY`, `SERPER_API_KEY`, `BRAVE_API_KEY` или встроенный бесплатный живой поиск (Google News RSS + Wikipedia API + HackerNews) и парсинг страниц.
   - Над головой агента в 3D и в мессенджере отображается статус `🌐 Ищет в сети...`, а к отчётам прикрепляются кликабельные ссылки.
2. **Память «Академия • Выученные правила» (`backend/database.py`, `backend/engine.py`)**
   - Правила от критика и поправки пользователя из чата сохраняются в SQLite с категориями и тегами.
   - При каждом задании движок подбирает 5 наиболее релевантных правил в системный промпт агента.
3. **Безопасное саморазвитие под контролем Главного ИИ-Мэра (`backend/evolution.py`)**
   - Суточный лимит авто-улучшений (`MAX_DAILY_AUTO_EVOLUTIONS=2`) и кнопка ручного запуска **`🧬 Эволюция`**.
   - Изолированная Git-ветка в `.evo-worktree` -> проверка `npm run build` и `py_compile` -> ревью `git diff` Главным ИИ-Мэром -> слияние с точкой отката (`⏪ Откатить`) и авто-откатом при сбое.
4. **Двусторонний Telegram-бот (`backend/integrations.py`)**
   - Бот `@naokiagentsbot` принимает команды строго от администратора `TELEGRAM_ADMIN_USERNAME` (без `@`, в нижнем регистре). Посторонние пользователи игнорируются.
   - При первом `/start` от администратора `chat_id` автоматически сохраняется в `settings` SQLite и `backend/.env`.
   - Завершённые миссии со ссылками, утренние дайджесты Аналитики и сводки от Мэра с inline-кнопкой **`⏪ Откатить`** прилетают в Telegram.

## Переменные окружения (`backend/.env`)

```env
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini
ENGINE_TICK_SECONDS=5

TAVILY_API_KEY=
SERPER_API_KEY=
BRAVE_API_KEY=

MAX_DAILY_AUTO_EVOLUTIONS=2

TELEGRAM_BOT_TOKEN=
TELEGRAM_ADMIN_USERNAME=naokillenoo
TELEGRAM_CHAT_ID=
```

## Запуск

- **Backend (порт 8000)**:
  ```powershell
  cd backend
  .\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000
  ```
- **Frontend (порт 5173)**:
  ```powershell
  cd frontend
  npm.cmd run dev
  ```
