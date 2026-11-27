---
name: tracking-bridge
description: Use when working on apps/bridge, OSC/VMC/SlimeVR ingestion, WebSocket tracking transport, calibration, or remote tracker mapping into TrackingFrame.
---

# Tracking Bridge Skill

## When to use
- Perubahan `apps/bridge`, adapter OSC/VMC/SlimeVR/ARKit, atau klien WS di web.

## Read first
1. `docs/RULES.md` (kontrak `TrackingFrame`)
2. `docs/ARCHITECTURE.md` (alur bridge)
3. File adapter/protocol target.

## Core rules
- **Browser tidak bisa UDP/OSC.** Bridge lokal wajib.
- Bind default `127.0.0.1`; expose hanya jika user minta eksplisit.
- Normalisasi semua input ke `TrackingFrame` (`packages/shared`). Web tidak parse format vendor mentah.
- Validasi input di boundary; drop/log ringkas untuk packet invalid.
- Jangan log payload tracking per frame secara penuh.

## Mapping checklist
- Identifikasi sumber: `slimevr | vmc | arkit | custom`.
- Peta bone ke nama VRM humanoid; rot quaternion `[x,y,z,w]`.
- Blendshape 0..1; clamp.
- Sertakan `ts`, `meta.calibrated/confidence` bila tersedia.
- Tangani reconnect/stale source (timeout → status).

## SlimeVR/VMC notes
- SlimeVR sering dipakai via OSC (setup VRChat). Tap/forward stream ke bridge, jangan ganggu alur ke VRChat jika user masih pakai. Mapping ID 1-8/head sudah ada di `adapters/osc.ts` dan `docs/TRACKERS.md`.
- VMC adalah jalur umum untuk app VTubing lain; adapter generik + alias bone MMD sudah ada. Profil diatur via `OSC_PROFILE=auto|vmc|slimevr`.
- Sediakan kalibrasi (T-pose/offset) karena orientasi tulang sering beda antar sumber.

## Verify
- Unit test parser/mapping bila ada.
- Manual: kirim packet contoh → WS menerima `TrackingFrame` valid → web menerapkan pose.
