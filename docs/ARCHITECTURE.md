# Arsitektur vtuber-web

## 1. Komponen
- **apps/web**: aplikasi browser. Render VRM, baca kamera, terima data tracking remote, blending, UI kalibrasi, load background.
- **apps/bridge**: proses lokal Node.js. Terima OSC/UDP/VMC/ARKit-like packet, normalisasi, kirim ke web via WebSocket.
- **packages/shared**: schema pesan, nama bone/blendshape, util mapping.
- **MediaMTX (eksternal)**: server ingest/distribusi stream. Default ingest dari OBS; opsi WHIP langsung dari web.
- **Bridge HTTP**: endpoint `POST/GET /api/vrm` dan `/api/background` untuk menyimpan VRM/background yang di-upload sekali (`storage/vrm/`), diambil ulang oleh semua halaman.

## 2. Alur data

### A. Kamera saja
```text
Webcam -> MediaPipe -> Kalidokit solver -> VRM rig (three-vrm) -> Canvas -> OBS/Browser
```

### B. SlimeVR / VMC / app lain
```text
Tracker app -> OSC/UDP (VMC/SlimeVR) -> Bridge (normalize) -> WebSocket -> Web app -> VRM rig -> Canvas
```

### C. Gabungan
```text
Camera  ─┐
         ├─ Source Manager/Blender (priority per body part) -> VRM rig -> Canvas
Remote ──┘
```

### D. Broadcast
```text
Canvas -> OBS Browser Source -> RTMP/SRT/WHIP? -> MediaMTX
Canvas.captureStream() -> WHIP (opsional, fase lanjut) -> MediaMTX
```

### E. Controller terpisah + halaman output OBS (disarankan saat render controller dimatikan)
```text
[?controller=1]  kamera/bridge -> Blender -> TrackingFrame(final)
      |  WS: { type: "tracking.relay", frame }
      v
apps/bridge (fan-out role=output)
      |
      v
[?obs=1]  terima frame final -> VRM -> Canvas -> OBS Browser Source -> WHIP/RTMP -> MediaMTX
```
- `?controller=1`: UI + tracking aktif, `WebGLRenderer` tidak dibuat / `render()` tidak dipanggil.
- `?obs=1`: hanya render VRM + transparan; auto-connect ke bridge via `VITE_BRIDGE_WS_URL` (default `ws://127.0.0.1:8787`) dengan `role=output`.
- Client `role=output` **hanya** menerima `tracking.relay`; frame OSC mentah tidak dikirim ke sana (tidak ada double-write bone).
- Controller dan halaman OBS auto-connect WS ke bridge sejak awal sesi (default `ws://127.0.0.1:8787`); tombol **Connect bridge** tetap tersedia untuk ganti URL. Kalau controller mati, relay berhenti dan avatar OBS pelan-pelan kembali ke pose rest.
- VRM/background di-upload sekali ke bridge HTTP (`POST /api/vrm`, `POST /api/background?name=...`) lalu auto-load di semua halaman.
- Render loop dan relay dibatasi 30 FPS/Hz; WS auto-connect + reconnect 2 detik; status relay ditampilkan di panel controller.

## 3. Batasan penting
- **Browser tidak bisa UDP/OSC langsung**: semua sumber OSC/VMC harus lewat `apps/bridge`.
- **VRChat world tidak bisa diload langsung**: gunakan glTF/GLB/HDRI atau scene Three.js sendiri.
- **Lip-sync/face dari SlimeVR tidak ada**: sediakan sumber wajah terpisah (kamera/ARKit) atau animasi.

## 4. Model data (kontrak WebSocket)
Pesan dari bridge ke web memakai envelope JSON:
```json
{
  "v": 1,
  "type": "tracking.frame",
  "source": "slimevr|vmc|arkit|custom",
  "ts": 1710000000000,
  "bones": [{ "name": "Hips", "rot": [x,y,z,w], "pos": [x,y,z] }],
  "blendshapes": [{ "name": "JawOpen", "value": 0.5 }],
  "meta": { "calibrated": false }
}
```
- Relay controller→output memakai envelope `{ v:1, type:"tracking.relay", ts, frame: TrackingFrame }` (schema di `packages/shared`).
- `rot`: quaternion `[x,y,z,w]`.
- `pos`: opsional, meter/normalized sesuai `meta.space`.
- Kirim hanya yang berubah bila perlu optimasi; MVP boleh full frame.

## 5. Prioritas blending default
| Bagian tubuh | Default sumber | Fallback |
|---|---|---|
| Face/blendshape | camera/arkit | none |
| Head | camera/arkit | remote |
| Spine/chest/hips | remote FBT | camera pose |
| Arms/hands | remote | camera |
| Legs/feet | remote FBT | none |

Aturan: sumber dengan `confidence`/freshness lebih baik menang; user bisa override per bagian.

## 6. Stack rekomendasi
- **Web**: Vite, TypeScript, Three.js, `@pixiv/three-vrm`, MediaPipe Tasks Vision, Kalidokit.
- **Bridge**: Node.js, TypeScript, `ws`, `osc`/parser VMC, `zod` untuk validasi.
- **Shared**: tipe TS + schema zod.
- **Dev**: pnpm workspace (opsional) atau npm workspaces; simple scripts.

## 7. Keamanan & operasi
- Bridge bind ke `127.0.0.1` default.
- CORS/WS origin check untuk local dev.
- Jangan log data tracking mentah terus-menerus (boros token/IO); log ringkasan.
- MediaMTX credential via env, jangan hardcode.
