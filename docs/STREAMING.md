# Streaming ke MediaMTX

Dua jalur:

## A. Default (disarankan): OBS Browser Source (tanpa MediaMTX)
Paling sederhana untuk capture avatar di OBS.

1. Jalankan web app: `npm run dev:web`.
2. Di OBS, tambahkan **Browser Source**:
   - URL normal (dengan panel): `http://127.0.0.1:5173`
   - URL clean/OBS (tanpa panel, transparan, tanpa grid): `http://127.0.0.1:5173/?obs=1`
   - Width/Height: sesuai scene (mis. 1280x720 / 1920x1080)
   - FPS: 30
   - Aktifkan "Shutdown source when not visible" jika perlu hemat CPU.
3. Untuk hasil transparan di OBS, gunakan `?obs=1` dan jangan pakai background scene gelap, atau set background transparan.
4. Jika ingin output ke platform/RTMP, OBS yang encode/streaming langsung (tanpa MediaMTX).

## A2. OBS Browser Source → MediaMTX (opsional, untuk re-stream/HLS/WebRTC)
Gunakan ini hanya kalau butuh MediaMTX sebagai server distribusi.

1. Jalankan MediaMTX (contoh lokal: `webrtcAddress :8889`, `hlsAddress :8888`, `rtmpAddress :1935`).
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
