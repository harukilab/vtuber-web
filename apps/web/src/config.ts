// Default lokal; bisa di-override lewat env (lihat docs/STREAMING.md).
export const DEFAULT_BRIDGE_WS_URL = 'ws://127.0.0.1:8787';
export const DEFAULT_VRM_API_URL = 'http://127.0.0.1:8788/api/vrm';
export const DEFAULT_BG_API_URL = 'http://127.0.0.1:8788/api/background';

export function bridgeWsUrl(): string {
  return import.meta.env.VITE_BRIDGE_WS_URL || DEFAULT_BRIDGE_WS_URL;
}

export function vrmApiUrl(): string {
  return import.meta.env.VITE_VRM_API_URL || DEFAULT_VRM_API_URL;
}

export function backgroundApiUrl(): string {
  return import.meta.env.VITE_BG_API_URL || DEFAULT_BG_API_URL;
}
