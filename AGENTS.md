# AGENTS — vtuber-web

Instruksi ringkas untuk agent coding di repo ini. Tujuan: akurat, minim token.

## Baca dulu (urutan)
1. `docs/HANDOFF.md` — status terbaru, apa yang sudah/belum, blokir.
2. `docs/RULES.md` — aturan wajib.
3. `docs/ARCHITECTURE.md` — kontrak & alur.
4. `docs/TASKS.md` — pilih task yang diminta.

## Batasan proyek
- Target: web VTuber **VRM**. Sumber tracking: kamera, SlimeVR, atau app lain (VMC/OSC/ARKit via bridge).
- **Browser tidak terima UDP/OSC**. Input OSC/VMC wajib lewat `apps/bridge` → WebSocket.
- **VRChat world tidak bisa diload langsung**. Gunakan glTF/GLB/HDRI.
- Broadcast default: **OBS Browser Source → MediaMTX**. WHIP browser-to-MediaMTX = opsional.

## Cara kerja hemat token
- Jangan eksplorasi repo luas; buka file yang relevan saja.
- Jangan menebak API/protokol. Cek `packages/shared` dan docs.
- Ubah kecil, lalu verifikasi (typecheck/test/build yang relevan).
- Jangan buat abstraksi baru kecuali dibutuhkan task.
- Laporkan singkat: file diubah + verifikasi + asumsi.

## Kontrak penting
- `TrackingFrame` hanya di `packages/shared` (lihat `docs/RULES.md`).
- Bone = VRM humanoid names; rot quaternion `[x,y,z,w]`; blendshape 0..1.
- Bridge bind `127.0.0.1` default; config via env; no secrets di git.

## Skill lokal
- `.opencode/skills/vtuber-dev/SKILL.md` — alur implementasi umum.
- `.opencode/skills/tracking-bridge/SKILL.md` — OSC/VMC/SlimeVR bridge & mapping.
- `.opencode/skills/streaming/SKILL.md` — MediaMTX/OBS/WHIP.

Gunakan skill lokal saat task cocok; jangan load yang tidak relevan.
