# 15-Minute Live Demonstration Script — SmartSupport AI

Use this minute-by-minute runbook to showcase every feature of **SmartSupport AI** (FastAPI + PostgreSQL 16 + React + TypeScript + LangGraph) smoothly and confidently.

## Pre-Demo Checklist (3 minutes before presenting)
- Start the full stack:
  ```powershell
  cd D:\opsdesk-ai-capstone
  docker compose up --build -d
  ```
- Open these tabs side-by-side:
  1. `http://localhost` (or `http://localhost:5173` in local dev) — **SmartSupport AI**
  2. `http://localhost:8000/docs` — **FastAPI Swagger UI**
  3. **pgAdmin** connected to `localhost:5433` / database `opsdesk` (optional live DB proof)
- Verify `/api/health` returns `{"status": "ok", "database": "ok", ...}`.

### Demo Login Accounts (PostgreSQL seeded)
| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@smartsupport.ai` | `Admin123!` |
| **Support Lead** | `lead@smartsupport.ai` | `Lead123!` |
| **Agent** | `agent@smartsupport.ai` | `Agent123!` |
| **Customer** | `customer@acme.com` | `Customer123!` |

---

## Minute-by-Minute Runbook

### 0:00 – 1:30 | Problem Statement & Login Experience
- Show the **Dark Mode / Light Mode** toggle on the split-screen Login page.
- Explain the unified role-based architecture:
  - **One smart Sign In screen** routes users automatically based on their JWT role (`admin`, `lead`, `agent` → Staff Console; `customer` → Help Portal).
  - **Customer Sign Up** is strictly restricted to the `customer` role (nobody can self-register as Admin).
- Click **`Customer`** (1-click demo login) to start the real end-to-end story.

### 1:30 – 3:30 | Customer Self-Service Help Portal
- Submit a new ticket from **Submit Request** (e.g., *"VPN disconnects every 10 minutes"*, Category: `VPN & Connectivity`, Priority: `High`).
- Switch to **My Tickets** and point out:
  - Live progress tracker (`Submitted → In Progress → Resolved`).
  - Only **this customer's own tickets** are visible (strict backend isolation).
- Briefly open **Help Center** to show read-only self-service guides.
- Click **`Sign Out`**.

### 3:30 – 6:30 | Staff Console — Tickets, Two-Way Comments & Bulk Actions
- Click **`Admin`** (1-click login) to enter the **Staff Console**.
- Point out the sleek sidebar (`WORKSPACE`: Ask AI, Tickets, Knowledge Base; `OPERATIONS`: Analytics, Team & SLA) and the **All Systems Live** mini queue card.
- Click the **`Open Tickets`** KPI card → automatically navigates to **Tickets** with the `Open` filter active.
- Click the **customer's newly created ticket** to open the slide-over **Edit Incident Details** drawer:
  - Assign it to **Rahul Menon** and set status to **In Progress**, then click **Save Changes**.
  - Scroll down to **Conversation & Notes**:
    - Post a **Public Reply**: *"We are investigating your VPN timeout now."*
    - Switch to **Internal Note** (yellow private lock badge): *"Checking APAC gateway pool logs."*
- Select 2+ tickets with the **checkboxes** → show the **Bulk Action Bar** (Bulk Assign, In Progress, Mark Resolved, Admin Delete).
- Click **`Export Excel`** and open the downloaded **`.xlsx` workbook** to show:
  - Branded banner, KPI cards, color-coded Status/Priority badges, frozen AutoFilter header, dynamic row heights, and **Sheet 2 (`Summary`) with a native Excel bar chart**.

### 6:30 – 9:30 | Ask AI Assistant (LangGraph + Tool Traces + Insights)
- Switch to **`Ask AI`**.
- Run these quick prompt chips in sequence:
  1. **`Show queue summary`** → Total tickets, Resolution Rate %, Active Critical, Unassigned count, Top Category.
  2. **`Check SLA breaches`** → Real `created_at` age vs SLA targets (`Critical 1h`, `High 4h`, `Medium 24h`, `Low 72h`).
  3. **`Show unassigned tickets`** → Lists unassigned cases with actionable tips.
  4. **`Search the runbook for Postgres pool timeout`** → Expand **`Tool called: search_knowledge_base`** to show real JSON **Arguments** & **Output** from PostgreSQL!
  5. **`Customer portal tickets`** → Shows tickets submitted through the Customer Portal with reporter emails.
- Point out **Chat History** search, inline rename, collapsible sidebar, and **`Export`** (`.md` transcript).

### 9:30 – 11:30 | Knowledge Base, Analytics, Team & SLA + Power-User UX
- **Knowledge Base:** Click category filter pills (`Database`, `Network`, `Security`…), click a runbook card to show the **numbered step-by-step checklist**, **`Copy Steps`**, **`Ask AI`**, and **Edit / Delete**.
- **Analytics:** Show the **Resolution Rate SVG gauge**, Status/Priority/Category charts, and **Active Escalations** (click jumps directly to the ticket drawer).
- **Team & SLA:** Show the 4 SLA policy cards, stacked **Team Workload** bars, and **`+ Add Assignee`** (persisted directly to PostgreSQL `team_members`).
- **Power-User Extras:**
  - Click **`Search…`** in the top bar (or press `Ctrl + K`) to jump to any ticket, runbook, or action instantly.
  - Click the **Notification Bell** to show live SLA breach & unassigned customer alerts.
  - Toggle **Light / Dark Mode**.

### 11:30 – 13:00 | Privacy Verification (Public Reply vs Internal Note)
- **`Sign Out`** → log back in as **`Customer`**.
- Open **My Tickets** → click **`View & Reply`** on the ticket updated earlier:
  - Status is now **In Progress**.
  - **Public Reply** is visible ✅
  - **Private Internal Note** is **completely hidden** (enforced on the FastAPI backend + verified by `pytest`)!
- Also note **Agent** role hides destructive Delete, Clear All, and Export Excel actions (`403 Forbidden` on backend).

### 13:00 – 14:15 | Architecture, Swagger & Automated Tests
- Open **`http://localhost:8000/docs`** to show all REST endpoints (`/api/auth`, `/api/tickets`, `/api/tickets/export`, `/api/tickets/{id}/comments`, `/api/team`, `/api/kb`, `/api/chat`).
- Mention automated test coverage:
  - **Backend (`backend/`):** `ruff check` clean + **`pytest` 15/15 passing** (CRUD, LangGraph tools/memory, JWT Auth, RBAC `403`, Public vs Internal comment isolation).
  - **Frontend (`frontend/`):** TypeScript + Vite build + Vitest component tests.

### 14:15 – 15:00 | Wrap-Up & Q&A
- Recap strengths: full-stack real PostgreSQL persistence, zero-key resilient AI Copilot with transparent tool traces, role-based security, two-way customer communication, executive Excel reporting, and one-command Docker deployment (`docker compose up --build -d`).
