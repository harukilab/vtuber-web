import { WebSocketServer } from 'ws';
import { safeParseTrackingFrame, type TrackingFrame } from '@vtuber-web/shared';
import { startOscAdapter, type OscProfile } from './adapters/osc';

const HOST = process.env.BRIDGE_HOST ?? '127.0.0.1';
const PORT = Number(process.env.BRIDGE_WS_PORT ?? 8787);
const OSC_HOST = process.env.OSC_LISTEN_HOST ?? '127.0.0.1';
const OSC_PORT = Number(process.env.OSC_LISTEN_PORT ?? 9000);

const VALID_PROFILES: readonly OscProfile[] = ['auto', 'vmc', 'slimevr'];
function parseProfile(value: string): OscProfile {
  return VALID_PROFILES.includes(value as OscProfile) ? value as OscProfile : 'auto';
}
const OSC_PROFILE = parseProfile(process.env.OSC_PROFILE ?? 'auto');

const wss = new WebSocketServer({ host: HOST, port: PORT });

let lastInvalidLog = 0;
function broadcast(frame: TrackingFrame) {
  const parsed = safeParseTrackingFrame(frame);
  if (!parsed.success) {
    if (Date.now() - lastInvalidLog > 1000) {
      console.warn('[bridge] dropped invalid tracking frame');
      lastInvalidLog = Date.now();
    }
    return;
  }
  const data = JSON.stringify(parsed.data);
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) client.send(data);
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ type: 'bridge.hello', v: 1, ts: Date.now(), msg: 'vtuber-web bridge ready' }));
  ws.on('message', (raw) => {
    // Allows local tools/web to inject normalized frames during development.
    try {
      const parsed = JSON.parse(String(raw));
      const result = safeParseTrackingFrame(parsed);
      if (result.success) broadcast(result.data);
    } catch {
      // ignore invalid dev messages
    }
  });
});

console.log(`[bridge] ws listening on ws://${HOST}:${PORT}`);

startOscAdapter({
  host: OSC_HOST,
  port: OSC_PORT,
  profile: OSC_PROFILE,
  onFrame: broadcast,
  onError: (err) => console.warn('[bridge] osc error', (err as any)?.message ?? err),
});

console.log(`[bridge] OSC profiles active: ${OSC_PROFILE} (VMC + SlimeVR VRChat trackers when auto)`);
