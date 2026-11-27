# TASKS — MVP vtuber-web

## Fase 0 — Fondasi
- [x] Init workspace (npm workspaces), TS strict base.
- [x] Buat `packages/shared`: `TrackingFrame` + validator zod.
- [x] Buat config env contoh (`.env.example`) untuk web & bridge.
- [ ] Lint/format minimal (opsional, belum).

## Fase 1 — Web VRM dasar
- [x] Scaffold `apps/web` (Vite + TS).
- [x] Scene Three.js + loader VRM (`@pixiv/three-vrm`).
- [x] UI dasar: load VRM dari web, reset pose, status panel.
- [x] Reset camera control terpisah.
- [x] Load background glTF/GLB/HDR (upload dari web) + clear background.

## Fase 2 — Tracking kamera
- [x] Integrasi MediaPipe Tasks Vision (face/pose/hands) - MVP.
- [x] Solver Kalidokit -> VRM humanoid bones + blendshapes - MVP dasar.
- [ ] Toggle sumber: face only / upper body / full (sebatas kamera).
- [ ] Kalibrasi kamera & smoothing (ada slerp dasar, belum UI kalibrasi).

## Fase 3 — Bridge remote tracking
- [x] Scaffold `apps/bridge` (Node+TS, ws server).
- [x] Adapter input OSC/VMC generic dasar (`/VMC/Ext/Bone/Pos`, `/VMC/Ext/Blend/Val`) + mapping ke `TrackingFrame`.
- [x] Adapter SlimeVR (profil OSC SlimeVR/VRChat trackers + mapping ID 1-8/head).
- [x] Web client WebSocket + status koneksi/reconnect dasar.
- [x] Kalibrasi remote (T-pose align, offset rotasi per bone).

## Fase 4 — Blending & kontrol
- [x] Source manager MVP: preset `camera|remote|hybrid` + freshness fallback (1.5s).
- [x] Fallback dasar saat sumber stale/disconnect (frame stale diabaikan).
- [x] UI mapping sumber per bagian tubuh (face/head/spine/arms/legs: auto|camera|remote).
- [x] Preset: camera-only, remote-only, hybrid.
- [x] Indikator umur frame (stale) + FPS di panel.

## Fase 5 — Broadcast / MediaMTX
- [x] Panduan OBS Browser Source + output ke MediaMTX (RTMP/WHIP) di `docs/STREAMING.md`.
- [x] (Opsional) WHIP publisher dari `canvas.captureStream()` ke MediaMTX, feature-flag `VITE_ENABLE_WHIP`.
- [x] Indikator status stream di panel.

## Fase 6 — Hardening
- [x] Smoke test manual checklist (`docs/SMOKE.md`).
- [x] Indikator FPS + umur frame tracking (profiling ringkas).
- [x] Dokumentasi setup SlimeVR/VMC app lain (`docs/TRACKERS.md`).
- [x] Script dev/start (`npm run dev`, `npm run start:web`).
- [ ] Profiling mendalam (latency end-to-end, drop frame) dengan device nyata.
