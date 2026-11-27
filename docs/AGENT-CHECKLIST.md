# Agent Checklist (hemat token)

Gunakan sebelum mulai coding:

1. **Pilih scope**: web / bridge / shared / docs. Buka hanya file terkait.
2. **Load skill yang cocok saja**:
   - VRM/UI/camera/blending → `.opencode/skills/vtuber-dev/SKILL.md`
   - OSC/VMC/SlimeVR/WS bridge → `.opencode/skills/tracking-bridge/SKILL.md`
   - OBS/MediaMTX/WHIP → `.opencode/skills/streaming/SKILL.md`
3. **Konfirmasi kontrak**: cek `packages/shared/src/tracking.ts` untuk `TrackingFrame`.
4. **Implement minimal**: jangan refactor luas tanpa diminta.
5. **Verifikasi terdekat**: typecheck/test/build target paket, bukan seluruh repo jika tidak perlu.
6. **Laporkan ringkas**: perubahan, file, verifikasi, asumsi/risiko.

## Jangan lakukan
- Jangan cari-cari di web kecuali info eksternal benar-benar dibutuhkan.
- Jangan baca semua file `apps/web/src` jika task hanya bridge.
- Jangan ubah schema tanpa update shared + validator + docs.
- Jangan hardcode secret/URL sensitif.
