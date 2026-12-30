# Free Cloud Deployment Guide (No AWS Required)

This repo includes [render.yaml](../render.yaml) so you can deploy **PostgreSQL + FastAPI + LangGraph + React** on Render's free tier without an AWS account.

## Option 1: Render Blueprint (Recommended — All-in-One)

1. Push your latest code to GitHub (`Dayakar70/capstone-project`).
2. Sign in to https://dashboard.render.com using GitHub.
3. Click **New + → Blueprint** and select **`Dayakar70/capstone-project`**.
4. Render reads `render.yaml` and creates 3 services:
   - `opsdesk-db` (PostgreSQL free tier)
   - `opsdesk-backend` (FastAPI + LangGraph Docker service)
   - `opsdesk-frontend` (React static site)
5. When prompted (or right after creation), set the two cross-linked URLs:
   - On **`opsdesk-backend`**: set `CORS_ORIGINS` to `https://<your-frontend-name>.onrender.com`
   - On **`opsdesk-frontend`**: set `VITE_API_BASE_URL` to `https://<your-backend-name>.onrender.com`, then trigger a **Manual Deploy** on the frontend so Vite bakes in the URL.
   - *(Optional)* Add `GEMINI_API_KEY` or `OPENAI_API_KEY` on `opsdesk-backend`. Without a key, `LLM_PROVIDER=auto` runs the built-in zero-key demo planner.
6. Verify:
   - `https://<your-backend-name>.onrender.com/api/health` → `{"status":"ok","database":"ok",...}`
   - `https://<your-frontend-name>.onrender.com` → full OpsDesk AI UI

> **Note:** Render's backend automatically passes `postgres://...` / `postgresql://...` URLs and a dynamic `PORT`. Both are handled automatically by `backend/app/config.py` and `backend/Dockerfile`. Free web services sleep after 15 minutes of inactivity and wake up in ~30–50 seconds on first request.

## Option 2: Vercel (Frontend) + Neon (PostgreSQL) + Render/Koyeb (Backend)

1. **Database:** Create a free PostgreSQL 16 project at https://neon.tech and copy the connection string.
2. **Backend:** Deploy `backend/Dockerfile` on Render or Koyeb with:
   - `DATABASE_URL=<neon-connection-string>`
   - `CORS_ORIGINS=https://<your-vercel-app>.vercel.app`
   - `LLM_PROVIDER=auto`
3. **Frontend:** Import the repo on https://vercel.com, set **Root Directory** to `frontend`, and add:
   - `VITE_API_BASE_URL=https://<your-backend-url>`

## Option 3: Local Docker Compose + Temporary Public Demo Link

Fastest zero-cloud option for a live capstone presentation:

```powershell
docker compose up --build
```

Then in a second terminal, expose port `80` temporarily with Cloudflare Tunnel:

```powershell
cloudflared tunnel --url http://localhost:80
```
