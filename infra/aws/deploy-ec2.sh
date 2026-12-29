#!/usr/bin/env bash
set -euo pipefail

# One-command EC2 bootstrap + deploy script for OpsDesk AI (Amazon Linux 2023 or Ubuntu 22.04+)
# Usage:
#   chmod +x infra/aws/deploy-ec2.sh
#   ./infra/aws/deploy-ec2.sh

APP_DIR="${APP_DIR:-$(pwd)}"

echo "==> Checking Docker installation..."
if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  if command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update -y
    sudo apt-get install -y docker.io docker-compose-plugin
    sudo systemctl enable --now docker
    sudo usermod -aG docker "$USER" || true
  elif command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y docker
    sudo systemctl enable --now docker
    sudo usermod -aG docker "$USER" || true
  fi
fi

cd "$APP_DIR"
if [ ! -f .env ]; then
  echo "==> Creating .env from .env.example (update POSTGRES_PASSWORD & optional LLM keys!)"
  cp .env.example .env
fi

echo "==> Building and launching OpsDesk AI stack..."
docker compose up -d --build

echo "==> Waiting for backend health check..."
HEALTH_OK=false
for attempt in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8000/api/health; then
    echo ""
    HEALTH_OK=true
    break
  fi
  echo "    Attempt ${attempt}/30: backend not ready yet, retrying in 3s..."
  sleep 3
done

if [ "$HEALTH_OK" != "true" ]; then
  echo "ERROR: Backend health check failed after 90s. Check logs with: docker compose logs backend" >&2
  exit 1
fi

echo "==> Deployment complete! Open http://<EC2-PUBLIC-IP> in your browser."
