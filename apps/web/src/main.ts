import './style.css';
import { BODY_PARTS, type BodyPart, type SourcePreference } from '@vtuber-web/shared';
import { createApp } from './app';
import { backgroundApiUrl, vrmApiUrl } from './config';

const viewport = document.getElementById('viewport');
const vrmFile = document.getElementById('vrm-file');
const bgFile = document.getElementById('bg-file');
const resetPose = document.getElementById('reset-pose');
const resetCamera = document.getElementById('reset-camera');
const clearBg = document.getElementById('clear-bg');
const cameraStart = document.getElementById('camera-start');
const cameraStop = document.getElementById('camera-stop');
const cameraCalibrate = document.getElementById('camera-calibrate');
const cameraPreview = document.getElementById('camera-preview');
const cameraVideo = document.getElementById('camera-video');
const bridgeUrl = document.getElementById('bridge-url');
const bridgeConnect = document.getElementById('bridge-connect');
const bridgeDisconnect = document.getElementById('bridge-disconnect');
const sourceMode = document.getElementById('source-mode');
const remoteCalibrate = document.getElementById('remote-calibrate');
const remoteCalibrateClear = document.getElementById('remote-calibrate-clear');
const whipUrl = document.getElementById('whip-url');
const whipStart = document.getElementById('whip-start');
const whipStop = document.getElementById('whip-stop');
const obsUrlNormal = document.getElementById('obs-url-normal');
const obsUrlClean = document.getElementById('obs-url-clean');
const obsUrlController = document.getElementById('obs-url-controller');
const status = document.getElementById('status');
const statusVrm = document.getElementById('status-vrm');
const statusBg = document.getElementById('status-bg');
const statusCamera = document.getElementById('status-camera');
const statusBridge = document.getElementById('status-bridge');
const statusFreshness = document.getElementById('status-freshness');
const statusRelay = document.getElementById('status-relay');
const statusStream = document.getElementById('status-stream');
const debugLog = document.getElementById('debug-log');

const ok = viewport instanceof HTMLElement && vrmFile instanceof HTMLInputElement && bgFile instanceof HTMLInputElement
  && resetPose instanceof HTMLButtonElement && resetCamera instanceof HTMLButtonElement && clearBg instanceof HTMLButtonElement
  && cameraStart instanceof HTMLButtonElement && cameraStop instanceof HTMLButtonElement && cameraCalibrate instanceof HTMLButtonElement && cameraPreview instanceof HTMLInputElement && cameraVideo instanceof HTMLVideoElement
  && bridgeUrl instanceof HTMLInputElement && bridgeConnect instanceof HTMLButtonElement && bridgeDisconnect instanceof HTMLButtonElement
  && sourceMode instanceof HTMLSelectElement && remoteCalibrate instanceof HTMLButtonElement && remoteCalibrateClear instanceof HTMLButtonElement
  && whipUrl instanceof HTMLInputElement && whipStart instanceof HTMLButtonElement && whipStop instanceof HTMLButtonElement
  && obsUrlNormal instanceof HTMLInputElement && obsUrlClean instanceof HTMLInputElement && obsUrlController instanceof HTMLInputElement
  && status instanceof HTMLElement && statusVrm instanceof HTMLElement && statusBg instanceof HTMLElement
  && statusCamera instanceof HTMLElement && statusBridge instanceof HTMLElement && statusFreshness instanceof HTMLElement && statusRelay instanceof HTMLElement && statusStream instanceof HTMLElement
  && debugLog instanceof HTMLElement;
if (!ok) throw new Error('Missing required DOM elements');

const pushDebug = (msg: string) => {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`;
  debugLog.textContent = `${line}\n${debugLog.textContent ?? ''}`.slice(0, 4000);
};
window.addEventListener('error', (e) => pushDebug(`error: ${e.message}`));
window.addEventListener('unhandledrejection', (e) => pushDebug(`promise: ${String((e as PromiseRejectionEvent).reason)}`));

const overrideSelects = BODY_PARTS.map((part) => {
  const el = document.getElementById(`override-${part}`);
  if (!(el instanceof HTMLSelectElement)) throw new Error(`Missing #override-${part}`);
  return [part, el] as const;
});

const whipEnabled = import.meta.env.VITE_ENABLE_WHIP === 'true';
const vrmSaveUrl = vrmApiUrl();
const bgSaveUrl = backgroundApiUrl();
bridgeUrl.value = import.meta.env.VITE_BRIDGE_WS_URL || bridgeUrl.value;
whipUrl.value = import.meta.env.VITE_MEDIAMTX_WHIP_URL || whipUrl.value;
whipStart.disabled = !whipEnabled;
whipStop.disabled = !whipEnabled;

const baseUrl = window.location.origin + window.location.pathname;
obsUrlNormal.value = baseUrl;
obsUrlClean.value = `${baseUrl}?obs=1`;
obsUrlController.value = `${baseUrl}?controller=1`;

const app = createApp({
  viewport, status, statusVrm, statusBg, statusCamera, statusBridge, statusStream, statusFreshness, statusRelay, cameraVideo,
  onDebug: pushDebug,
});
app.start();

vrmFile.addEventListener('change', async () => {
  const file = vrmFile.files?.[0];
  if (!file) return;
  await app.loadVrmFromFile(file);
  try {
    await app.uploadVrmToServer(file, vrmSaveUrl);
  } catch (err) {
    pushDebug(`VRM server save failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  vrmFile.value = '';
});
bgFile.addEventListener('change', async () => {
  const file = bgFile.files?.[0];
  if (!file) return;
  await app.loadBackgroundFromFile(file);
  try {
    await app.uploadBackgroundToServer(file, bgSaveUrl);
  } catch (err) {
    pushDebug(`Background server save failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  bgFile.value = '';
});
resetPose.addEventListener('click', () => app.resetPose());
resetCamera.addEventListener('click', () => app.resetCamera());
clearBg.addEventListener('click', () => app.clearBackground());
cameraStart.addEventListener('click', () => { void app.startCamera(); });
cameraStop.addEventListener('click', () => app.stopCamera());
cameraCalibrate.addEventListener('click', () => app.calibrateCameraFacing());
cameraPreview.addEventListener('change', () => app.setCameraPreview(cameraPreview.checked));
bridgeConnect.addEventListener('click', () => app.connectBridge(bridgeUrl.value.trim()));
bridgeDisconnect.addEventListener('click', () => app.disconnectBridge());
sourceMode.addEventListener('change', () => { const v = sourceMode.value; if (v === 'camera' || v === 'remote' || v === 'hybrid') app.setSourceMode(v); });
remoteCalibrate.addEventListener('click', () => app.calibrateRemote());
remoteCalibrateClear.addEventListener('click', () => app.clearRemoteCalibration());

const PREFERENCES: readonly SourcePreference[] = ['auto', 'camera', 'remote'];
for (const [part, el] of overrideSelects) {
  el.addEventListener('change', () => {
    const value = el.value;
    if (PREFERENCES.includes(value as SourcePreference)) app.setPartOverride(part as BodyPart, value as SourcePreference);
  });
}

whipStart.addEventListener('click', () => { void app.startWhip(whipUrl.value.trim()); });
whipStop.addEventListener('click', () => { void app.stopWhip(); });

window.addEventListener('beforeunload', () => app.dispose());

// OBS clean mode: hide control panel and render transparent canvas.
// Use: http://host:5177/?obs=1  (or &transparent=1&grid=0)
const params = new URLSearchParams(window.location.search);
if ((params.get('obs') === '1' || params.get('clean') === '1') && params.get('setup') !== '1') {
  document.body.classList.add('obs-mode');
}
