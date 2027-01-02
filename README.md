# SmartSupport AI — Full-Stack Intelligent Support & Ticket Triage Platform

**SmartSupport AI** is a production-styled **Intelligent Support, Helpdesk & Ticket Triage Platform** built with **FastAPI + PostgreSQL 16 + React + TypeScript + LangGraph**. It ships with **role-based staff & customer portals**, **two-way ticket conversations**, **executive analytics & SLA tracking**, **formatted Excel (`.xlsx`) reports**, **Dark/Light Mode**, **`Ctrl + K` Command Palette**, **Live Notification Center**, Docker Compose, GitHub Actions CI, AWS deployment templates, and automated tests.

---

## Key Features

- **Authentication & Role-Based Access Control (RBAC)** — `scrypt` password hashing + HMAC-SHA256 JWT tokens with four scoped roles (`admin`, `lead`, `agent`, `customer`), self-signup strictly restricted to customers, and backend `403` enforcement.
- **Customer Self-Service Help Portal** — Friendly ticket submission form, live **My Tickets** status tracker (`Submitted → In Progress → Resolved`), two-way replies, and read-only Help Center guides.
- **Ask AI Assistant (LangGraph)** — Stateful chat history with thread search, rename, clear-all, transcript `.md` export, collapsible sidebar, quick prompt chips (`Show queue summary`, `Check SLA breaches`, `Show unassigned tickets`, `Team workload summary`, `Customer portal tickets`), typo-tolerant matching, automatic fallback when external LLM keys time out, and expandable tool-call JSON traces.
- **Support Tickets & Two-Way Conversations** — Interactive KPI filter cards, **Bulk Ticket Actions** (multi-select Assign, In Progress, Resolve, Delete), slide-over **Edit Incident Details** drawer, **Public Replies** (visible to customers) alongside private **Internal Team Notes** (staff-only), and PostgreSQL-backed **Assignee** selection.
- **Formatted Excel (`.xlsx`) Reports** — Multi-sheet `openpyxl` workbook (`Tickets Report` with branded banner, KPI strip, color-coded badges, frozen AutoFilter header, dynamic row heights + `Summary` sheet with native Excel bar chart).
- **Knowledge Base Runbooks** — Category filter pills, clean cards with step counts & tags, reader drawer with numbered troubleshooting checklist, **Copy Steps**, **Ask AI** handoff, and Admin/Lead Edit & Delete.
- **Analytics & Team SLA Management** — SVG Resolution Rate gauge, Status/Priority/Category breakdowns, Active Escalations, real-time SLA compliance targets (`Critical: 1h`, `High: 4h`, `Medium: 24h`, `Low: 72h`), and full PostgreSQL **Team & Assignee CRUD**.
- **Modern UX** — Persistent **Dark / Light Mode**, **`Ctrl + K` Quick Command Palette**, **Notification Bell Center**, toast alerts, and confirmation modals.

### Seeded Demo Accounts

| Role | Name | Email | Password |
|---|---|---|---|
| **Admin** | GOPI | `admin@smartsupport.ai` | `Admin123!` |
| **Support Lead** | Priya Nair | `lead@smartsupport.ai` | `Lead123!` |
| **Agent** | Rahul Menon | `agent@smartsupport.ai` | `Agent123!` |
| **Customer** | Ravi Kumar | `customer@acme.com` | `Customer123!` |

---

## Architecture Diagram

```mermaid
flowchart LR
    User["User / Browser"] -->|"HTTP :80"| Nginx["React SPA + Nginx Reverse Proxy"]
    Nginx -->|"/api/*"| API["FastAPI Backend (:8000)"]
    API -->|"SQLAlchemy ORM"| DB[("PostgreSQL 16 (:5432)")]
    API -->|"thread_id"| LG["LangGraph Agent (StateGraph)"]
    LG -->|"Checkpoints"| DB
    LG -->|"Tool 1: search_knowledge_base"| DB
    LG -->|"Tool 2: manage_tickets"| DB
    LG -.->|"Optional"| LLM["Gemini / OpenAI API"]
    LG -.->|"Zero-key fallback"| Demo["Deterministic Planner"]
```

