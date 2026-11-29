# Streaming ke MediaMTX

Dua jalur:

## A. Default (disarankan): OBS Browser Source (tanpa MediaMTX)
Paling sederhana untuk capture avatar di OBS.

1. Jalankan web app: `npm run dev:https` (disarankan untuk Browser Source; menghindari `ERR_CLEARTEXT_NOT_PERMITTED`). Kalau client mengizinkan HTTP, `npm run dev` juga bisa.
2. Di OBS, tambahkan **Browser Source**:
   - URL normal (dengan panel): `https://localhost:5173/`
   - URL clean/OBS (tanpa panel, transparan, tanpa grid): `https://localhost:5173/?obs=1`
   - Width/Height: sesuai scene (mis. 1280x720 / 1920x1080)
   - FPS: 30
   - Aktifkan "Shutdown source when not visible" jika perlu hemat CPU.
3. Untuk hasil transparan di OBS, gunakan `?obs=1` dan jangan pakai background scene gelap, atau set background transparan.
4. Jika ingin output ke platform/RTMP, OBS yang encode/streaming langsung (tanpa MediaMTX).

> `dev:https` memakai sertifikat self-signed (`@vitejs/plugin-basic-ssl`). Jika Browser Source menolak sertifikat, klik *ignore certificate errors* / trust sertifikat lokal, atau pakai HTTP `http://127.0.0.1:5173/?obs=1` pada client yang mengizinkan cleartext loopback. Semua request WS/API sudah lewat origin web (`/ws`, `/api`), jadi tidak ada mixed content.

## A2. OBS Browser Source → MediaMTX (opsional, untuk re-stream/HLS/WebRTC)
Gunakan ini hanya kalau butuh MediaMTX sebagai server distribusi.

1. Jalankan MediaMTX: `npm run start:mediamtx` (config `mediamtx.yml`, butuh binary `mediamtx` di PATH atau `MEDIAMTX_BIN=/path/ke/mediamtx`). Port lokal: `rtmp :1935`, `hls :8888`, `webrtc :8889`.
2. OBS Browser Source ke web app (bisa `/?obs=1`).
3. OBS → Settings → Stream:
   - **RTMP**: `rtmp://127.0.0.1:1935/live`, stream key `stream`.
   - Atau **WHIP** (OBS terbaru): `http://127.0.0.1:8889/live/stream/whip`.
4. Start Streaming di OBS.
5. Verifikasi: HLS `http://127.0.0.1:8888/live/stream/index.m3u8`, WebRTC play `http://127.0.0.1:8889/live/stream`.

> Ganti `live/stream` dengan path MediaMTX yang kamu pakai.

## B. Custom RTMP (OBS/encoder)
Browser **tidak bisa push RTMP langsung**. Untuk RTMP custom:

1. Buka panel **Custom RTMP (untuk OBS/encoder)** di web app.
2. Isi **RTMP URL** dan **Stream key** (contoh: `rtmp://127.0.0.1:1935/live` + `stream`).
3. Di OBS: tambahkan **Browser Source** ke web app, lalu **Settings → Stream**:
   - Service: `Custom...`
   - Server: RTMP URL dari panel
   - Stream Key: key dari panel
4. Start Streaming di OBS. Verifikasi di MediaMTX (HLS/WebRTC play page) sesuai path.

Opsional env default di `apps/web/.env.local`:
```dotenv
VITE_RTMP_URL=rtmp://127.0.0.1:1935/live
VITE_RTMP_STREAM_KEY=stream
```

## C. Opsional: WHIP langsung dari browser
Web app bisa publish `canvas.captureStream()` langsung ke MediaMTX via WHIP, tapi **feature-flagged**.

### Aktifkan
Salin env:
```sh
cp apps/web/.env.example apps/web/.env.local
```
Lalu set:
```dotenv
VITE_ENABLE_WHIP=true
VITE_MEDIAMTX_WHIP_URL=http://127.0.0.1:8889/live/stream/whip
```
Restart dev server Vite. Tombol **Start WHIP / Stop WHIP** akan aktif.

### Implementasi
- `apps/web/src/stream/whip.ts`:
  - `canvas.captureStream(30)`
  - `RTCPeerConnection` dengan video track `sendonly`
  - kumpulkan ICE (maks 5 detik) agar SDP lengkap
  - `POST` SDP ke URL WHIP dengan `Content-Type: application/sdp`
  - simpan `Location` + `ETag` untuk `DELETE` saat stop
