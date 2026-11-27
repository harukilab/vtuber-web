#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

trap 'kill 0' EXIT INT TERM
npm run dev:bridge &
npm run dev:web &
wait