Full ER diagram, LangGraph state flow, request sequence, and AWS target topology live in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Capstone Coverage Checklist

| Phase | Requirement | Delivered Artifact |
|---|---|---|
| **Plan & Architecture** | Scope | [docs/SCOPE.md](docs/SCOPE.md) |
| **Plan & Architecture** | Architecture diagrams | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| **Plan & Architecture** | Tickets & task allocation | [docs/TICKETS_AND_ALLOCATION.md](docs/TICKETS_AND_ALLOCATION.md) |
| **Build & Integrate** | FastAPI REST API + OpenAPI docs | `backend/app/` (`/docs`) |
| **Build & Integrate** | PostgreSQL database + seed data | `backend/app/models.py`, `backend/app/seed.py` |
| **Build & Integrate** | React + Vite + TypeScript UI | `frontend/src/` |
| **Build & Integrate** | LangGraph with 2 tools & memory | `backend/app/agent/tools.py`, `backend/app/agent/graph.py` |
| **Deploy & Test** | Docker Compose stack | `docker-compose.yml`, Dockerfiles |
| **Deploy & Test** | CI pipeline | `.github/workflows/ci.yml` |
| **Deploy & Test** | AWS deployment | `infra/aws/` (EC2 script + Terraform ECS/RDS) |
| **Deploy & Test** | Automated tests | `backend/tests/`, `frontend/src/App.test.tsx` |
| **Document & Demo** | README + Architecture + 15-min live demo | `README.md`, `docs/DEMO_SCRIPT.md` |

---

## Quick Start (Docker Compose — Recommended)

```bash
cp .env.example .env
docker compose up --build
```

Services started:
- **React Frontend (Nginx)**: http://localhost
- **FastAPI Backend**: http://localhost:8000
- **Interactive Swagger Docs**: http://localhost:8000/docs
- **Health Check**: http://localhost:8000/api/health
- **PostgreSQL 16**: `localhost:5432`

> **Zero-key demo mode:** With `LLM_PROVIDER=auto` and no API keys set, the LangGraph agent runs its full `StateGraph` (`agent → tools → agent`) with both real database tools and thread checkpoint memory using the built-in deterministic planner. Set `GEMINI_API_KEY` or `OPENAI_API_KEY` in `.env` to switch seamlessly to a live LLM.

---

## Local Development (Without Docker)

### Backend (`backend/`)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# Point to PostgreSQL (or use sqlite:///./opsdesk.db for quick local testing)
export DATABASE_URL=sqlite:///./opsdesk.db
uvicorn app.main:app --reload --port 8000
```

### Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 (Vite proxies `/api` requests to `http://localhost:8000`).

---

## LangGraph Agent: Two Tools & Persistent Memory

1. **Tool 1 — `search_knowledge_base(query, category?)`**  
   Searches PostgreSQL runbooks (`kb_articles`) by relevance score across title, tags, category, summary, and content.
2. **Tool 2 — `manage_tickets(action, ticket_id?, title?, description?, status?, priority?, category?, assignee?, search?)`**  
   Supports `list`, `get`, `create`, and `update` operations directly against PostgreSQL (`tickets`).
3. **Memory (`thread_id` checkpointing)**  
   Uses `PostgresSaver` when connected to PostgreSQL (`CHECKPOINTER_BACKEND=auto|postgres`) and `MemorySaver` in unit tests / SQLite mode. Every turn returns a structured `tool_calls` trace rendered inside the React UI.

---

