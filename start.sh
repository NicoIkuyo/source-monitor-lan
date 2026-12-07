#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
PORT="${PORT:-8080}"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js 18+ is required."
  exit 1
fi

echo "Starting source monitor LAN server on port ${PORT} ..."
echo "Open http://localhost:${PORT}/ in your browser."
PORT="${PORT}" node server.js
