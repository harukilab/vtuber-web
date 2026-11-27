import osc from 'osc';
import {
  TRACKING_SCHEMA_VERSION,
  type Quat,
  type TrackingBone,
  type TrackingBlendshape,
  type TrackingFrame,
  type Vec3,
} from '@vtuber-web/shared';

export type OscProfile = 'auto' | 'vmc' | 'slimevr';

export type OscAdapterOpts = {
  host: string;
  port: number;
  profile?: OscProfile;
  onFrame: (frame: TrackingFrame) => void;
  onError?: (err: unknown) => void;
};

/**
 * SlimeVR -> VRChat OSC tracker IDs. Do not renumber: third-party apps rely on it.
 * Source: SlimeVR-Server VRCOSCHandler.getVRCOSCTrackersId().
 */
export const SLIMEVR_TRACKER_BONE: Readonly<Record<number, string>> = Object.freeze({
  1: 'Hips',
  2: 'LeftFoot',
  3: 'RightFoot',
  4: 'LeftUpperLeg',
  5: 'RightUpperLeg',
  6: 'UpperChest',
  7: 'LeftUpperArm',
  8: 'RightUpperArm',
});

/** Common VSeeFace/MMD-style VMC bone names -> VRM humanoid names. */
export const VMC_BONE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  Root: 'Hips',
  J_Bip_C_Hips: 'Hips',
  J_Bip_C_Spine: 'Spine',
  J_Bip_C_Chest: 'Chest',
  J_Bip_C_UpperChest: 'UpperChest',
  J_Bip_C_Neck: 'Neck',
  J_Bip_C_Head: 'Head',
  J_Bip_L_Shoulder: 'LeftShoulder',
  J_Bip_L_UpperArm: 'LeftUpperArm',
  J_Bip_L_LowerArm: 'LeftLowerArm',
  J_Bip_L_Hand: 'LeftHand',
  J_Bip_R_Shoulder: 'RightShoulder',
  J_Bip_R_UpperArm: 'RightUpperArm',
  J_Bip_R_LowerArm: 'RightLowerArm',
  J_Bip_R_Hand: 'RightHand',
  J_Bip_L_UpperLeg: 'LeftUpperLeg',
  J_Bip_L_LowerLeg: 'LeftLowerLeg',
  J_Bip_L_Foot: 'LeftFoot',
  J_Bip_L_Toe: 'LeftToes',
  J_Bip_L_ToeBase: 'LeftToes',
  J_Bip_R_UpperLeg: 'RightUpperLeg',
  J_Bip_R_LowerLeg: 'RightLowerLeg',
  J_Bip_R_Foot: 'RightFoot',
  J_Bip_R_Toe: 'RightToes',
  J_Bip_R_ToeBase: 'RightToes',
});

export function mapVmcBoneName(raw: string): string {
  const name = raw.trim();
  return VMC_BONE_ALIASES[name] ?? name;
}

/** Euler (radians, order YXZ) -> quaternion [x,y,z,w], same convention as three.js Euler 'YXZ'. */
export function eulerYxzToQuat(rx: number, ry: number, rz: number): Quat {
  const c1 = Math.cos(rx / 2);
  const c2 = Math.cos(ry / 2);
  const c3 = Math.cos(rz / 2);
  const s1 = Math.sin(rx / 2);
  const s2 = Math.sin(ry / 2);
  const s3 = Math.sin(rz / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 - s1 * s2 * c3,
    c1 * c2 * c3 + s1 * s2 * s3,
  ];
}

/**
 * SlimeVR sends VRChat tracker rotations as Euler degrees (order YXZ) derived from
 * quaternion (w, -x, -y, z). Invert that sign flip to recover the server quaternion.
 */
export function slimevrEulerDegYxzToQuat(rxDeg: number, ryDeg: number, rzDeg: number): Quat {
  const [x, y, z, w] = eulerYxzToQuat(
    rxDeg * Math.PI / 180,
    ryDeg * Math.PI / 180,
    rzDeg * Math.PI / 180,
  );
  return [-x, -y, z, w];
}

type Pending = {
  bones: Map<string, TrackingBone>;
  blendshapes: Map<string, TrackingBlendshape>;
  lastFlush: number;
};

const argValue = (arg: unknown): unknown => {
  if (arg && typeof arg === 'object' && 'value' in arg) return (arg as { value: unknown }).value;
  return arg;
};

const numArg = (args: unknown[], index: number): number | undefined => {
  const n = Number(argValue(args[index]));
  return Number.isFinite(n) ? n : undefined;
};

const strArg = (args: unknown[], index: number): string | undefined => {
  const v = argValue(args[index]);
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
};

const vec3Arg = (args: unknown[], offset: number): Vec3 | undefined => {
  const x = numArg(args, offset);
  const y = numArg(args, offset + 1);
  const z = numArg(args, offset + 2);
  return x !== undefined && y !== undefined && z !== undefined ? [x, y, z] : undefined;
};

const quatArg = (args: unknown[], offset: number): Quat | undefined => {
  const x = numArg(args, offset);
  const y = numArg(args, offset + 1);
  const z = numArg(args, offset + 2);
  const w = numArg(args, offset + 3);
  return x !== undefined && y !== undefined && z !== undefined && w !== undefined ? [x, y, z, w] : undefined;
};