- Status muncul di panel **Stream**.

### Verifikasi
- MediaMTX log harus menunjukkan session WebRTC dan path `live/stream`.
- Cek HLS/WebRTC play page seperti di atas.

## D. Split controller + halaman output (render 3D di controller dimatikan)
 Pakai ini kalau komputer controller mau ringan dan yang muncul di OBS cuma karakter.

1. Jalankan web + bridge: `npm run dev:https` (atau `npm run dev` untuk HTTP).
2. Buka **controller** di browser: `https://localhost:5173/?controller=1`
   - UI, kamera, bridge tracking, blending, kalibrasi tetap jalan. Kamera auto-start (butuh izin browser sekali; disable dengan `?camera=0`).
   - Render 3D mati; frame hasil blending dikirim ke bridge sebagai `tracking.relay`, dibatasi maksimal 30 Hz.
   - WS bridge auto-connect saat halaman dibuka; tidak perlu klik **Connect bridge** kecuali ingin ganti URL. Status `Relay: live/idle/offline` ada di panel.
3. Upload VRM **satu kali** lewat panel web (input "VRM file"). Bridge menyimpannya ke `storage/vrm/model.vrm` dan menyajikannya di `http://127.0.0.1:8788/api/vrm`. Halaman output otomatis mengambilnya saat dibuka, jadi tidak perlu upload lagi.
   - Alternatif tanpa bridge HTTP: taruh file di `apps/web/public/vrm/model.vrm` lalu pakai `?obs=1&vrm=/vrm/model.vrm`.
   - Jika perlu panel di halaman output (misal upload manual/background): `?obs=1&setup=1`.
   - Halaman ini auto-connect ke bridge sebagai `role=output` dan menerima pose dari controller.
4. Di OBS: **Browser Source** ke `https://localhost:5173/?obs=1` (transparan, tanpa panel/grid).
5. OBS → Stream → WHIP `http://127.0.0.1:8889/live/stream/whip` (atau RTMP) → MediaMTX. verifikasi seperti A2.

Default sudah memakai proxy Vite (`/ws`, `/api`), otomatis menyesuaikan http/https. Env hanya untuk override:
```dotenv
VITE_BRIDGE_WS_URL=wss://host:5173/ws
VITE_VRM_API_URL=/api/vrm
VITE_BG_API_URL=/api/background
```

Bridge HTTP (env): `BRIDGE_HTTP_HOST`, `BRIDGE_HTTP_PORT` (default `8788`), `VRM_STORAGE_DIR` (default `storage/vrm`). Endpoint:
- `POST/GET /api/vrm` — VRM terakhir.
- `POST /api/background?name=scene.hdr` / `GET /api/background` — background `.hdr/.glb/.gltf` terakhir (nama asli dikirim via header `X-Background-Name`).
CORS diizinkan; maksimal 100 MB per file. Semua aset auto-load di semua halaman saat dibuka.

Catatan:
- Halaman `?obs=1` harus tetap terlihat (jangan minimize) supaya `requestAnimationFrame` tidak di-throttle. Kalau controller mati, relay berhenti dan avatar kembali ke pose rest setelah ~1,2 detik.
- VRM tersimpan di server bridge (bukan di browser), jadi controller dan halaman OBS memakai model yang sama. `?vrm=/path/model.vrm` meng-override URL server; file harus bisa di-fetch (origin sama / CORS mengizinkan).
- WHIP dari browser tetap opsional/feature-flagged; jalur default tetap OBS yang publish ke MediaMTX.

## Catatan penting
- Browser tidak bisa publish RTMP langsung; RTMP lewat OBS/FFmpeg/encoder eksternal. Panel "Custom RTMP" di app hanya membantu menyusun URL/key untuk OBS.
- Codec WebRTC tergantung browser; MediaMTX mendukung AV1/VP9/VP8/H265/H264 untuk video dan Opus/G722/G711 untuk audio.
- Untuk akses lintas jaringan:
  - WHIP butuh CORS (`webrtcAllowOrigins` di MediaMTX) dan sebaiknya HTTPS.
  - `127.0.0.1` hanya untuk mesin yang sama dengan MediaMTX.
- Jangan simpan credential MediaMTX di source code; gunakan env/konfigurasi lokal.

## Referensi
- MediaMTX publish WebRTC/WHIP: https://mediamtx.org/docs/publish/webrtc-clients
- MediaMTX publish dari browser: https://mediamtx.org/docs/publish/web-browsers
