# vtuber-web

Aplikasi web VTubing ringan berbasis **VRM** dengan input tracking fleksibel (kamera / SlimeVR / aplikasi lain) dan opsi broadcast ke **MediaMTX**.

## Tujuan MVP
- Render avatar **VRM** di browser (Three.js + `@pixiv/three-vrm`).
- Input tracking:
  - **Kamera**: MediaPipe (face/pose/hands) + Kalidokit.
  - **SlimeVR / FBT lain**: OSC/VMC via bridge lokal → WebSocket.
  - Sumber lain: adapter WebSocket/bridge yang sama (ARKit, VMC app, dll).
- Gabung sumber: blending/prioritas per bagian tubuh + kalibrasi.
- Broadcast: OBS Browser Source → MediaMTX (default), opsi WHIP/WebRTC langsung (fase lanjut).
- Background/world: **glTF/GLB/HDRI** (bukan world VRChat; VRChat world tidak didukung langsung).

## Struktur
```text
vtuber-web/
  apps/
    web/                 # Frontend web VTuber (Vite + TS + Three.js)
      src/
        avatar/          # VRM load, retarget, expression
        tracking/        # camera tracker, remote tracker client
        scene/           # renderer, lights, world/background loader
        ui/              # controls, calibration, source mapping
        stream/          # capture/publish hooks (WHIP optional)
    bridge/              # Bridge lokal OSC/UDP/VMC -> WebSocket
      src/
        inputs/          # osc, vmc, arkit/custom adapters
        ws/              # websocket server + message schema
  packages/
    shared/              # tipe pesan, konstanta bone/blendshape, util
  docs/                  # arsitektur, aturan, task
  scripts/               # dev/run helper
  .opencode/skills/      # skill lokal untuk efisiensi agent
```

## Jalur cepat
1. **Web saja (kamera):** jalankan `apps/web`, pilih kamera, load VRM.
2. **Tambah FBT:** jalankan `apps/bridge`, arahkan SlimeVR/app VMC ke bridge, hubungkan web ke WS bridge.
3. **Broadcast:** buka web di OBS Browser Source → stream ke MediaMTX.

## Dokumen
- `docs/ARCHITECTURE.md` — komponen & alur data.
- `docs/RULES.md` — aturan kerja/implementasi (wajib).
- `docs/STREAMING.md` — panduan OBS→MediaMTX dan WHIP opsional.
- `docs/TRACKERS.md` — setup SlimeVR/VMC, mapping tracker, kalibrasi.
- `docs/SMOKE.md` — checklist uji manual.
- `docs/TASKS.md` — backlog MVP.
- `docs/HANDOFF.md` — status terbaru untuk agent berikutnya.
- `AGENTS.md` — instruksi agent ringkas (hemat token).
