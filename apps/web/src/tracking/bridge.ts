import {
  safeParseTrackingFrame,
  safeParseTrackingRelay,
  toTrackingRelay,
  type TrackingFrame,
} from '@vtuber-web/shared';

export type BridgeStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'stopped';
export type BridgeRole = 'controller' | 'output';

export interface BridgeClient {
  connect(): void;
  disconnect(): void;
  getStatus(): BridgeStatus;
  /** Kirim frame hasil blending controller agar diteruskan ke halaman output/OBS. */
  sendRelay(frame: TrackingFrame): void;
}

type Opts = {
  url: string;
  role?: BridgeRole;
  onFrame: (frame: TrackingFrame) => void;
  onStatus: (status: BridgeStatus, detail?: string) => void;
};

export function createBridgeClient({ url, role = 'controller', onFrame, onStatus }: Opts): BridgeClient {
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
      const endpoint = role === 'output' ? `${url}${url.includes('?') ? '&' : '?'}role=output` : url;
      ws = new WebSocket(endpoint);
      ws.onopen = () => setStatus('connected', endpoint);
      ws.onclose = () => { if (!manualClose) { setStatus('error', 'disconnected, retrying'); scheduleReconnect(); } else setStatus('stopped'); };
      ws.onerror = () => setStatus('error', 'websocket error');
      ws.onmessage = (ev) => {
        try {
          const parsed: unknown = JSON.parse(String(ev.data));
          if (parsed && typeof parsed === 'object' && (parsed as { type?: unknown }).type === 'bridge.hello') return;

          if ((parsed as { type?: unknown })?.type === 'tracking.relay') {
            const relay = safeParseTrackingRelay(parsed);
            if (relay.success && role === 'output') onFrame(relay.data.frame);
            return;
          }

          // Output hanya menerima frame hasil controller; frame mentah diabaikan.
          if (role === 'output') return;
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
    sendRelay(frame) {
      if (role === 'output' || ws?.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify(toTrackingRelay(frame)));
    },
    disconnect() {
      manualClose = true;
      clearReconnect();
      ws?.close();
      ws = undefined;
      setStatus('stopped');
    },
  };
}
