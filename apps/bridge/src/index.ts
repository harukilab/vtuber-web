import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { safeParseTrackingFrame, safeParseTrackingRelay, type TrackingFrame } from '@vtuber-web/shared';
import { startOscAdapter, type OscProfile } from './adapters/osc';

const HOST = process.env.BRIDGE_HOST ?? '127.0.0.1';
const PORT = Number(process.env.BRIDGE_WS_PORT ?? 8787);
const OSC_HOST = process.env.OSC_LISTEN_HOST ?? '127.0.0.1';
const OSC_PORT = Number(process.env.OSC_LISTEN_PORT ?? 9000);
const HTTP_HOST = process.env.BRIDGE_HTTP_HOST ?? HOST;
const HTTP_PORT = Number(process.env.BRIDGE_HTTP_PORT ?? 8788);
const VRM_DIR = process.env.VRM_STORAGE_DIR ?? path.resolve(process.cwd(), 'storage/vrm');
const VRM_FILE = path.join(VRM_DIR, 'model.vrm');
const BG_META_FILE = path.join(VRM_DIR, 'background.meta.json');
const BG_ALLOWED_EXTS = new Set(['.hdr', '.glb', '.gltf']);
const MAX_FILE_BYTES = 100 * 1024 * 1024;

const VALID_PROFILES: readonly OscProfile[] = ['auto', 'vmc', 'slimevr'];
function parseProfile(value: string): OscProfile {
  return VALID_PROFILES.includes(value as OscProfile) ? value as OscProfile : 'auto';
}
const OSC_PROFILE = parseProfile(process.env.OSC_PROFILE ?? 'auto');

const wss = new WebSocketServer({ host: HOST, port: PORT });

type BridgeRole = 'controller' | 'output';
const roles = new WeakMap<WebSocket, BridgeRole>();
const isOutput = (client: WebSocket) => roles.get(client) === 'output';

let lastInvalidLog = 0;
function warnInvalid(kind: string) {
  if (Date.now() - lastInvalidLog > 1000) {
    console.warn(`[bridge] dropped invalid ${kind}`);
    lastInvalidLog = Date.now();
  }
}

/** Frame mentah (OSC/dev): tidak dikirim ke client output agar tidak menimpa pose hasil controller. */
function broadcast(frame: TrackingFrame) {
  const parsed = safeParseTrackingFrame(frame);
  if (!parsed.success) { warnInvalid('tracking frame'); return; }
  const data = JSON.stringify(parsed.data);
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN && !isOutput(client)) client.send(data);
  }
}

/** Frame hasil blending controller: hanya dikirim ke client output (OBS). */
function broadcastRelay(frame: TrackingFrame) {
  const parsed = safeParseTrackingFrame(frame);
  if (!parsed.success) { warnInvalid('relay frame'); return; }
  const data = JSON.stringify({ v: 1, type: 'tracking.relay', ts: Date.now(), frame: parsed.data });
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN && isOutput(client)) client.send(data);
  }
}

wss.on('connection', (ws, req) => {
  const query = req.url?.split('?')[1] ?? '';
  const role: BridgeRole = new URLSearchParams(query).get('role') === 'output' ? 'output' : 'controller';
  roles.set(ws, role);
  ws.send(JSON.stringify({ type: 'bridge.hello', v: 1, ts: Date.now(), msg: 'vtuber-web bridge ready', role }));
  ws.on('message', (raw) => {
    // Frame mentah dari tool/dev lokal, atau frame hasil controller untuk diteruskan ke OBS.
    try {
      const parsed = JSON.parse(String(raw));
      const relay = safeParseTrackingRelay(parsed);
      if (relay.success && role !== 'output') { broadcastRelay(relay.data.frame); return; }
      if (isTrackingRelayLike(parsed)) { warnInvalid('relay frame'); return; }
      const result = safeParseTrackingFrame(parsed);
      if (result.success && role !== 'output') broadcast(result.data);
    } catch {
      // ignore invalid dev messages
    }
  });
  ws.on('close', () => roles.delete(ws));
});

function isTrackingRelayLike(value: unknown): boolean {
  return !!value && typeof value === 'object' && (value as { type?: unknown }).type === 'tracking.relay';
}

// Penyimpanan aset di server: upload sekali dari web, halaman OBS tinggal fetch.
async function readBody(req: import('node:http').IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.from(chunk as Uint8Array);
    size += buf.length;
    if (size > MAX_FILE_BYTES) throw new Error('file too large');
    chunks.push(buf);
  }
  if (!size) throw new Error('empty body');
  return Buffer.concat(chunks);
}

async function readBackgroundMeta(): Promise<{ name: string; ext: string } | undefined> {
  try {
    const parsed = JSON.parse(await readFile(BG_META_FILE, 'utf8')) as { name?: unknown; ext?: unknown };
    const ext = String(parsed.ext ?? '').toLowerCase();
    if (!BG_ALLOWED_EXTS.has(ext)) return undefined;
    return { name: String(parsed.name ?? `background${ext}`), ext };
  } catch { return undefined; }
}

const httpServer = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  const json = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
    const url = new URL(req.url ?? '/', `http://${HTTP_HOST}:${HTTP_PORT}`);
    const route = url.pathname;

    if (route !== '/api/vrm' && route !== '/api/background') { json(404, { ok: false, error: 'not found' }); return; }
    await mkdir(VRM_DIR, { recursive: true });

    if (req.method === 'POST') {
      const body = await readBody(req);
      if (route === '/api/vrm') {
        await writeFile(VRM_FILE, body);
        console.log(`[bridge] saved VRM (${body.length} bytes)`);
        json(200, { ok: true, bytes: body.length, url: '/api/vrm' });
        return;
      }
      const name = url.searchParams.get('name') ?? '';
      const ext = path.extname(name).toLowerCase();
      if (!BG_ALLOWED_EXTS.has(ext)) { json(400, { ok: false, error: 'unsupported background format' }); return; }
      const target = path.join(VRM_DIR, `background${ext}`);
      await writeFile(target, body);
      await writeFile(BG_META_FILE, JSON.stringify({ name, ext }));
      console.log(`[bridge] saved background ${ext} (${body.length} bytes)`);
      json(200, { ok: true, bytes: body.length, ext, url: '/api/background' });
      return;
    }

    if (req.method === 'GET') {
      if (route === '/api/vrm') {
        try {
          const info = await stat(VRM_FILE);
          const body = await readFile(VRM_FILE);
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Length': body.length,
            'Cache-Control': 'no-store',
            'X-Vrm-Updated-At': info.mtime.toISOString(),
          }).end(body);
        } catch { json(404, { ok: false, error: 'no saved VRM' }); }
        return;
      }
      const meta = await readBackgroundMeta();
      if (!meta) { json(404, { ok: false, error: 'no saved background' }); return; }
      try {
        const body = await readFile(path.join(VRM_DIR, `background${meta.ext}`));
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': body.length,
          'Cache-Control': 'no-store',
          'X-Background-Name': encodeURIComponent(meta.name),
        }).end(body);
      } catch { json(404, { ok: false, error: 'no saved background' }); }
      return;
    }

    json(405, { ok: false, error: 'method not allowed' });
  } catch (err) {
    const message = (err as Error)?.message ?? String(err);
    console.warn('[bridge] http error', message);
    if (!res.headersSent) json(message === 'file too large' ? 413 : 400, { ok: false, error: message });
    else res.end();
  }
});
httpServer.listen(HTTP_PORT, HTTP_HOST, () => {
  console.log(`[bridge] asset HTTP listening on http://${HTTP_HOST}:${HTTP_PORT}/api/vrm`);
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
