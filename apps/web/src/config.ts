// Default lewat proxy Vite (`/api`, `/ws`) agar works di http maupun https.
// Bisa di-override lewat env (lihat docs/STREAMING.md).
const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';

export const DEFAULT_BRIDGE_WS_URL = `${wsProtocol}//${window.location.host}/ws`;
export const DEFAULT_VRM_API_URL = '/api/vrm';
export const DEFAULT_BG_API_URL = '/api/background';

export function bridgeWsUrl(): string {
  return import.meta.env.VITE_BRIDGE_WS_URL || DEFAULT_BRIDGE_WS_URL;
}

export function vrmApiUrl(): string {
  return import.meta.env.VITE_VRM_API_URL || DEFAULT_VRM_API_URL;
}

export function backgroundApiUrl(): string {
  return import.meta.env.VITE_BG_API_URL || DEFAULT_BG_API_URL;
}
