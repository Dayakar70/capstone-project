# Tickets & Task Allocation — Week 12 Team Capstone

## 1. Team Roles (4-Member Model)

| Role | Owner Placeholder | Primary Ownership |
|---|---|---|
| **Tech Lead / Backend Architect** | Member A | FastAPI core, PostgreSQL schema, SQLAlchemy models, seed data, API contracts |
| **AI / LangGraph Engineer** | Member B | LangGraph state graph, 2 tools, checkpoint memory, LLM provider abstraction & fallback |
| **Frontend Engineer** | Member C | React + Vite + TypeScript UI, Copilot chat & tool trace inspector, Ticket Board, KB Viewer |
| **DevOps / QA & Docs Lead** | Member D | Docker Compose, GitHub Actions CI, AWS deployment (EC2 + Terraform), pytest/Vitest suite, Demo script & README |

---

## 2. Sprint Backlog (15 Tickets)

| Ticket ID | Title | Area | Assignee | Priority | Points | Status | Dependencies |
|---|---|---|---|---|---|---|---|
| **CAP-01** | Finalize project scope & acceptance criteria | Plan | All (Lead: Member A) | High | 2 | Done | — |
| **CAP-02** | Design system, LangGraph, ER & AWS architecture diagrams | Plan | Member A & Member B | High | 3 | Done | CAP-01 |
| **CAP-03** | Create sprint backlog & allocate ownership | Plan | Member D | Medium | 2 | Done | CAP-01 |
| **CAP-04** | Scaffold FastAPI project, config & PostgreSQL connection | Backend | Member A | High | 3 | Done | CAP-02 |
| **CAP-05** | Implement ORM models (`tickets`, `kb_articles`, `chat_threads`, `chat_messages`) & seed data | Backend | Member A | High | 3 | Done | CAP-04 |
| **CAP-06** | Build Ticket CRUD, KB search, Metrics & Chat Thread REST APIs | Backend | Member A | High | 5 | Done | CAP-05 |
| **CAP-07** | Implement LangGraph Tool 1 (`search_knowledge_base`) & Tool 2 (`manage_tickets`) | AI | Member B | High | 5 | Done | CAP-05 |
| **CAP-08** | Build LangGraph `StateGraph` with persistent checkpoint memory & dual LLM/demo planner | AI | Member B | High | 5 | Done | CAP-07 |
| **CAP-09** | Scaffold React + Vite + TypeScript app, API client & responsive layout | Frontend | Member C | High | 3 | Done | CAP-06 |
| **CAP-10** | Build AI Copilot Chat UI with thread sidebar & live tool-call inspector | Frontend | Member C | High | 5 | Done | CAP-08, CAP-09 |
| **CAP-11** | Build Ticket Management Board, Knowledge Base Viewer & KPI cards | Frontend | Member C | Medium | 5 | Done | CAP-09 |
| **CAP-12** | Containerize DB, Backend & Frontend (Nginx) with Docker Compose | DevOps | Member D | High | 3 | Done | CAP-06, CAP-11 |
| **CAP-13** | Configure GitHub Actions CI pipeline (pytest, Vitest, build, Docker check) | DevOps | Member D | High | 3 | Done | CAP-12 |
| **CAP-14** | Author AWS deployment assets (EC2 script + Terraform ECS/RDS templates) | DevOps | Member D | High | 5 | Done | CAP-12 |
| **CAP-15** | Write automated tests, README & 15-minute live demo runbook | QA/Docs | Member D & All | High | 3 | Done | CAP-13, CAP-14 |

**Total Story Points:** 55

---

## 3. Acceptance Criteria Highlights

- **CAP-06 (REST APIs)**: Full CRUD on `/api/tickets`, search on `/api/kb`, live aggregates on `/api/metrics`, thread management on `/api/threads`, chat endpoint `/api/chat`, and health probe `/api/health`.
- **CAP-07 & CAP-08 (LangGraph)**: Agent uses exactly two registered tools (`search_knowledge_base` and `manage_tickets`), persists multi-turn state by `thread_id`, and returns structured `tool_calls` metadata for UI inspection.
- **CAP-10 & CAP-11 (React UI)**: Switching threads loads prior conversation history; creating a ticket via chat refreshes the Ticket Board automatically; zero unhandled runtime errors.
- **CAP-12 (Docker Compose)**: Single `docker compose up --build` command starts PostgreSQL (with health check), FastAPI (auto-creates & seeds tables), and Nginx-served React frontend.
- **CAP-13 (CI Pipeline)**: Every push/PR triggers backend tests, frontend tests + production build, and container image build verification.
- **CAP-14 (AWS)**: Both EC2 quick-deploy script and Terraform ECS Fargate + RDS configuration pass syntax validation and include step-by-step instructions.

---

## 4. Week 12 Day-by-Day Execution Schedule

| Day | Focus | Target Tickets | Exit Gate |
|---|---|---|---|
| **Day 1** | Plan & Architecture | CAP-01, CAP-02, CAP-03 | Scope, diagrams & tickets approved by team |
| **Day 2–3** | Backend, DB & LangGraph | CAP-04 to CAP-08 | API Swagger docs live; LangGraph agent passes tool & memory tests |
| **Day 3–4** | React UI & Integration | CAP-09 to CAP-11 | End-to-end chat, tool inspector & ticket sync working |
| **Day 5** | Docker, CI & AWS | CAP-12 to CAP-14 | Compose up works; CI green; AWS deployment ready |
| **Day 6** | Testing, Docs & Rehearsal | CAP-15 | README finalized; 15-minute live demo rehearsed twice |
