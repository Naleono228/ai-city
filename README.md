# AI City • Paris — Autonomous 3D Multi-Agent City

![React](https://img.shields.io/badge/React-19-111111?style=flat-square&logo=react)
![Three.js](https://img.shields.io/badge/Three.js-0.187-111111?style=flat-square&logo=threedotjs)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-111111?style=flat-square&logo=fastapi)
![SQLite](https://img.shields.io/badge/SQLite-aiosqlite-111111?style=flat-square&logo=sqlite)

A local autonomous multi-agent platform visualized as a 3D Cyberpunk Paris city with **35 specialized AI agents** running at **60+ FPS**. It combines live team task relays, a 5-stage Learning Academy, three-tier LLM routing with a priority queue, dynamic day/sunset/night atmosphere, a mobile companion view, and two-way Telegram bot integration.

---

## Preview

### 3D Cyberpunk Paris City

![AI City 3D View](./docs/screenshots/city-3d.png)

### Mobile 2D Remote (`/mobile`)

<p align="center">
  <img src="./docs/screenshots/mobile-hud.png" alt="AI City Mobile HUD" width="320" />
</p>

---

## Tech Stack

- **Frontend:** React 19, Three.js, `@react-three/fiber`, `@react-three/drei`, Vite, Lucide React
- **Backend:** Python, FastAPI, Uvicorn, Pydantic, `httpx`, `python-dotenv`
- **Database:** SQLite via `aiosqlite`

---

## Key Features

- **3-Tier LLM Routing & Priority Queue (`backend/llm_client.py`)**
  - `CHAT_MODEL` for responsive Mayor chat & initial routing, `MAYOR_MODEL` for relay planning, final reviews, and `git diff` audits, and `WORKER_MODEL` for district execution, Academy exams, and targeted code fixes.
  - `PriorityLLMQueue` enforces concurrency limits (`LLM_MAX_CONCURRENT`) with priority tiers (`chat`, `mayor/worker`, `academy`).
- **35 Specialized Agents Across 5 Districts (`backend/roster.py`)**
  - Five districts (**Academy**, **Analytics**, **Content Factory**, **Development**, **Cafe**), 7 agents per district, rendered with `InstancedMesh` for smooth 60+ FPS performance.
- **5-Stage Learning Academy (`backend/academy.py`, `backend/quality.py`)**
  - Inside the Academy building, agents progress through 5 3D stations (*Knowledge → Real-World Task → 3-Attempt Exam → Deterministic Review → Pass/XP*) and persist learned rules into `agent_rules`.
- **Live Team Relays & 3D Handoff Pulses (`backend/pipeline.py`)**
  - Tasks flow through `Mayor → Researcher/Auditor → District Worker → Reviewer → Archive` with glowing 3D energy pulses between buildings and a live `RelayTicker`.
- **Cyberpunk Paris Environment & Agent Dossiers**
  - Morning / Sunset / Night atmosphere switching, Mayor Central Brain tower, Seine river ripples, Cafe terrace, live overhead status indicators, full Agent Dossier cards, mobile layout (`src/mobile/`), safe auto-evolution with rollback, and two-way Telegram bridge (`backend/naoki_bridge.py`).

---

## API Highlights

- `GET /api/state` — Full city snapshot (agents, live status, pipelines, handoffs, academy, LLM queue, rules, evolutions)
- `GET /api/agents/{id}` — Individual agent dossier (XP, recent tasks, learned rules, Academy history)
- `POST /api/task`, `POST /api/chat`, `POST /api/control`, `POST /api/academy/run`, `POST /api/evolution/run`, `POST /api/fix`

---

## Local Setup

### 1. Environment Configuration

Copy `backend/.env.example` to `backend/.env` and fill in your values (all API keys and Telegram tokens are optional depending on which integrations you enable):

```bash
cp backend/.env.example backend/.env
```

### 2. Backend (Port `8000`)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

### 3. Frontend (Port `5173`)

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```