function mergeBone(pending: Pending, name: string, rot?: Quat, pos?: Vec3): void {
  const prev = pending.bones.get(name);
  pending.bones.set(name, { name, rot: rot ?? prev?.rot, pos: pos ?? prev?.pos });
}

export function startOscAdapter({ host, port, profile = 'auto', onFrame, onError }: OscAdapterOpts) {
  const udp = new osc.UDPPort({ localAddress: host, localPort: port, metadata: true });
  const pending: Record<'vmc' | 'slimevr', Pending> = {
    vmc: { bones: new Map(), blendshapes: new Map(), lastFlush: 0 },
    slimevr: { bones: new Map(), blendshapes: new Map(), lastFlush: 0 },
  };

  function flush(key: 'vmc' | 'slimevr') {
    const p = pending[key];
    if (!p.bones.size && !p.blendshapes.size) return;
    const bones: TrackingBone[] = [];
    for (const [name, bone] of p.bones) {
      // OSC pos/rot arrive as separate messages; don't emit bones without rotation.
      if (!bone.rot) continue;
      bones.push(bone);
      p.bones.delete(name);
    }
    if (!bones.length && !p.blendshapes.size) return;
    const frame: TrackingFrame = {
      v: TRACKING_SCHEMA_VERSION,
      type: 'tracking.frame',
      source: key,
      ts: Date.now(),
      bones,
      blendshapes: [...p.blendshapes.values()],
      meta: { calibrated: false, space: key === 'slimevr' ? 'world' : 'vrm', confidence: 1 },
    };
    p.blendshapes.clear();
    p.lastFlush = Date.now();
    onFrame(frame);
  }

  const maybeFlush = (key: 'vmc' | 'slimevr') => {
    if (Date.now() - pending[key].lastFlush >= 16) flush(key);
  };

  function handleVmc(address: string, args: unknown[]): boolean {
    if (!address.startsWith('/VMC/Ext/')) return false;
    const p = pending.vmc;
    if (address === '/VMC/Ext/Bone/Pos' && args.length >= 8) {
      const rawName = strArg(args, 0);
      if (!rawName) return true;
      mergeBone(p, mapVmcBoneName(rawName), quatArg(args, 4), vec3Arg(args, 1));
    } else if (address === '/VMC/Ext/Root/Pos' && args.length >= 8) {
      // VMC root is the world-space hip/root transform; map it to the VRM Hips bone.
      mergeBone(p, 'Hips', quatArg(args, 4), vec3Arg(args, 1));
    } else if (address === '/VMC/Ext/Blend/Val' && args.length >= 2) {
      const name = strArg(args, 0);
      const value = numArg(args, 1);
      if (name && value !== undefined) {
        p.blendshapes.set(name, { name, value: Math.max(0, Math.min(1, value)) });
      }
    }
    return true;
  }

  function handleSlimeVr(address: string, args: unknown[]): boolean {
    const match = /^\/tracking\/trackers\/(head|[1-8])\/(position|rotation)$/.exec(address);
    if (!match) return false;
    const id = match[1];
    const kind = match[2];
    const name = id === 'head' ? 'Head' : SLIMEVR_TRACKER_BONE[Number(id)];
    if (!name) return true;
    const p = pending.slimevr;
    if (kind === 'position') {
      const raw = vec3Arg(args, 0);
      if (raw) {
        // SlimeVR/VRChat uses Unity left-handed space (z is flipped vs three.js).
        mergeBone(p, name, undefined, [raw[0], raw[1], -raw[2]]);
      }
    } else {
      const rx = numArg(args, 0);
      const ry = numArg(args, 1);
      const rz = numArg(args, 2);
      if (rx !== undefined && ry !== undefined && rz !== undefined) {
        mergeBone(p, name, slimevrEulerDegYxzToQuat(rx, ry, rz), undefined);
      }
    }
    return true;
  }

  const seenAddr = new Map<string, number>();
  let lastAddrLog = 0;
  udp.on('message', (msg: any) => {
    try {
      const address = String(msg?.address ?? '');
      const args: unknown[] = Array.isArray(msg?.args) ? msg.args : [];
      if (address.startsWith('/tracking/trackers/')) {
        seenAddr.set(address, (seenAddr.get(address) ?? 0) + 1);
        if (Date.now() - lastAddrLog > 3000) {
          console.log('[bridge] osc trackers:', [...seenAddr.entries()].map(([a, c]) => `${a}x${c}`).join(' '));
          seenAddr.clear();
          lastAddrLog = Date.now();
        }
      }
      // osc.js emits each packet inside a bundle as a normal "message" event.
      if (profile !== 'slimevr' && handleVmc(address, args)) maybeFlush('vmc');
      if (profile !== 'vmc' && handleSlimeVr(address, args)) maybeFlush('slimevr');
    } catch (err) {
      onError?.(err);
    }
  });
  udp.on('error', (err: unknown) => onError?.(err));
  udp.on('ready', () => console.log(`[bridge] OSC listening on udp://${host}:${port} (${profile})`));
  udp.open();

  return {
    close: () => {
      try {
        flush('vmc');
        flush('slimevr');
        udp.close();
      } catch (err) {
        onError?.(err);
      }
    },
  };
}
