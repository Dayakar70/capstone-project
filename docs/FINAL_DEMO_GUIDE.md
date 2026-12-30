# Final Demo Guide - OpsDesk AI

Use this guide for a 15-minute presentation. The live deployment is:

- Frontend: https://opsdesk-frontend-0x5s.onrender.com
- Backend health: https://opsdesk-backend-uznn.onrender.com/api/health
- Swagger: https://opsdesk-backend-uznn.onrender.com/docs

## 1. Before Demo

1. Open the frontend URL and wait for the dashboard to load.
2. Confirm Runtime Status shows:
   - LLM Mode: `demo`
   - Memory: `postgres`
3. Open `/api/health` in another tab and confirm `status: ok` and `database: ok`.
4. Open Swagger and keep it ready.
5. Open the GitHub repository and CI workflow.
6. Keep a backup local app ready on `http://localhost:5173` if internet is slow.

## 2. Introduce Project

Say:

> OpsDesk AI is an intelligent support and ticket triage copilot. It uses React, FastAPI, PostgreSQL, and LangGraph. The agent can search runbooks and create or update support tickets.

Show the sidebar:

- AI Copilot
- Tickets
- Knowledge Base
- Capstone Matrix

## 3. Show Dashboard

Point out:

- Open tickets
- Critical tickets
- Resolved tickets
- Knowledge base runbooks
- Runtime provider
- PostgreSQL memory

## 4. Demonstrate AI Copilot

Open **AI Copilot** and use these prompts in order.

### Prompt 1

```text
Hi, my name is Priya
```

Explain that the conversation is stored in a thread.

### Prompt 2

```text
Search the runbook for Postgres pool timeout and create a critical ticket for that
```

Explain:

- Agent searches the knowledge base.
- Agent creates a ticket.
- Tool call details are available in the chat.

### Prompt 3

```text
Mark it resolved please
```

Explain that the agent remembers the previously created ticket without requiring the ticket ID again.

### Prompt 4

```text
What is my name?
```

Expected answer: Priya.

Click **New Thread**, then ask:

```text
What is my name?
```

Explain that a new thread does not share the previous thread's memory.

## 5. Show Tickets

Open **Tickets**.

Show:

- Created ticket
- Priority
- Category
- Status
- Ticket details

If needed, change a ticket status from the UI.

## 6. Show Knowledge Base

Open **Knowledge Base**.

Search for:

```text
vpn
```

or:

```text
502
```

Explain that the LangGraph agent uses the knowledge base tool against PostgreSQL.

## 7. Show Swagger

Open:

https://opsdesk-backend-uznn.onrender.com/docs

Demonstrate:

- `GET /api/health`
- `GET /api/metrics`
- `GET /api/tickets`
- `GET /api/kb`

Explain that Swagger provides interactive REST API documentation.

## 8. Show Database

Explain:

- Render PostgreSQL stores application data.
- Local Docker PostgreSQL is available for development.
- LangGraph checkpoint tables store conversation memory.

For local pgAdmin:

- Host: `localhost`
- Port: `5433`
- Database: `opsdesk`
- Username: `opsdesk`
- Password: `opsdesk_pass`

For Render database:

- Use Render Dashboard -> `opsdesk-db` -> Connections.
- Use the External Database URL or connection fields.

## 9. Show Architecture

Open [ARCHITECTURE.md](ARCHITECTURE.md).

Explain:

```text
React -> FastAPI -> LangGraph -> PostgreSQL
```

Main pieces:

- FastAPI REST API
- PostgreSQL database
- LangGraph agent
- `search_knowledge_base` tool
- `manage_tickets` tool
- Thread checkpoint memory
- React frontend

## 10. Show Tests and CI

Open `.github/workflows/ci.yml`.

Explain that CI runs:

- Ruff backend lint
- Backend pytest
- Frontend TypeScript check
- Vitest tests
- Frontend production build
- Docker Compose build

## 11. Final Summary

Say:

> The project is deployed on Render using free-tier PostgreSQL, backend, and frontend services. The system supports real database CRUD, agent tools, persistent thread memory, Swagger APIs, tests, Docker Compose, CI, and deployment documentation.
