// Canonical tracking contract. Update docs/RULES.md only by reference; do not duplicate schema elsewhere.

export const TRACKING_SCHEMA_VERSION = 1 as const;
export const TRACKING_FRESHNESS_MS = 1500 as const;

export const BODY_PARTS = ['face', 'head', 'spine', 'arms', 'legs'] as const;
export type BodyPart = typeof BODY_PARTS[number];
export type SourcePreference = 'auto' | 'camera' | 'remote';
export type BodyPartOverrides = Partial<Record<BodyPart, SourcePreference>>;

export type TrackingSource = 'camera' | 'slimevr' | 'vmc' | 'arkit' | 'custom';

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // [x, y, z, w]

export type BoneName =
  | 'Hips' | 'Spine' | 'Chest' | 'UpperChest' | 'Neck' | 'Head'
  | 'LeftShoulder' | 'LeftUpperArm' | 'LeftLowerArm' | 'LeftHand'
  | 'RightShoulder' | 'RightUpperArm' | 'RightLowerArm' | 'RightHand'
  | 'LeftUpperLeg' | 'LeftLowerLeg' | 'LeftFoot' | 'LeftToes'
  | 'RightUpperLeg' | 'RightLowerLeg' | 'RightFoot' | 'RightToes';

export interface TrackingBone {
  name: BoneName | string; // string allows vendor-specific bones before mapping
  rot?: Quat;
  pos?: Vec3;
}

export interface TrackingBlendshape {
  name: string;
  value: number; // clamp 0..1 at boundary
}

export interface TrackingFrame {
  v: typeof TRACKING_SCHEMA_VERSION;
  type: 'tracking.frame';
  source: TrackingSource;
  ts: number; // epoch ms
  bones?: TrackingBone[];
  blendshapes?: TrackingBlendshape[];
  meta?: {
    calibrated?: boolean;
    space?: 'vrm' | 'world';
    confidence?: number; // 0..1
  };
}

/** Envelope untuk meneruskan frame hasil blending controller ke halaman output (OBS). */
export const TRACKING_RELAY_TYPE = 'tracking.relay' as const;

export interface TrackingRelay {
  v: typeof TRACKING_SCHEMA_VERSION;
  type: typeof TRACKING_RELAY_TYPE;
  ts: number;
  frame: TrackingFrame;
}

export const BODY_PART_PRIORITY_DEFAULT = {
  face: ['arkit', 'camera'],
  head: ['arkit', 'camera', 'vmc', 'slimevr', 'custom'],
  spine: ['slimevr', 'vmc', 'custom', 'camera'],
  arms: ['slimevr', 'vmc', 'custom', 'camera'],
  legs: ['slimevr', 'vmc', 'custom'],
} as const;
