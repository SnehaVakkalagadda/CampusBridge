#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Starting CampusBridge Backend (FastAPI + SQLite) on http://127.0.0.1:8000 ..."
cd "$ROOT_DIR/backend"
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload &
BACK_PID=$!

echo "Starting CampusBridge Frontend (Vite React) on http://127.0.0.1:5173 ..."
cd "$ROOT_DIR/frontend"
npm run dev -- --host 127.0.0.1 --port 5173 &
FRONT_PID=$!

cleanup() {
  echo "Stopping CampusBridge servers..."
  kill $BACK_PID $FRONT_PID 2>/dev/null || true
}
trap cleanup EXIT

wait
