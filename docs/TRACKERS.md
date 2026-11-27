# TRACKERS — SlimeVR / VMC / sumber OSC lain

## 1. Prinsip
Browser tidak bisa menerima UDP/OSC. Semua packet masuk lewat `apps/bridge`, lalu
dinormalisasi jadi `TrackingFrame` dan dikirim lewat WebSocket ke web.

Bridge default:
- WS: `ws://127.0.0.1:8787`
- OSC/UDP listen: `127.0.0.1:9000`
- `OSC_PROFILE=auto` (terima VMC **dan** SlimeVR/VRChat trackers)

Jika perlu batasi: `OSC_PROFILE=vmc` atau `OSC_PROFILE=slimevr`.

## 2. SlimeVR (VRChat OSC Trackers)
Di SlimeVR Server: **Settings → OSC → VRChat OSC Trackers** → enable, arahkan
alamat ke host bridge dan port ke `OSC_LISTEN_PORT` (default `9000`).

ID tracker yang dikirim SlimeVR tetap dan dipetakan bridge sebagai berikut
(sumber: `VRCOSCHandler.getVRCOSCTrackersId()` di SlimeVR-Server):

| ID OSC | Bone VRM |
|---|---|
| 1 | Hips |
| 2 | LeftFoot |
| 3 | RightFoot |
| 4 | LeftUpperLeg |
| 5 | RightUpperLeg |
| 6 | UpperChest |
| 7 | LeftUpperArm |
| 8 | RightUpperArm |
| head | Head (opsional; posisi HMD, rotasi biasanya one-shot yaw align) |

Catatan format:
- Posisi: Unity left-handed, 3 float meter. Bridge membalik `z` (`[x, y, -z]`).
- Rotasi: 3 float **derajat**, Euler urutan `YXZ`. Bridge membalik tanda
  komponen x/y quaternion sesuai sign-flip SlimeVR saat mengirim ke VRChat.
- Ini adalah rotasi tracker world-ish, **bukan IK penuh**. Web menerapkannya
  sebagai rotasi bone normalized three-vrm + offset kalibrasi. Tidak ada root
  translation/IK foot planting di MVP ini.

### Jika VRChat tetap dipakai
UDP unicast tidak bisa dua proses bind port yang sama. Pilih salah satu:
- pakai OSC router/tap yang menduplikasi packet ke VRChat dan bridge; atau
- arahkan SlimeVR ke port bridge dan terima konsekuensi VRChat tidak menerima
  packet tersebut.

Bridge saat ini **tidak** meneruskan packet ke VRChat.

## 3. VMC / app VTubing lain
Arahkan UDP app ke `127.0.0.1:9000` dengan `OSC_PROFILE=vmc` (atau `auto`).
Adapter menerima:
- `/VMC/Ext/Bone/Pos` → `name, x,y,z, qx,qy,qz,qw`
- `/VMC/Ext/Root/Pos` → dipetakan ke bone `Hips`
- `/VMC/Ext/Blend/Val` → `name, value` (clamp 0..1)

Nama bone MMD/VSeeFace umum (`J_Bip_C_Hips`, `J_Bip_L_UpperArm`, dst.)
diterjemahkan ke nama humanoid VRM. Nama blendshape diteruskan apa adanya;
pastikan nama expression cocok dengan VRM yang dipakai.

SlimeVR juga punya integrasi VMC. Jika memakai jalur itu, set profile `vmc`
agar tidak dobel frame dengan jalur VRChat OSC.

## 4. Kalibrasi di web
1. Load VRM, connect bridge, pastikan panel `Sources:` menunjukkan `remote: live`.
2. Berdiri T-pose/netral.
3. Klik **Calibrate remote (T-pose)**. Bridge/web menyimpan inverse rotasi
   setiap bone saat itu; frame berikutnya dikalikan offset tersebut.
4. Klik **Clear calibration** untuk kembali ke rotasi mentah.

Kalibrasi adalah offset rotasi per bone. Untuk pose akhir yang lebih akurat
butuh IK/root alignment yang belum ada di MVP.

## 5. Per-part override & stale
Panel **Per-part source override** memilih `Auto | Camera | Remote` untuk
face/head/spine/arms/legs. Pilihan bukan `auto` diprioritaskan, tapi tetap
fallback ke sumber lain jika sumber pilihan mati/stale.

Frame dianggap stale setelah `TRACKING_FRESHNESS_MS` (1500 ms). Panel
`Sources:` menampilkan umur frame (`ms`) dan FPS render.

## 6. Contoh packet untuk smoke test
Lihat `docs/SMOKE.md`.
