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
4. **Двусторонний Telegram-бот (`backend/integrations.py`) и умный роутер Мэра**
   - Бот `@naokiagentsbot` принимает команды строго от администратора `TELEGRAM_ADMIN_USERNAME` (без `@`, в нижнем регистре). Посторонние пользователи игнорируются.
   - Обычные сообщения сначала проходят через **Главного ИИ-Мэра** (`CHAT_MODEL`) с памятью диалога (`mayor_dialog`): болтовня и вопросы отвечаются сразу без создания лишних задач, рабочие просьбы уходят в нужный квартал (`📱 TG`), а просьбы по коду запускают безопасный Git-ворктри.
   - Явные команды: `/view` (ссылки для телефона по Wi-Fi и Tailscale), `/task <текст>`, `/fix <текст>`, `/status`, `/digest`, `/evolve`, `/rollback`, `/rule <текст>`.
5. **Доступ с телефона (LAN + Tailscale) и трёхуровневые модели**
   - Vite dev-сервер слушает `0.0.0.0:5173` и проксирует `/api` и `/ws` на `127.0.0.1:8000` (`frontend/vite.config.js`).
   - Поддерживается сенсорное управление камерой (`OrbitControls` touch) и адаптивный bottom-sheet мессенджер для узких экранов.
   - Трёхуровневое разделение моделей в `.env`: `CHAT_MODEL` (роутинг и чат), `TASK_MODEL` (миссии кварталов и ревью), `CODE_FIX_MODEL` (`/fix`, `git diff` и эволюции Мэра).

## Переменные окружения (`backend/.env`)

```env
LLM_PROVIDER=auto
CHAT_MODEL=gemini-4-hydrogen-low
TASK_MODEL=gemini-4-neon-xhigh
CODE_FIX_MODEL=gemini-4-hydrogen-high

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
- **Frontend (порт 5173, доступен по локальной сети и Tailscale)**:
  ```powershell
  cd frontend
  npm.cmd run dev -- --host 0.0.0.0
  ```
