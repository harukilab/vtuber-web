---
name: streaming
description: Use when configuring or implementing broadcast/output from vtuber-web to MediaMTX, OBS Browser Source workflow, or optional WHIP/WebRTC publishing.
---

# Streaming Skill (MediaMTX)

## When to use
- Setup/ubah alur broadcast ke MediaMTX, OBS capture, atau WHIP dari browser.

## Read first
1. `docs/RULES.md`
2. `docs/ARCHITECTURE.md` bagian Broadcast

## Default path (pilih ini kecuali user minta lain)
- Jalankan web app → **OBS Browser Source** → OBS stream/record ke **MediaMTX**.
- Alasan: paling stabil, minim perubahan kode, dukung RTMP/SRT/WHIP output dari sisi OBS sesuai kebutuhan.

## Opsi langsung dari browser (lanjut/opsional)
- `canvas.captureStream()` + `RTCPeerConnection` → publish **WHIP** ke endpoint MediaMTX.
- Harus feature-flagged; tangani error signaling, reconnect, dan status UI.
- Perhatikan codec/bitrate/FPS; browser support bervariasi.

## Rules
- Jangan hardcode URL/credential MediaMTX; pakai env/config.
- Jangan klaim dukungan RTMP langsung dari browser tanpa server/bridge khusus.
- Verifikasi dengan cek playback/ingest di MediaMTX dan status koneksi.

## Checklist konfigurasi
- MediaMTX jalan dan path ingest diketahui.
- OBS: Browser Source menunjuk URL web, resolusi/FPS sesuai, audio jika perlu.
- CORS/auth/HTTPS dipertimbangkan jika publish WHIP dari origin browser.
