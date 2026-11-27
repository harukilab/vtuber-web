# SMOKE — checklist manual

Jalankan dari root repo. Node >= 20. Jika install baru:
`npm install --ignore-scripts --no-audit --no-fund --legacy-peer-deps`.

## A. Startup
- [ ] `npm run typecheck` lulus.
- [ ] `npm test` lulus (parser/mapping bridge).
- [ ] `npm run dev` menyalakan web + bridge. Bisa juga terpisah: `npm run dev:bridge`, `npm run dev:web`.
- [ ] Buka URL Vite, panel status tidak showing error.

## B. Web / VRM
- [ ] Upload `.vrm` → `VRM:` menampilkan nama file, avatar tampil.
- [ ] Upload `.glb`/`.gltf`/`.hdr` → background berubah; **Clear BG** kembali default.
- [ ] **Reset camera** dan **Reset pose** bekerja.
- [ ] Panel `Sources:` menampilkan `fps` ~30+ saat idle.

## C. Kamera
- [ ] **Start camera** → video preview tampil, `Camera tracking: running`.
- [ ] `Sources: cam: live <ms>`; gerak kepala/tangan menggerakkan avatar.
- [ ] **Stop camera** → preview hilang, status berubah.

## D. Bridge + SlimeVR/VMC
- [ ] Connect ke `ws://127.0.0.1:8787` → `Bridge: connected`.
- [ ] Kirim packet contoh (dari terminal lain, saat bridge jalan):

```bash
node -e "const osc=require('osc');const p=new osc.UDPPort({remoteAddress:'127.0.0.1',remotePort:9000});p.open();setTimeout(()=>{p.send({address:'/tracking/trackers/1/position',args:[0,1,0]});p.send({address:'/tracking/trackers/1/rotation',args:[0,0,0]});p.send({address:'/tracking/trackers/7/rotation',args:[0,0,0]});p.send({address:'/VMC/Ext/Blend/Val',args:['JawOpen',0.5]});p.close();},200)"
```

- [ ] `Sources: remote: live <ms>`; bone Hips/LeftUpperArm dan JawOpen berubah.
- [ ] Kirim SlimeVR/VMC asli → cek ID tracker sesuai `docs/TRACKERS.md`.
- [ ] T-pose → **Calibrate remote (T-pose)** → status `remote calibrated (N bones)`.
- [ ] **Clear calibration** → status kembali.
- [ ] Set override `Legs = Remote`, matikan kamera → kaki masih remote.
- [ ] Set override `Face = Camera`, matikan kamera → blendshape tidak diambil remote.
- [ ] Hentikan sumber remote > 1.5 detik → `Sources: remote: STALE ...ms`, avatar tidak freeze dengan data lama (fallback sesuai override).

## E. Broadcast
- [ ] OBS Browser Source arah ke URL Vite; canvas tampil (sesuaikan ukuran/crop panel).
- [ ] OBS stream/record ke MediaMTX sesuai `docs/STREAMING.md`.
- [ ] Verifikasi HLS/WebRTC MediaMTX menampilkan video.
- [ ] (Opsional) `VITE_ENABLE_WHIP=true`, isi WHIP URL, **Start WHIP** → `Stream: connected`.

## F. Perf ringkas
- [ ] FPS render tercatat di panel saat tracking aktif (target MVP ~30 FPS).
- [ ] Umur frame camera/remote < 1500 ms saat sumber aktif.
- [ ] Tidak ada log tracking per-frame di console bridge.
