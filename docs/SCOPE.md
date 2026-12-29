# Project Scope — OpsDesk AI (Week 12 Team Capstone Project)

## 1. Executive Summary
**OpsDesk AI** is a full-stack Intelligent Support & Ticket Triage Copilot built for IT/Product support teams. It combines a **React** dashboard, a **FastAPI** backend, a **PostgreSQL** relational database, and a **LangGraph** stateful AI agent equipped with **two tools** and **persistent conversation memory**. The entire stack is containerized with **Docker Compose**, validated by a **GitHub Actions CI pipeline**, and prepared for **AWS deployment**.

## 2. Problem Statement
Support teams juggle two disconnected workflows:
1. Searching fragmented internal runbooks and troubleshooting docs to diagnose issues.
2. Manually creating, triaging, and updating support tickets while losing conversation context across handoffs.

OpsDesk AI unifies these workflows inside one assistant that remembers the conversation thread, looks up authoritative runbooks in PostgreSQL, and creates or updates tickets safely with full tool-call visibility.

## 3. In-Scope Deliverables

| Phase | Deliverable | Artifact / Location |
|---|---|---|
| **Plan & Architecture** | Scope definition | `docs/SCOPE.md` |
| **Plan & Architecture** | System, Agent & ER architecture diagrams | `docs/ARCHITECTURE.md` |
| **Plan & Architecture** | Backlog tickets & team task allocation | `docs/TICKETS_AND_ALLOCATION.md` |
| **Build & Integrate** | FastAPI REST API + OpenAPI docs | `backend/app/` |
| **Build & Integrate** | PostgreSQL schema, ORM & seed data | `backend/app/database.py`, `backend/app/models.py`, `backend/app/seed.py` |
| **Build & Integrate** | LangGraph agent with 2 tools + thread memory | `backend/app/agent/` |
| **Build & Integrate** | React + Vite + TypeScript UI | `frontend/src/` |
| **Deploy & Test** | Docker Compose stack (DB + API + UI) | `docker-compose.yml`, Dockerfiles |
| **Deploy & Test** | CI pipeline (lint, test, build) | `.github/workflows/ci.yml` |
| **Deploy & Test** | AWS deployment (EC2 script + Terraform IaC) | `infra/aws/` |
| **Deploy & Test** | Automated backend & frontend tests | `backend/tests/`, `frontend/src/` |
| **Document & Demo** | Project README & setup guide | `README.md` |
| **Document & Demo** | 15-minute live demonstration runbook | `docs/DEMO_SCRIPT.md` |

## 4. Core Functional Requirements
1. **Ticket Management (CRUD)**: Create, list/filter (status, priority, search), inspect, update, and delete tickets persisted in PostgreSQL.
2. **Knowledge Base Management**: Browse, search, and add troubleshooting runbooks stored in PostgreSQL.
3. **LangGraph AI Copilot**:
   - **Tool 1 (`search_knowledge_base`)**: Searches PostgreSQL runbooks by keyword/category and returns matching guidance.
   - **Tool 2 (`manage_tickets`)**: Lists, retrieves, creates, or updates tickets in PostgreSQL.
   - **Memory (`thread_id` checkpointing)**: Persists multi-turn conversation history via `PostgresSaver` (PostgreSQL) with `MemorySaver` fallback for local tests/in-memory runs.
   - **Provider flexibility**: Supports Google Gemini (`GEMINI_API_KEY`), OpenAI (`OPENAI_API_KEY`), or an automatic built-in deterministic demo planner so the entire LangGraph pipeline runs without external keys.
4. **Observability & Transparency**: Every AI response returns the structured `tool_calls` trace (tool name, arguments, and output) rendered in the React UI.
5. **Overview Metrics**: Live dashboard KPIs (open tickets, critical tickets, resolved tickets, KB articles, active chat threads).

## 5. Out-of-Scope (Future Enhancements)
- Enterprise SSO / OAuth2 RBAC (documented as post-capstone extension)
- Vector embeddings / `pgvector` semantic search (current phase uses structured PostgreSQL keyword + relevance scoring)
- Real-time email / Slack ingestion webhooks
- Multi-region active-active AWS failover

## 6. Success Criteria
- All services boot cleanly with `docker compose up --build`.
- Multi-turn chat demonstrates memory recall across turns on the same `thread_id` and isolation across different threads.
- Both LangGraph tools execute against PostgreSQL and reflect immediately in the React Ticket Board and Knowledge Base views.
- CI pipeline passes backend tests, frontend tests, typecheck, and production build.
- 15-minute live demo executes end-to-end without manual DB intervention.
