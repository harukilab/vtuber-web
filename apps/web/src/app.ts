import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM } from '@pixiv/three-vrm';
import {
  TRACKING_FRESHNESS_MS,
  type BodyPart,
  type BodyPartOverrides,
  type Quat,
  type SourcePreference,
  type TrackingFrame,
} from '@vtuber-web/shared';
import { createCameraTracker, type CameraTracker } from './tracking/camera';
import { createBridgeClient, type BridgeClient } from './tracking/bridge';
import { mergeFrames, type SourceMode } from './tracking/blender';
import { createWhipPublisher, type WhipPublisher } from './stream/whip';
import { backgroundApiUrl, bridgeWsUrl, vrmApiUrl } from './config';

export interface AppElements {
  viewport: HTMLElement;
  status: HTMLElement;
  statusVrm: HTMLElement;
  statusBg: HTMLElement;
  statusCamera: HTMLElement;
  statusBridge: HTMLElement;
  statusStream: HTMLElement;
  statusFreshness: HTMLElement;
  statusRelay: HTMLElement;
  cameraVideo: HTMLVideoElement;
  onDebug?: (msg: string) => void;
}

export interface App {
  start(): void;
  dispose(): void;
  loadVrmFromFile(file: File): Promise<void>;
  uploadVrmToServer(file: File, url: string): Promise<void>;
  loadBackgroundFromFile(file: File): Promise<void>;
  uploadBackgroundToServer(file: File, url: string): Promise<void>;
  resetPose(): void;
  resetCamera(): void;
  clearBackground(setStatusMsg?: boolean): void;
  startCamera(): Promise<void>;
  stopCamera(): void;
  calibrateCameraFacing(): void;
  setCameraPreview(enabled: boolean): void;
  connectBridge(url: string): void;
  connectOutput(url: string): void;
  disconnectBridge(): void;
  setSourceMode(mode: SourceMode): void;
  setPartOverride(part: BodyPart, pref: SourcePreference): void;
  calibrateRemote(): void;
  clearRemoteCalibration(): void;
  startWhip(url: string): Promise<void>;
  stopWhip(): Promise<void>;
}

const DEFAULT_BG = 0x20242a;
const CAM_POS = new THREE.Vector3(0, 1.4, 2.2);
const CAM_TARGET = new THREE.Vector3(0, 1.3, 0);

