# Keputusan Teknis (awal)

| ID | Keputusan | Status | Alasan |
|---|---|---|---|
| D-001 | Avatar format MVP = VRM | accepted | Ekosistem web kuat (`three-vrm`), mudah load di browser. |
| D-002 | Tracking kamera via MediaPipe + Kalidokit | accepted | Umum dipakai, jalan di browser, cocok untuk VRM. |
| D-003 | Input OSC/VMC/SlimeVR lewat bridge lokal WS | accepted | Browser tidak bisa UDP/OSC langsung. |
| D-004 | Kontrak data terpadu = `TrackingFrame` di shared | accepted | Sumber tracking pluggable, web app source-agnostic. |
| D-005 | Broadcast default OBS → MediaMTX | accepted | Paling siap pakai, minim risiko. WHIP browser opsional. |
| D-006 | VRChat world tidak diload langsung | accepted | Format/runtime VRChat tidak didukung; pakai glTF/GLB/HDRI. |
| D-007 | Skill lokal per domain | accepted | Mengurangi token eksplorasi agent dan menjaga konsistensi. |

## Asumsi terbuka
- A-001: Workspace manager akan diputuskan saat implementasi (npm/pnpm). Default saran: pnpm.
- A-002: Protokol remote utama fase 3: VMC/OSC generik + profil SlimeVR.
- A-003: Target FPS web MVP: 30 FPS pada perangkat menengah (perlu profiling).