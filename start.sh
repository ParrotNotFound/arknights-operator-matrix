#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "[error] Node.js / npm was not found."
  echo "        Install Node.js 20.19+ from https://nodejs.org/"
  exit 1
fi

if [ ! -x "node_modules/.bin/vite" ]; then
  echo "[setup] Installing dependencies..."
  npm install
fi

echo "[run] Starting dev server..."
npm run dev -- --host 127.0.0.1 --open
