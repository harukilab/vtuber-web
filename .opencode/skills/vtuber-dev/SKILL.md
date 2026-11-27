---
name: vtuber-dev
description: Use when implementing or modifying the vtuber-web app (VRM rendering, camera tracking, source blending, UI, project structure). Provides repo-specific workflow and constraints.
---

# vtuber-web Dev Skill

## When to use
- Perubahan di `apps/web`, `packages/shared`, atau integrasi kamera/VRM/blending.

## Read first (minimal)
1. `docs/RULES.md`
2. `docs/ARCHITECTURE.md`
3. File target saja.

## Repo constraints
- VRM via `@pixiv/three-vrm` + Three.js.
- Camera tracking: MediaPipe + Kalidokit.
- Remote tracking masuk sebagai `TrackingFrame` dari WebSocket bridge, bukan OSC mentah.
- VRChat world tidak didukung; background glTF/GLB/HDRI.
- Broadcast default OBS → MediaMTX; WHIP opsional/feature-flag.

## Workflow
1. **Identifikasi layer:** input tracking / solver / retarget / render / UI / stream.
2. **Cek kontrak:** gunakan tipe dari `packages/shared`; jangan buat duplikat.
3. **Implement kecil:** satu concern per patch.
4. **Verifikasi:** jalankan cek terdekat (mis. `npm run -w apps/web typecheck` atau build).
5. **Laporkan:** file, perilaku, verifikasi, asumsi.

## Pitfalls
- Jangan tulis bone sama dari dua sumber tanpa priority/blend rule.
- Jangan alokasi objek berat di render loop.
- Jangan hardcode URL/port; pakai config/env.
- Saat tambah field `TrackingFrame`, update shared + docs + validator.
