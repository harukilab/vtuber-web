#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

BIN="${MEDIAMTX_BIN:-mediamtx}"
if [ "$BIN" = "mediamtx" ] && [ -x "$PWD/mediamtx/mediamtx" ]; then
  BIN="$PWD/mediamtx/mediamtx"
fi
if ! command -v "$BIN" >/dev/null 2>&1 && [ ! -x "$BIN" ]; then
  echo "[mediamtx] binary '$BIN' tidak ditemukan." >&2
  echo "[mediamtx] install MediaMTX lalu set MEDIAMTX_BIN=/path/ke/mediamtx" >&2
  echo "[mediamtx] referensi: https://mediamtx.org/docs/installation" >&2
  exit 1
fi

echo "[mediamtx] memakai config $PWD/mediamtx.yml"
echo "[mediamtx] RTMP :1935 | HLS :8888 | WebRTC :8889 | path live/stream"
exec "$BIN" mediamtx.yml
