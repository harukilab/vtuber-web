import {
  BODY_PARTS,
  TRACKING_FRESHNESS_MS,
  type BodyPart,
  type BodyPartOverrides,
  type TrackingBone,
  type TrackingFrame,
} from '@vtuber-web/shared';

export type SourceMode = 'camera' | 'remote' | 'hybrid';

const HEAD = new Set(['Head', 'Neck']);
const SPINE = new Set(['Hips', 'Spine', 'Chest', 'UpperChest']);
const ARMS = new Set(['LeftShoulder', 'LeftUpperArm', 'LeftLowerArm', 'LeftHand', 'RightShoulder', 'RightUpperArm', 'RightLowerArm', 'RightHand']);
const LEGS = new Set(['LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot', 'LeftToes', 'RightUpperLeg', 'RightLowerLeg', 'RightFoot', 'RightToes']);

export function bonePart(name: string): BodyPart {
  if (HEAD.has(name)) return 'head';
  if (SPINE.has(name)) return 'spine';
  if (ARMS.has(name)) return 'arms';
  if (LEGS.has(name)) return 'legs';
  return 'spine'; // unknown/vendor bones default to spine group
}

/** Priority per part. First available frame wins; later frames only fill gaps. */
export function partPriority(mode: SourceMode, part: BodyPart, overrides: BodyPartOverrides = {}): ReadonlyArray<'camera' | 'remote'> {
  const pref = overrides[part] ?? 'auto';
  if (pref === 'camera') return ['camera', 'remote'];
  if (pref === 'remote') return ['remote', 'camera'];
  if (mode === 'camera') return ['camera'];
  if (mode === 'remote') return ['remote'];
  if (part === 'face' || part === 'head') return ['camera', 'remote'];
  if (part === 'legs') return ['remote'];
  return ['remote', 'camera']; // spine, arms
}

export function mergeFrames(
  frames: Partial<Record<'camera' | 'remote', TrackingFrame>>,
  mode: SourceMode,
  overrides: BodyPartOverrides = {},
): TrackingFrame {
  const now = Date.now();
  const fresh = (f?: TrackingFrame) => f && now - f.ts < TRACKING_FRESHNESS_MS ? f : undefined;
  const available: Partial<Record<'camera' | 'remote', TrackingFrame>> = {
    camera: fresh(frames.camera),
    remote: fresh(frames.remote),
  };
  const ranked = (part: BodyPart) => partPriority(mode, part, overrides)
    .map((key) => available[key])
    .filter((f): f is TrackingFrame => !!f);

  const bones = new Map<string, TrackingBone>();
  for (const part of BODY_PARTS) {
    if (part === 'face') continue;
    for (const frame of ranked(part)) {
      for (const b of frame.bones ?? []) {
        if (bonePart(b.name) === part && !bones.has(b.name)) bones.set(b.name, b);
      }
    }
  }

  const blendshapes = new Map<string, number>();
  for (const frame of ranked('face')) {
    for (const bs of frame.blendshapes ?? []) {
      if (!blendshapes.has(bs.name)) blendshapes.set(bs.name, bs.value);
    }
  }

  const source = ranked('spine')[0]?.source ?? ranked('head')[0]?.source
    ?? available.camera?.source ?? available.remote?.source ?? 'custom';
  return {
    v: 1,
    type: 'tracking.frame',
    source,
    ts: now,
    bones: [...bones.values()],
    blendshapes: [...blendshapes.entries()].map(([name, value]) => ({ name, value })),
    meta: {
      calibrated: !!(available.camera?.meta?.calibrated || available.remote?.meta?.calibrated),
      space: available.remote?.meta?.space ?? available.camera?.meta?.space,
    },
  };
}
