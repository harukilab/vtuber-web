import { safeParseTrackingFrame, type TrackingFrame } from '@vtuber-web/shared';

export type BridgeStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'stopped';

export interface BridgeClient {
  connect(): void;
  disconnect(): void;
  getStatus(): BridgeStatus;
}

type Opts = {
  url: string;
  onFrame: (frame: TrackingFrame) => void;
  onStatus: (status: BridgeStatus, detail?: string) => void;
};

export function createBridgeClient({ url, onFrame, onStatus }: Opts): BridgeClient {
  let ws: WebSocket | undefined;
  let status: BridgeStatus = 'idle';
  let reconnectTimer: number | undefined;
  let manualClose = false;

  const setStatus = (s: BridgeStatus, detail?: string) => { status = s; onStatus(s, detail); };
  const clearReconnect = () => { if (reconnectTimer) { window.clearTimeout(reconnectTimer); reconnectTimer = undefined; } };

  const scheduleReconnect = () => {
    if (manualClose) return;
    clearReconnect();
    reconnectTimer = window.setTimeout(() => connect(), 2000);
  };

  function connect() {
    clearReconnect();
    manualClose = false;
    try {
      setStatus('connecting', url);
      ws = new WebSocket(url);
      ws.onopen = () => setStatus('connected', url);
      ws.onclose = () => { if (!manualClose) { setStatus('error', 'disconnected, retrying'); scheduleReconnect(); } else setStatus('stopped'); };
      ws.onerror = () => setStatus('error', 'websocket error');
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data));
          if (parsed?.type === 'bridge.hello') return;
          const result = safeParseTrackingFrame(parsed);
          if (result.success) onFrame(result.data);
        } catch { /* ignore non-frame */ }
      };
    } catch (err) {
      setStatus('error', err instanceof Error ? err.message : String(err));
      scheduleReconnect();
    }
  }

  return {
    getStatus: () => status,
    connect,
    disconnect() {
      manualClose = true;
      clearReconnect();
      ws?.close();
      ws = undefined;
      setStatus('stopped');
    },
  };
}
