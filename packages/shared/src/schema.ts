import { z } from 'zod';
import { TRACKING_RELAY_TYPE, TRACKING_SCHEMA_VERSION, type TrackingFrame, type TrackingRelay } from './tracking';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const quat = z.tuple([z.number(), z.number(), z.number(), z.number()]);

export const trackingBoneSchema = z.object({
  name: z.string().min(1),
  rot: quat.optional(),
  pos: vec3.optional(),
});

export const trackingBlendshapeSchema = z.object({
  name: z.string().min(1),
  value: z.number().min(0).max(1),
});

export const trackingFrameSchema = z.object({
  v: z.literal(TRACKING_SCHEMA_VERSION),
  type: z.literal('tracking.frame'),
  source: z.enum(['camera', 'slimevr', 'vmc', 'arkit', 'custom']),
  ts: z.number().int().nonnegative(),
  bones: z.array(trackingBoneSchema).optional(),
  blendshapes: z.array(trackingBlendshapeSchema).optional(),
  meta: z.object({
    calibrated: z.boolean().optional(),
    space: z.enum(['vrm', 'world']).optional(),
    confidence: z.number().min(0).max(1).optional(),
  }).optional(),
});

export function parseTrackingFrame(input: unknown): TrackingFrame {
  return trackingFrameSchema.parse(input) as TrackingFrame;
}

export function safeParseTrackingFrame(input: unknown) {
  return trackingFrameSchema.safeParse(input);
}

export const trackingRelaySchema = z.object({
  v: z.literal(TRACKING_SCHEMA_VERSION),
  type: z.literal(TRACKING_RELAY_TYPE),
  ts: z.number().int().nonnegative(),
  frame: trackingFrameSchema,
});

export function safeParseTrackingRelay(input: unknown) {
  return trackingRelaySchema.safeParse(input);
}

export function toTrackingRelay(frame: TrackingFrame): TrackingRelay {
  return { v: TRACKING_SCHEMA_VERSION, type: TRACKING_RELAY_TYPE, ts: Date.now(), frame };
}
