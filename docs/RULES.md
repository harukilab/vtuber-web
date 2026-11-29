# RULES — Aturan Kerja & Implementasi

Aturan ini wajib diikuti agent/dev agar pekerjaan akurat dan hemat token.

## A. Aturan umum (token & akurasi)
1. **Baca dulu, ubah seperlunya.** Jangan scan seluruh repo jika target file sudah diketahui.
2. **Jangan menebak API/protokol.** Jika ragu: cek dokumen di `docs/`, kode existing, atau sumber resmi. Tulis asumsi eksplisit.
3. **Perubahan kecil & terverifikasi.** Satu tujuan per perubahan; jalankan cek paling relevan (typecheck/test/build) setelah edit.
4. **Jangan duplikasi kontrak.** Tipe pesan tracking hanya didefinisikan di `packages/shared`.
5. **No secrets.** Token/credential MediaMTX, API key, dsb hanya lewat env (`.env.local`, tidak di-commit).
6. **Jangan hapus pekerjaan user.** Hindari `git reset --hard`, overwrite besar, atau hapus file tak dikenal tanpa alasan jelas.
7. **Output ringkas.** Laporkan apa yang diubah, file, dan cara verifikasi; hindari narasi panjang.

## B. Aturan arsitektur
1. **Pisah concern:** tracking input ≠ retargeting ≠ rendering ≠ streaming ≠ bridge.
2. **Browser boundary:** OSC/UDP/VMC tidak langsung ke browser; harus lewat `apps/bridge` → WebSocket.
3. **Source-agnostic:** web app menerima `TrackingFrame` normal, bukan format mentah SlimeVR/VMC.
4. **Blending eksplisit:** setiap bagian tubuh punya sumber aktif + fallback; tidak boleh dua sumber menulis bone sama tanpa aturan prioritas.
5. **Kalibrasi wajib:** sediakan aksi calibrate/reset/T-pose align saat sumber remote aktif.
6. **VRChat world:** tidak didukung. Hanya glTF/GLB/HDRI/scene Three.js.
7. **Broadcast default:** OBS Browser Source → MediaMTX. WHIP langsung dianggap fitur opsional dan harus feature-flagged.
8. **Controller/output split:** mode `?controller=1` boleh mematikan render 3D; frame hasil blending dikirim lewat bridge sebagai envelope `tracking.relay` (schema di `packages/shared`) ke client `role=output`. Client output tidak boleh menerima frame OSC mentah.

## C. Aturan kode
1. **TypeScript strict** untuk web/bridge/shared.
2. **Validasi boundary:** semua pesan WS/OSC yang masuk divalidasi (zod/schema) sebelum dipakai.
3. **Naming:** bone gunakan nama VRM humanoid; blendshape gunakan nama yang jelas/terpetakan; hindari string ajaib—pakai konstanta shared (`BODY_PARTS`, `TRACKING_FRESHNESS_MS`, dll).
4. **Performa real-time:** loop render/tracking tidak boleh alokasi berat per frame; throttle log; gunakan `requestAnimationFrame`.
5. **Error handling:** kegagalan device/network tidak boleh crash app; tampilkan status di UI (kamera/bridge/stream).
6. **Konfigurasi:** port, URL bridge, URL MediaMTX, mapping default lewat config/env, bukan hardcode tersebar.

## D. Definisi selesai (DoD) per task
- Kode tipe-check lulus.
- Tidak ada regression pada alur utama yang disentuh.
- Dokumen/config contoh diperbarui jika perilaku berubah.
- Perubahan mencakup fallback/error state minimal.

## E. Format pesan tracking (wajib kompatibel)
```ts
type TrackingFrame = {
  v: 1;
  type: 'tracking.frame';
  source: 'camera' | 'slimevr' | 'vmc' | 'arkit' | 'custom';
  ts: number; // ms epoch
  bones?: { name: string; rot?: [number,number,number,number]; pos?: [number,number,number] }[];
  blendshapes?: { name: string; value: number }[]; // 0..1
  meta?: { calibrated?: boolean; space?: 'vrm' | 'world'; confidence?: number };
}
```
Perubahan schema harus versi/kompatibel mundur dan diupdate di `packages/shared` + docs.