## Key REST API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health, DB connectivity, LLM provider & memory backend |
| `GET` | `/api/metrics` | Live KPI aggregates for dashboard cards |
| `GET` | `/api/tickets` | List/filter tickets (`status`, `priority`, `search`) |
| `POST` | `/api/tickets` | Create a support ticket |
| `GET` / `PATCH` / `DELETE` | `/api/tickets/{id}` | Inspect, update, or delete a ticket |
| `GET` | `/api/tickets/export` | Download formatted multi-sheet Excel (`.xlsx`) ticket report |
| `GET` / `POST` | `/api/tickets/{id}/comments` | Public replies & private internal team notes (RBAC-filtered) |
| `GET` / `POST` / `DELETE` | `/api/team` | Manage saved support assignees |
| `POST` | `/api/auth/register` | Customer self-signup (strictly `customer` role) |
| `POST` | `/api/auth/login` | Authenticate and issue JWT access token |
| `GET` | `/api/auth/me` | Return the currently authenticated user |
| `GET` / `POST` | `/api/kb` | Search or add knowledge base runbooks |
| `PATCH` / `DELETE` | `/api/kb/{id}` | Edit or delete knowledge base runbooks (Lead/Admin) |
| `GET` / `POST` / `DELETE` | `/api/threads` | Manage conversation threads (plus `PATCH /api/threads/{id}` rename) |
| `GET` | `/api/threads/{id}/messages` | Load persisted message history & tool traces |
| `POST` | `/api/chat` | Send a turn to the LangGraph agent (`thread_id`, `message`) |

---

## Running Automated Tests

```bash
# Backend (Ruff lint + pytest)
cd backend
ruff check app tests
pytest -v

# Frontend (TypeScript check + Vitest + production build)
cd frontend
npm run lint
npm test
npm run build
```

---

## Deployment (AWS & Free Alternatives) & 15-Minute Live Demo
- **Free Cloud Deployment (Render Blueprint / Vercel + Neon / Tunnel):** [docs/FREE_DEPLOYMENT.md](docs/FREE_DEPLOYMENT.md)
- **AWS Guide (EC2 script + Terraform ECS Fargate & RDS):** [infra/aws/AWS_DEPLOYMENT.md](infra/aws/AWS_DEPLOYMENT.md)
- **15-Minute Live Demo Script:** [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)

---

## Project Structure

```text
opsdesk-ai-capstone/
├── .github/workflows/ci.yml       # CI pipeline (lint, pytest, Vitest, build, Docker)
├── docker-compose.yml             # PostgreSQL + FastAPI + React/Nginx
├── .env.example
├── docs/
│   ├── SCOPE.md                   # Project scope & requirements
│   ├── ARCHITECTURE.md            # System, LangGraph, ER & AWS diagrams
│   ├── TICKETS_AND_ALLOCATION.md  # 15-ticket sprint backlog & 4-member ownership
│   └── DEMO_SCRIPT.md             # Minute-by-minute 15-minute live demo runbook
├── backend/
│   ├── app/
│   │   ├── agent/                 # LangGraph StateGraph + 2 tools + checkpointer
│   │   ├── routers/               # auth, chat, health, kb, metrics, team, tickets
│   │   ├── services/              # tickets, kb, Excel (.xlsx) report exporter
│   │   ├── security.py            # scrypt hashing, HS256 JWT & RBAC guards
│   │   ├── models.py              # Ticket, TicketComment, KBArticle, TeamMember, User, Chat*
│   │   ├── schemas.py             # Pydantic v2 schemas
│   │   ├── seed.py                # Idempotent seed data & demo accounts
│   │   └── main.py
│   ├── tests/                     # pytest API, RBAC/comments & agent tests
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/            # AuthScreen, CustomerPortal, CopilotView, TicketsView,
│   │   │                          # KnowledgeBaseView, AnalyticsView, TeamSlaView,
│   │   │                          # CommandPalette, NotificationBell, ThemeToggle, Toast/Modal
│   │   ├── api.ts
│   │   ├── types.ts
│   │   └── App.tsx
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
└── infra/aws/
    ├── deploy-ec2.sh              # One-command EC2 + Docker Compose deploy
    ├── AWS_DEPLOYMENT.md
    └── terraform/                 # ECR + RDS PostgreSQL + ECS Fargate templates
```
