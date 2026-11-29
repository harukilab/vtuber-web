# HANDOFF — vtuber-web

> Catatan untuk agent berikutnya. Update file ini setiap selesai task signifikan. Jaga ringkas & faktual.

## Status
- **Tanggal update**: 2026-11-29
- **Fase**: 3/4/6 lanjutan — **selesai untuk MVP ringkas**; runtime device belum diuji.
- **Ringkasan**: SlimeVR VRChat OSC + VMC mapping nyata, kalibrasi offset T-pose, per-part source override, indikator stale/FPS, unit test parser, docs tracker/smoke, dan script dev/start sudah ditambahkan. Typecheck + build + test lulus.

## Selesai
- [x] Fase 0: workspace npm, TS strict, shared `TrackingFrame` + validator zod, env example.
- [x] Fase 1: upload VRM dari web, background `.glb/.gltf/.hdr`, reset pose/camera, clear BG, status panel.
- [x] Fase 2 awal: MediaPipe Face/Pose/Hand + Kalidokit → `TrackingFrame(camera)` → VRM.
- [x] Fase 3: bridge WS + adapter VMC generik + adapter SlimeVR/VRChat OSC (ID 1-8/head) + kalibrasi offset rotasi.
- [x] Fase 4: blender `camera|remote|hybrid`, freshness 1.5s, per-part override (face/head/spine/arms/legs), indikator stale + FPS.
- [x] Fase 5: WHIP opsional feature-flagged + panduan OBS→MediaMTX di `docs/STREAMING.md`.
- [x] Fase 6 (sebagian): `docs/TRACKERS.md`, `docs/SMOKE.md`, `npm run dev`, `npm run start:web`, unit test mapping OSC.
- [x] Split controller/output: `?controller=1` matikan render 3D + relay frame hasil blending via bridge (`tracking.relay`, `role=output`) ke `?obs=1` untuk OBS Browser Source → MediaMTX.
- [x] VRM tersimpan di server bridge (`POST/GET /api/vrm`, `storage/vrm/model.vrm`), auto-load di semua halaman tanpa upload ulang.
- [x] Background/HDR tersimpan di server (`POST/GET /api/background`), auto-load di semua halaman.
- [x] Siap livestream: `mediamtx.yml` + `npm run start:mediamtx`, throttle relay 30 Hz, FPS cap 30, auto-start kamera, indikator relay.
- [x] Mode HTTPS (`npm run dev:https`) + proxy Vite `/ws` dan `/api` untuk Browser Source yang memblokir cleartext HTTP.

## Sedang dikerjakan
- [ ] Tidak ada task aktif; verifikasi selesai sampai batas environment ini.

## Belum dikerjakan (prioritas)
1. **Fase 2 lanjutan**: tuning mapping Kalidokit→VRM, smoothing/kalibrasi kamera, toggle face/upper/full.
2. **IK/retargeting lanjutan**: root translation, foot planting, kalibrasi skala tinggi badan (sekarang hanya offset rotasi remote).
3. **Fase 6 lanjutan**: profiling end-to-end dengan device nyata, latency tracking, optimasi chunk Three.js.
4. **Uji runtime**: webcam, SlimeVR/VMC asli, MediaMTX WHIP/OBS.

## Keputusan/aturan penting (jangan dilanggar)
- Baca `docs/RULES.md` sebelum ubah kode.
- `TrackingFrame`, `BODY_PARTS`, `TRACKING_FRESHNESS_MS` hanya di `packages/shared`; jangan duplikasi/schema lokal.
- Browser **tidak bisa UDP/OSC**; sumber OSC/VMC lewat `apps/bridge`.
- Bridge OSC default `127.0.0.1:9000`, `OSC_PROFILE=auto|vmc|slimevr`.
- SlimeVR tracker ID mapping mengikuti `VRCOSCHandler.getVRCOSCTrackersId()`; jangan diubah.
- **VRChat world tidak bisa diload langsung**; pakai glTF/GLB/HDRI.
- Broadcast default **OBS Browser Source → MediaMTX**; WHIP opsional/feature-flag (`VITE_ENABLE_WHIP=true`).
- No secrets di git; config via env.

## Cara lanjut cepat (untuk agent baru)
1. Baca: `AGENTS.md` → `docs/HANDOFF.md` → `docs/RULES.md` → `docs/TASKS.md`.
2. Baca skill lokal sesuai scope: `.opencode/skills/{vtuber-dev,tracking-bridge,streaming}/SKILL.md`.
3. Cek file yang baru berubah; jangan eksplorasi luas.
4. Jalankan verifikasi terdekat setelah edit (`npm run typecheck`, `npm test`, build bila perlu).
5. Update bagian **Status/Selesai/Sedang/Blokir** di file ini.

## Verifikasi saat ini
- `npm run typecheck` — **lulus** (semua workspace).
- `npm test` — **lulus** (4 test mapping SlimeVR/VMC di bridge).
- `npm run smoke:bridge` — **lulus** (WS+OSC sample; frames `slimevr,vmc` diterima).
- `npm run -w @vtuber-web/web build` — **lulus** (warning chunk >500 kB wajar untuk Three.js).
- Smoke relay WS bridge — **lulus**: relay hanya ke `role=output`, frame mentah hanya ke controller.
- Smoke upload/fetch VRM bridge HTTP — **lulus** (`POST` lalu `GET /api/vrm` mengembalikan bytes yang sama).
- Endpoint WHIP dan device nyata belum diuji runtime: MediaMTX tidak berjalan saat verifikasi.

## Blokir / risiko
- `npm install` biasa gagal ERESOLVE; gunakan `--legacy-peer-deps`.
- `/root/vtuber-web` bukan git repo; perubahan belum ter-commit/track.
- Mapping rotasi SlimeVR memakai invers sign-flip resmi SlimeVR; tetap butuh kalibrasi T-pose dan uji device.
- Tidak ada IK/root translation; remote FBT dipakai sebagai rotasi bone + offset, bukan solved full-body IK.
- Performa real-time perlu profiling device nyata (target MVP ~30 FPS).
- WHIP browser tergantung browser/codec/CORS/HTTPS; tetap opsional.

## Catatan perubahan
- 2026-11-23: Inisialisasi repo, docs, skill, kontrak shared.
- 2026-11-23: Fondasi workspace + web VRM scaffold + bridge WS scaffold.
- 2026-11-23: Fase 1 upload VRM/background/reset.
- 2026-11-23: Fase 2 kamera MediaPipe+Kalidokit.
- 2026-11-23: Fase 3 bridge OSC/VMC dasar; Fase 4 blender + source mode; Fase 5 WHIP.
- 2026-11-23: SlimeVR VRChat OSC mapping + VMC alias/root, kalibrasi remote, per-part override, stale/FPS UI, unit test, docs TRACKERS/SMOKE, script dev.
- 2026-11-29: Mode controller terpisah (render off) + relay `tracking.relay` lewat bridge ke halaman output/OBS; VRM disimpan di server bridge.
- 2026-11-29: Kesediaan livestream — background server, MediaMTX config/script, throttle 30 Hz, FPS cap, auto camera, indikator relay.
