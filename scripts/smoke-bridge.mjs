import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import OSC from 'osc';

const root = fileURLToPath(new URL('..', import.meta.url));
const OSC_PORT = 19000;
const WS_PORT = 18787;

const child = spawn('npx', ['--no-install', 'tsx', 'apps/bridge/src/index.ts'], {
  cwd: root,
  env: {
    ...process.env,
    BRIDGE_HOST: '127.0.0.1',
    BRIDGE_WS_PORT: String(WS_PORT),
    OSC_LISTEN_HOST: '127.0.0.1',
    OSC_LISTEN_PORT: String(OSC_PORT),
    OSC_PROFILE: 'auto',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', (buf) => process.stdout.write(`[bridge] ${buf}`));
child.stderr.on('data', (buf) => process.stderr.write(`[bridge] ${buf}`));

const cleanup = () => {
  try { child.kill('SIGTERM'); } catch {}
};
process.on('exit', cleanup);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${WS_PORT}`);
      await new Promise((resolve, reject) => {
        ws.once('open', resolve);
        ws.once('error', reject);
      });
      return ws;
    } catch {
      await sleep(250);
    }
  }
  throw new Error('bridge WS did not start');
}

const ws = await connectWs();
const frames = [];
ws.on('message', (raw) => {
  const msg = JSON.parse(String(raw));
  if (msg.type === 'tracking.frame') frames.push(msg);
});

const udp = new OSC.UDPPort({ remoteAddress: '127.0.0.1', remotePort: OSC_PORT });
udp.open();
await sleep(200);
udp.send({ address: '/tracking/trackers/1/position', args: [0, 1, 0] });
udp.send({ address: '/tracking/trackers/1/rotation', args: [0, 0, 0] });
udp.send({ address: '/VMC/Ext/Blend/Val', args: ['JawOpen', 0.5] });
await sleep(700);

const sources = new Set(frames.map((f) => f.source));
const slime = frames.find((f) => f.source === 'slimevr' && f.bones?.some((b) => b.name === 'Hips'));
const vmc = frames.find((f) => f.source === 'vmc' && f.blendshapes?.some((b) => b.name === 'JawOpen'));
const ok = !!slime && !!vmc;

udp.close();
ws.close();
cleanup();

console.log(`bridge smoke: ${ok ? 'PASS' : 'FAIL'} (sources=${[...sources].join(',') || 'none'})`);
process.exitCode = ok ? 0 : 1;
