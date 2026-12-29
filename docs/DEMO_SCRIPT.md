# 15-Minute Live Demonstration Script — OpsDesk AI

Use this minute-by-minute runbook to present every deliverable of the **Week 12 Team Capstone Project** smoothly.

## Pre-Demo Checklist (5 minutes before presenting)
- Run `docker compose up --build` (or confirm your deployed AWS EC2 URL is reachable).
- Open these tabs side-by-side:
  1. `http://localhost` (React UI — AI Copilot)
  2. `http://localhost:8000/docs` (FastAPI Swagger UI)
  3. GitHub repository Actions tab (`.github/workflows/ci.yml`)
  4. `docs/ARCHITECTURE.md` diagram preview
- Confirm `/api/health` returns `{"status": "ok", "database": "ok", ...}`.

---

## Minute-by-Minute Runbook

### 0:00 – 2:00 | Problem, Scope & Team Allocation (Member A)
- Introduce **OpsDesk AI** (Intelligent Support & Ticket Triage Copilot).
- Briefly walk through `docs/SCOPE.md` and `docs/TICKETS_AND_ALLOCATION.md`:
  - 4-member ownership split (Backend, AI/LangGraph, Frontend, DevOps/QA).
  - 15 sprint tickets totaling 55 story points.
- Show the **Capstone Matrix** tab inside the React app.

### 2:00 – 4:00 | Architecture Walkthrough (Member A & Member B)
- Open `docs/ARCHITECTURE.md` and point to:
  1. Request path: **React (Nginx) → FastAPI → SQLAlchemy → PostgreSQL 16**.
  2. LangGraph `StateGraph`: `START → agent → tools_condition → ToolNode → agent → END`.
  3. Two PostgreSQL-backed tools: `search_knowledge_base` and `manage_tickets`.
  4. Thread checkpoint memory (`PostgresSaver` on PostgreSQL, `MemorySaver` in unit tests).

### 4:00 – 9:00 | Live React + LangGraph Demo (Member B & Member C)
Stay on the **AI Copilot** tab and run these **5 prompts in sequence** on the same thread:

1. **Introduce memory context:**  
   `Hi, my name is Priya`  
   *Point out:* Agent saves the name in the thread's LangGraph checkpoint.

2. **Compound dual-tool invocation (KB search + Ticket creation):**  
   `Search the runbook for Postgres pool timeout and create a critical ticket for that`  
   *Point out:* Expand **both** Tool-Call Inspector cards showing `search_knowledge_base` and `manage_tickets` arguments and real JSON outputs from PostgreSQL.

3. **Multi-turn memory reference:**  
   `Mark it resolved please`  
   *Point out:* Notice we didn't repeat the ticket ID — LangGraph recalled the last ticket from checkpoint memory and updated it in PostgreSQL!

4. **Verify memory recall & isolation:**  
   `What is my name?` → returns **Priya**.  
   Click **New Thread** and ask `What is my name?` → confirms Thread B does **not** leak Thread A's memory.

5. **Show live UI sync:**  
   - Switch to **Tickets** tab → show the newly created & resolved ticket persisted in PostgreSQL, filter by priority, and toggle a status dropdown.
   - Switch to **Knowledge Base** tab → search `vpn` or `502` to show the exact runbooks queried by Tool 1.

### 9:00 – 10:30 | FastAPI & Swagger Inspection (Member A)
- Open `http://localhost:8000/docs`.
- Execute `GET /api/health` and `GET /api/metrics` live to verify DB connectivity, LLM mode, memory backend, and KPI counts.

### 10:30 – 12:30 | Docker Compose, Tests & CI Pipeline (Member D)
- Show `docker-compose.yml` highlighting the `pg_isready` health check dependency chain (`db → backend → frontend`).
- Show `.github/workflows/ci.yml`: Ruff lint, `pytest`, TypeScript check, Vitest, Vite production build, and `docker compose build`.
- Optionally run `pytest -v` in terminal or display the latest green GitHub Actions run.

### 12:30 – 13:45 | AWS Deployment Walkthrough (Member D)
- Open `infra/aws/AWS_DEPLOYMENT.md`:
  - **Option A:** One-command EC2 + Docker Compose script (`infra/aws/deploy-ec2.sh`).
  - **Option B:** Production Terraform templates (`infra/aws/terraform/`) for ECR, RDS PostgreSQL 16, security groups, and ECS Fargate.
- Mention cost hygiene (`terraform destroy` after demo).

### 13:45 – 15:00 | Wrap-Up & Q&A (All Members)
- Recap key strengths: real PostgreSQL persistence, transparent tool-call tracing, zero-key demo resilience + optional Gemini/OpenAI drop-in, automated CI/CD, and production-ready AWS templates.
- Mention next-phase roadmap (`pgvector` semantic search, OAuth2/SSO RBAC, Slack/email ingestion).

---

## Backup Plan if Live LLM Rate-Limits or Wi-Fi Drops
- Set `LLM_PROVIDER=demo` in `.env` and restart the backend container: the full LangGraph `StateGraph`, both PostgreSQL tools, and persistent thread memory continue working 100% offline.