export function createApp({ viewport, status, statusVrm, statusBg, statusCamera, statusBridge, statusStream, statusFreshness, statusRelay, cameraVideo, onDebug }: AppElements): App {
  const params = new URLSearchParams(window.location.search);
  const obsMode = params.get('obs') === '1' || params.get('clean') === '1';
  const setupMode = params.get('setup') === '1';
  // Controller: tracking + UI saja. Render 3D dimatikan; frame dikirim ke halaman output via bridge.
  const controllerMode = params.get('controller') === '1' || params.get('render') === '0';
  const transparentBg = obsMode || params.get('transparent') === '1';
  const hideGrid = obsMode || params.get('grid') === '0';

  const renderer = controllerMode ? undefined : new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  if (renderer) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(viewport.clientWidth, viewport.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    if (transparentBg) renderer.setClearAlpha(0);
    viewport.appendChild(renderer.domElement);
  }

  const scene = new THREE.Scene();
  scene.background = transparentBg ? null : new THREE.Color(DEFAULT_BG);

  const camera = new THREE.PerspectiveCamera(30, viewport.clientWidth / viewport.clientHeight, 0.1, 100);
  camera.position.copy(CAM_POS);

  const controls = renderer ? new OrbitControls(camera, renderer.domElement) : undefined;
  if (controls) {
    controls.target.copy(CAM_TARGET);
    controls.enabled = !obsMode;
    controls.update();
  }

  const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
  dirLight.position.set(1, 2, 2);
  scene.add(dirLight, new THREE.AmbientLight(0xffffff, 0.6));

  const grid = new THREE.GridHelper(10, 10, 0x444444, 0x333333);
  grid.visible = !hideGrid;
  scene.add(grid);

  const gltfLoader = new GLTFLoader();
  gltfLoader.register((parser) => new VRMLoaderPlugin(parser));
  const rgbeLoader = new RGBELoader();

  let vrm: VRM | undefined;
  let bgObject: THREE.Object3D | undefined;
  let bgTexture: THREE.Texture | undefined;
  let raf = 0;
  let cameraTracker: CameraTracker | undefined;
  let bridgeClient: BridgeClient | undefined;
  let whipPublisher: WhipPublisher | undefined;
  let sourceMode: SourceMode = 'hybrid';
  const latest: Partial<Record<'camera' | 'remote', TrackingFrame>> = {};
  const partOverrides: BodyPartOverrides = {};
  const remoteCalibration = new Map<string, THREE.Quaternion>();
  let rawRemoteFrame: TrackingFrame | undefined;
  const cameraCalibration = new Map<string, THREE.Quaternion>();
  let rawCameraFrame: TrackingFrame | undefined;
  let cameraPreviewEnabled = true;
  const restBoneQuat = new Map<string, THREE.Quaternion>();
  const lastBoneAppliedAt = new Map<string, number>();
  const RELAX_AFTER_MS = 1200;
  const VRM_BONES_PASCAL = ['Hips','Spine','Chest','UpperChest','Neck','Head','LeftShoulder','LeftUpperArm','LeftLowerArm','LeftHand','RightShoulder','RightUpperArm','RightLowerArm','RightHand','LeftUpperLeg','LeftLowerLeg','LeftFoot','LeftToes','RightUpperLeg','RightLowerLeg','RightFoot','RightToes'] as const;
  const RELAXED_OFFSETS = new Map<string, THREE.Quaternion>([
    ['LeftUpperArm', new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 1.25, 'XYZ'))],
    ['RightUpperArm', new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -1.25, 'XYZ'))],
    ['LeftLowerArm', new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.15, 'XYZ'))],
    ['RightLowerArm', new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.15, 'XYZ'))],
  ]);
  let lastFreshnessUpdate = 0;
  let fpsFrames = 0;
  let fpsLast = Date.now();
  let fps = 0;
  const clock = new THREE.Clock();
  const q = new THREE.Quaternion();
  const TARGET_FPS = 30;
  const RELAY_INTERVAL_MS = 1000 / TARGET_FPS;
  let frameAccumulator = 0;
  let lastRelayAt = 0;

  const dbg = (msg: string) => { console.log('[vtuber]', msg); onDebug?.(msg); };
  const setStatus = (text: string) => { status.textContent = `Status: ${text}`; dbg(`status: ${text}`); };
  const setVrmStatus = (text: string) => { statusVrm.textContent = `VRM: ${text}`; };
  const setBgStatus = (text: string) => { statusBg.textContent = `Background: ${text}`; };
  const setCameraStatus = (text: string) => { statusCamera.textContent = `Camera tracking: ${text}`; dbg(`camera: ${text}`); };
  const setBridgeStatus = (text: string) => { statusBridge.textContent = `Bridge: ${text}`; dbg(`bridge: ${text}`); };
  const setStreamStatus = (text: string) => { statusStream.textContent = `Stream: ${text}`; };
  const setFreshnessStatus = (text: string) => { statusFreshness.textContent = `Sources: ${text}`; };
  const setRelayStatus = (text: string) => { statusRelay.textContent = `Relay: ${text}`; };

  function resize() {
    const w = viewport.clientWidth || 1;
    const h = viewport.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer?.setSize(w, h);
  }

  function frame() {
    raf = window.requestAnimationFrame(frame);
    frameAccumulator += clock.getDelta();
    if (frameAccumulator < 1 / TARGET_FPS) return;
    const dt = frameAccumulator;
    frameAccumulator = 0;
    const now = Date.now();
    relaxIdleBones(now);
    vrm?.update(dt);
    updateFreshness(now);
    updateRelayIndicator(now);
    renderer?.render(scene, camera);
  }

  function updateRelayIndicator(now: number) {
    if (!controllerMode) return;
    const wsLive = bridgeClient?.getStatus() === 'connected';
    setRelayStatus(wsLive && now - lastRelayAt < 2000 ? 'live' : wsLive ? 'idle (no frame)' : 'offline');
  }

  function clearBackground(setMsg = true) {
    if (bgObject) { scene.remove(bgObject); bgObject = undefined; }
    if (bgTexture) { bgTexture.dispose(); bgTexture = undefined; }
    scene.background = new THREE.Color(DEFAULT_BG);
    scene.environment = null;
    if (setMsg) { setBgStatus('default'); setStatus('background cleared'); }
  }

  async function loadVrmFromFile(file: File) {
    setStatus(`loading VRM: ${file.name}`);
    const url = URL.createObjectURL(file);
    try {
      const gltf = await gltfLoader.loadAsync(url);
      const loaded = gltf.userData.vrm as VRM | undefined;
      if (!loaded) throw new Error('File is not a valid VRM');

      if (vrm) {
        scene.remove(vrm.scene);
        VRMUtils.deepDispose(vrm.scene);
      }

      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
      VRMUtils.rotateVRM0(loaded); // VRM0 faces +Z; normalize for consistent facing
      vrm = loaded;
      vrm.scene.rotation.y = Math.PI;
      scene.add(vrm.scene);
      captureRestBones();
      setVrmStatus(file.name);
      setStatus(`VRM loaded: ${file.name}`);
    } catch (err) {
      console.error(err);
      setStatus(`VRM load failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function uploadVrmToServer(file: File, url: string) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setStatus(`VRM tersimpan di server: ${file.name}`);
  }

  async function loadVrmFromUrl(url: string, quietIfMissing = false) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.status === 404 && quietIfMissing) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const name = url.split('?')[0].split('/').pop() || 'model.vrm';
      await loadVrmFromFile(new File([blob], name, { type: blob.type || 'application/octet-stream' }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (quietIfMissing) dbg(`auto-load VRM skipped: ${msg}`);
      else setStatus(`auto-load VRM failed: ${msg}`);
    }
  }

  async function uploadBackgroundToServer(file: File, url: string) {
    const endpoint = `${url}${url.includes('?') ? '&' : '?'}name=${encodeURIComponent(file.name)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    setStatus(`Background tersimpan di server: ${file.name}`);
  }

  async function loadBackgroundFromUrl(url: string, quietIfMissing = false) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.status === 404 && quietIfMissing) return;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const raw = decodeURIComponent(res.headers.get('X-Background-Name') ?? 'background.hdr');
      const name = raw.split('/').pop() || 'background.hdr';
      await loadBackgroundFromFile(new File([blob], name, { type: blob.type || 'application/octet-stream' }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (quietIfMissing) dbg(`auto-load background skipped: ${msg}`);
      else setStatus(`auto-load background failed: ${msg}`);
    }
  }

  async function loadBackgroundFromFile(file: File) {
    const name = file.name.toLowerCase();
    setStatus(`loading background: ${file.name}`);
    const url = URL.createObjectURL(file);
    try {
      clearBackground(false);
      if (name.endsWith('.hdr')) {
        const tex = await rgbeLoader.loadAsync(url);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        bgTexture = tex;
        scene.background = tex;
        scene.environment = tex;
        setBgStatus(`${file.name} (HDR)`);
      } else if (name.endsWith('.glb') || name.endsWith('.gltf')) {
        const gltf = await gltfLoader.loadAsync(url);
        bgObject = gltf.scene;
        scene.add(bgObject);
        setBgStatus(`${file.name} (scene)`);
      } else {
        throw new Error('Unsupported background format. Use .glb/.gltf/.hdr');
      }
      setStatus(`background loaded: ${file.name}`);
    } catch (err) {
      console.error(err);
      clearBackground(false);
      setBgStatus('default (load failed)');
      setStatus(`background load failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  const EXPR_ALIASES: Record<string, string[]> = {
    BlinkLeft: ['blinkLeft', 'Blink_L', 'blink_l', 'BlinkLeft'],
    BlinkRight: ['blinkRight', 'Blink_R', 'blink_r', 'BlinkRight'],
    MouthOpen: ['aa', 'A', 'MouthOpen', 'jawOpen'],
    MouthSmileLeft: ['happy', 'Joy', 'MouthSmileLeft'],
    MouthSmileRight: ['happy', 'Joy', 'MouthSmileRight'],
  };

  function setExpression(name: string, value: number) {
    const mgr = vrm?.expressionManager;
    if (!mgr) return false;
    const candidates = EXPR_ALIASES[name] ?? [name];
    for (const c of candidates) {
      try {
        const v = mgr.getValue(c);
        if (v !== null && v !== undefined || (mgr as any).getExpression?.(c)) {
          mgr.setValue(c, value);
          return true;
        }
        // try setting anyway - some implementations accept unknown names silently
        mgr.setValue(c, value);
        if (mgr.getValue(c) !== null) return true;
      } catch {}
    }
    return false;
  }

  const vrmBoneName = (name: string) => name.length ? name[0].toLowerCase() + name.slice(1) : name;
  function captureRestBones() {
    restBoneQuat.clear();
    lastBoneAppliedAt.clear();
    if (!vrm) return;
    for (const name of VRM_BONES_PASCAL) {
      const n = vrmBoneName(name);
      const node = vrm.humanoid?.getNormalizedBoneNode(n as any) ?? vrm.humanoid?.getRawBoneNode(n as any);
      if (node) restBoneQuat.set(name, node.quaternion.clone());
    }
  }
  function relaxIdleBones(now: number) {
    if (!vrm) return;
    for (const name of VRM_BONES_PASCAL) {
      const last = lastBoneAppliedAt.get(name) ?? 0;
      if (now - last < RELAX_AFTER_MS) continue;
      const n = vrmBoneName(name);
      const node = vrm.humanoid?.getNormalizedBoneNode(n as any) ?? vrm.humanoid?.getRawBoneNode(n as any);
      if (!node) continue;
      const rest = restBoneQuat.get(name);
      if (!rest) continue;
      const target = rest.clone();
      const off = RELAXED_OFFSETS.get(name);
      if (off) target.multiply(off);
      node.quaternion.slerp(target, 0.03);
    }
  }

  let boneDebugLogged = false;
  function applyToVrm(frame: TrackingFrame) {
    if (!vrm) return { bones: 0, expr: 0, missed: [] as string[] };
    let bonesApplied = 0;
    const missed: string[] = [];
    const now = Date.now();
    if (frame.bones?.length) {
      for (const b of frame.bones) {
        if (!b.rot) continue;
        const n = vrmBoneName(b.name);
        const node = vrm.humanoid?.getNormalizedBoneNode(n as any) ?? vrm.humanoid?.getRawBoneNode(n as any)
          ?? vrm.humanoid?.getNormalizedBoneNode(b.name as any) ?? vrm.humanoid?.getRawBoneNode(b.name as any);
        if (!node) { missed.push(b.name); continue; }
        q.set(b.rot[0], b.rot[1], b.rot[2], b.rot[3]);
        node.quaternion.slerp(q, 0.35);
        lastBoneAppliedAt.set(b.name, now);
        bonesApplied++;
      }
      if (!boneDebugLogged && frame.bones.length) {
        boneDebugLogged = true;
        const hasHumanoid = !!vrm.humanoid;
        const sample = missed.slice(0, 8).join(',');
        const h = vrm.humanoid as any;
        const probe = ['Head','Spine','Hips','LeftUpperArm'];
        const rawSample = probe.map((p) => {
          const n = vrmBoneName(p);
          return `${p}:${!!h?.getNormalizedBoneNode?.(n)}/${!!h?.getRawBoneNode?.(n)}`;
        }).join(',');
        const keys = h ? Object.keys(h).slice(0, 12).join(',') : 'none';
        dbg(`bone-debug: humanoid=${hasHumanoid} missed=[${sample}] has=[${rawSample}] keys=[${keys}] vrm=${vrm.meta?.metaVersion ?? '?'}`);
      }
    }
    relaxIdleBones(now);
    let exprApplied = 0;
    if (frame.blendshapes?.length) {
      const mgr = vrm.expressionManager;
      const missing = new Set<string>();
      for (const bs of frame.blendshapes) {
        const val = Math.max(0, Math.min(1, bs.value));
        const ok = setExpression(bs.name, val);
        if (ok) exprApplied++; else missing.add(bs.name);
      }
      if (missing.size && Date.now() - lastIngestLog < 50) dbg(`expr missing: ${[...missing].join(',')}`);
      try { mgr?.update(); } catch {}
    }
    return { bones: bonesApplied, expr: exprApplied, missed };
  }

  function applyCalibration(frame: TrackingFrame, calibration: Map<string, THREE.Quaternion>): TrackingFrame {
    if (!calibration.size || !frame.bones?.length) return frame;
    const bones = frame.bones.map((b) => {
      const offset = b.rot ? calibration.get(b.name) : undefined;
      if (!b.rot || !offset) return b;
      const rotated = new THREE.Quaternion(...b.rot).premultiply(offset);
      const rot: Quat = [rotated.x, rotated.y, rotated.z, rotated.w];
      return { ...b, rot };
    });
    return { ...frame, bones, meta: { ...frame.meta, calibrated: true } };
  }

  function applyRemoteCalibration(frame: TrackingFrame): TrackingFrame {
    return applyCalibration(frame, remoteCalibration);
  }

  let lastIngestLog = 0;
  function ingestFrame(frame: TrackingFrame) {
    const key = frame.source === 'camera' ? 'camera' : 'remote';
    if (key === 'remote') rawRemoteFrame = frame;
    if (key === 'camera') rawCameraFrame = frame;
    latest[key] = key === 'remote' ? applyRemoteCalibration(frame) : applyCalibration(frame, cameraCalibration);
    const merged = mergeFrames(latest, sourceMode, partOverrides);
    if (controllerMode && Date.now() - lastRelayAt >= RELAY_INTERVAL_MS) {
      bridgeClient?.sendRelay(merged);
      lastRelayAt = Date.now();
    }
    const applied = applyToVrm(merged);
    if (Date.now() - lastIngestLog > 2000) {
      const miss = applied.missed?.length ? ` missed=[${applied.missed.join(',')}]` : '';
      const norot = (frame.bones ?? []).filter((b) => !b.rot).map((b) => b.name);
      const norotS = norot.length ? ` norot=[${norot.join(',')}]` : '';
      const names = (merged.bones ?? []).map((b) => b.name).join(',');
      dbg(`frame ${key}: in b=${frame.bones?.length ?? 0} bs=${frame.blendshapes?.length ?? 0} -> merged b=${merged.bones?.length ?? 0} bs=${merged.blendshapes?.length ?? 0} -> applied b=${applied.bones} expr=${applied.expr}${miss}${norotS} names=[${names}]`);
      lastIngestLog = Date.now();
    }
  }

  function updateFreshness(now: number) {
    fpsFrames++;
    if (now - fpsLast >= 500) {
      fps = Math.round(fpsFrames * 1000 / (now - fpsLast));
      fpsFrames = 0;
      fpsLast = now;
    }
    if (now - lastFreshnessUpdate < 250) return;
    lastFreshnessUpdate = now;
    const label = (key: 'camera' | 'remote', name: string) => {
      const frame = latest[key];
      if (!frame) return `${name}: off`;
      const age = now - frame.ts;
      return `${name}: ${age < TRACKING_FRESHNESS_MS ? 'live' : 'STALE'} ${age}ms`;
    };
    setFreshnessStatus(`${label('camera', 'cam')} · ${label('remote', 'remote')}${remoteCalibration.size ? ' · calibrated' : ''} · ${fps} fps`);
  }

  function calibrateRemote() {
    const frame = rawRemoteFrame;
    if (!frame || Date.now() - frame.ts >= TRACKING_FRESHNESS_MS) {
      setStatus('remote source missing/stale; cannot calibrate');
      return;
    }
    const bones = frame.bones ?? [];
    if (!bones.some((b) => b.rot)) {
      setStatus('remote frame has no rotations; nothing to calibrate');
      return;
    }
    remoteCalibration.clear();
    for (const b of bones) {
      if (b.rot) remoteCalibration.set(b.name, new THREE.Quaternion(...b.rot).invert());
    }
    setStatus(`remote calibrated (${remoteCalibration.size} bones)`);
  }

  function clearRemoteCalibration() {
    remoteCalibration.clear();
    setStatus('remote calibration cleared');
  }

  function calibrateCameraFacing() {
    const frame = rawCameraFrame;
    if (!frame || Date.now() - frame.ts >= TRACKING_FRESHNESS_MS) {
      setStatus('camera source missing/stale; cannot calibrate facing');
      return;
    }
    const bones = frame.bones ?? [];
    if (!bones.some((b) => b.rot)) {
      setStatus('camera frame has no rotations; nothing to calibrate');
      return;
    }
    cameraCalibration.clear();
    // Facing-forward calibration: capture current camera pose as neutral.
    // This corrects camera yaw/offset when user is not perfectly facing camera.
    for (const b of bones) {
      if (b.rot) cameraCalibration.set(b.name, new THREE.Quaternion(...b.rot).invert());
    }
    setStatus(`camera facing calibrated (${cameraCalibration.size} bones). Face forward and click when neutral.`);
  }

  function setCameraPreview(enabled: boolean) {
    cameraPreviewEnabled = enabled;
    cameraVideo.style.display = enabled && cameraTracker?.getStatus() === 'running' ? 'block' : 'none';
    setStatus(enabled ? 'camera preview on' : 'camera preview off (tracking still running)');
  }

  function resetPose() {
    if (!vrm) { setStatus('no VRM loaded'); return; }
    vrm.humanoid?.resetNormalizedPose();
    vrm.expressionManager?.resetValues();
    captureRestBones();
    setStatus('pose reset');
  }

  function resetCamera() {
    camera.position.copy(CAM_POS);
    if (controls) {
      controls.target.copy(CAM_TARGET);
      controls.update();
    }
    setStatus('camera reset');
  }

  async function startCamera() {
    if (!cameraTracker) {
      cameraTracker = createCameraTracker({
        video: cameraVideo,
        onFrame: ingestFrame,
        onStatus: (s, detail) => {
          setCameraStatus(detail ? `${s}: ${detail}` : s);
          cameraVideo.style.display = cameraPreviewEnabled && s === 'running' ? 'block' : 'none';
        },
      });
    }
    setStatus('starting camera tracking...');
    await cameraTracker.start();
  }

  function stopCamera() {
    cameraTracker?.stop();
    cameraVideo.style.display = 'none';
    setCameraStatus('stopped');
    setStatus('camera tracking stopped');
  }

  function connectBridge(url: string, role: 'controller' | 'output' = 'controller') {
    if (!url) { setBridgeStatus('missing URL'); return; }
    bridgeClient?.disconnect();
    bridgeClient = createBridgeClient({
      url,
      role,
      onFrame: (frame) => {
        // Halaman output menerima frame hasil blending controller (sudah final).
        if (role === 'output') { ingestFrame(frame); return; }
        if (frame.source !== 'camera') ingestFrame(frame);
      },
      onStatus: (s, detail) => setBridgeStatus(detail ? `${s}: ${detail}` : s),
    });
    bridgeClient.connect();
    setStatus(`connecting bridge ${url} (${role})`);
  }

  function connectOutput(url: string) {
    connectBridge(url, 'output');
  }

  function disconnectBridge() {
    bridgeClient?.disconnect();
    setBridgeStatus('disconnected');
    setStatus('bridge disconnected');
  }

  function setSourceMode(mode: SourceMode) {
    sourceMode = mode;
    setStatus(`source mode: ${mode}`);
  }

  function setPartOverride(part: BodyPart, pref: SourcePreference) {
    if (pref === 'auto') delete partOverrides[part];
    else partOverrides[part] = pref;
    setStatus(`${part} source: ${pref}`);
  }

  async function startWhip(url: string) {
    if (!url) { setStreamStatus('missing WHIP URL'); return; }
    if (!renderer) { setStreamStatus('WHIP tidak tersedia di mode controller (tanpa canvas)'); return; }
    whipPublisher = createWhipPublisher({
      canvas: renderer.domElement,
      url,
      onStatus: (s, detail) => setStreamStatus(detail ? `${s}: ${detail}` : s),
    });
    await whipPublisher.start();
  }

  async function stopWhip() {
    await whipPublisher?.stop();
    setStreamStatus('stopped (OBS fallback available)');
  }

  return {
    start() {
      if (obsMode && !setupMode) document.body.classList.add('obs-mode');
      if (controllerMode) document.body.classList.add('controller-mode');
      resize();
      window.addEventListener('resize', resize);
      setVrmStatus('none (upload .vrm)');
      setBgStatus(transparentBg ? 'transparent (OBS)' : 'default');
      setCameraStatus('idle');
      setBridgeStatus('disconnected');
      setStreamStatus(import.meta.env.VITE_ENABLE_WHIP === 'true' ? 'WHIP ready (optional)' : 'OBS Browser Source mode ready');
      setFreshnessStatus('cam: off · remote: off');
      setRelayStatus('idle');
      // WS aktif sejak awal sesi; tombol Connect bridge tetap bisa untuk ganti URL.
      if (controllerMode) {
        connectBridge(bridgeWsUrl());
        setStatus('controller mode: 3D render off, relay pose ke bridge');
      } else if (obsMode) {
        connectOutput(bridgeWsUrl());
        setStatus('OBS output mode: menunggu pose dari controller');
      } else {
        connectBridge(bridgeWsUrl());
        setStatus('ready - upload VRM from web');
      }

      // OBS Browser Source tidak bisa memakai file input: ambil VRM yang tersimpan di server.
      const explicitVrmUrl = params.get('vrm');
      const vrmUrl = explicitVrmUrl || (!controllerMode ? vrmApiUrl() : undefined);
      if (vrmUrl) void loadVrmFromUrl(vrmUrl, !explicitVrmUrl);
      if (!controllerMode) void loadBackgroundFromUrl(backgroundApiUrl(), true);
      // Kamera butuh permission browser; coba otomatis, fallback ke tombol Start camera.
      if (!obsMode && params.get('camera') !== '0') {
        void startCamera().catch((err) => dbg(`auto camera skipped: ${err instanceof Error ? err.message : String(err)}`));
      }
      raf = window.requestAnimationFrame(frame);
    },
    dispose() {
      void stopWhip();
      disconnectBridge();
      stopCamera();
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(raf);
      clearBackground(false);
      if (vrm) { scene.remove(vrm.scene); VRMUtils.deepDispose(vrm.scene); }
      renderer?.dispose();
    },
    loadVrmFromFile,
    uploadVrmToServer,
    uploadBackgroundToServer,
    loadBackgroundFromFile,
    resetPose,
    resetCamera,
    clearBackground,
    startCamera,
    stopCamera,
    calibrateCameraFacing,
    setCameraPreview,
    connectBridge,
    connectOutput,
    disconnectBridge,
    setSourceMode,
    setPartOverride,
    calibrateRemote,
    clearRemoteCalibration,
    startWhip,
    stopWhip,
  };
}
