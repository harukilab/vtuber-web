import { FaceLandmarker, FilesetResolver, PoseLandmarker, HandLandmarker, type FaceLandmarkerResult, type PoseLandmarkerResult, type HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { Face, Pose, Hand, type TFace, type TPose } from 'kalidokit';
import type { TrackingFrame, TrackingBlendshape } from '@vtuber-web/shared';

export type CameraStatus = 'idle' | 'loading' | 'running' | 'error' | 'stopped';

export interface CameraTracker {
  start(): Promise<void>;
  stop(): void;
  getStatus(): CameraStatus;
}

type Opts = {
  video: HTMLVideoElement;
  onFrame: (frame: TrackingFrame) => void;
  onStatus: (status: CameraStatus, detail?: string) => void;
};

// Match installed @mediapipe/tasks-vision version to avoid wasm/JS mismatch.
const VISION_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function eulerToQuat(x: number, y: number, z: number, order: 'XYZ' | 'ZXY' = 'XYZ'): [number, number, number, number] {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  let qx = 0, qy = 0, qz = 0, qw = 1;
  if (order === 'XYZ') {
    qx = s1 * c2 * c3 + c1 * s2 * s3; qy = c1 * s2 * c3 - s1 * c2 * s3; qz = c1 * c2 * s3 + s1 * s2 * c3; qw = c1 * c2 * c3 - s1 * s2 * s3;
  } else { // ZXY
    qx = s1 * c2 * c3 - c1 * s2 * s3; qy = c1 * s2 * c3 + s1 * c2 * s3; qz = c1 * c2 * s3 + s1 * s2 * c3; qw = c1 * c2 * c3 - s1 * s2 * s3;
  }
  return [qx, qy, qz, qw];
}

function faceToBlendshapes(face: TFace): TrackingBlendshape[] {
  const e = face.eye;
  const m = face.mouth;
  return [
    { name: 'BlinkLeft', value: clamp01(1 - e.l) },
    { name: 'BlinkRight', value: clamp01(1 - e.r) },
    { name: 'MouthOpen', value: clamp01(m.shape.A ?? 0) },
    { name: 'MouthSmileLeft', value: clamp01((m.shape.E ?? 0) * 0.6) },
    { name: 'MouthSmileRight', value: clamp01((m.shape.E ?? 0) * 0.6) },
  ];
}

export function createCameraTracker({ video, onFrame, onStatus }: Opts): CameraTracker {
  let status: CameraStatus = 'idle';
  let stream: MediaStream | undefined;
  let face: FaceLandmarker | undefined;
  let pose: PoseLandmarker | undefined;
  let hand: HandLandmarker | undefined;
  let raf = 0;
  let lastVideoTime = -1;

  const setStatus = (s: CameraStatus, detail?: string) => { status = s; onStatus(s, detail); };

  async function initModels() {
    setStatus('loading', 'loading MediaPipe models');
    const vision = await FilesetResolver.forVisionTasks(VISION_WASM);
    [face, pose, hand] = await Promise.all([
      FaceLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: FACE_MODEL }, runningMode: 'VIDEO', outputFaceBlendshapes: true, numFaces: 1 }),
      PoseLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: POSE_MODEL }, runningMode: 'VIDEO', numPoses: 1 }),
      HandLandmarker.createFromOptions(vision, { baseOptions: { modelAssetPath: HAND_MODEL }, runningMode: 'VIDEO', numHands: 2 }),
    ]);
  }

  function buildFrame(faceRes: FaceLandmarkerResult, poseRes: PoseLandmarkerResult, handRes: HandLandmarkerResult): TrackingFrame | null {
    const faceLm = faceRes.faceLandmarks?.[0];
    const solvedFace = faceLm ? (Face.solve(faceLm as any, { runtime: 'mediapipe', video }) as TFace | undefined) : undefined;
    const poseLm = poseRes.worldLandmarks?.[0];
    const poseLm2d = poseRes.landmarks?.[0];
    const solvedPose = poseLm && poseLm2d ? (Pose.solve(poseLm as any, poseLm2d as any, { runtime: 'mediapipe', video }) as TPose | undefined) : undefined;

    const bones: NonNullable<TrackingFrame['bones']> = [];
    if (solvedFace?.head) {
      const r = solvedFace.head;
      bones.push({ name: 'Head', rot: eulerToQuat(-r.x, r.y, r.z, 'XYZ') });
    }
    if (solvedPose) {
      const push = (name: string, r: any, order: 'XYZ' | 'ZXY' = 'XYZ') => { if (r && typeof r.x === 'number') bones.push({ name, rot: eulerToQuat(r.x, r.y, r.z, order) }); };
      push('Spine', solvedPose.Spine);
      push('Hips', solvedPose.Hips?.rotation);
      push('RightUpperArm', solvedPose.RightUpperArm); push('RightLowerArm', solvedPose.RightLowerArm);
      push('LeftUpperArm', solvedPose.LeftUpperArm); push('LeftLowerArm', solvedPose.LeftLowerArm);
      push('RightUpperLeg', solvedPose.RightUpperLeg); push('RightLowerLeg', solvedPose.RightLowerLeg);
      push('LeftUpperLeg', solvedPose.LeftUpperLeg); push('LeftLowerLeg', solvedPose.LeftLowerLeg);
    }
    if (handRes.worldLandmarks?.length && handRes.handedness?.length) {
      handRes.handedness.forEach((h, i) => {
        const label = h?.[0]?.categoryName;
        const lms = handRes.landmarks?.[i];
        if (!lms) return;
        const solved = Hand.solve(lms as any, label === 'Left' ? 'Left' : 'Right') as any;
        if (!solved) return;
        const side = label === 'Left' ? 'Left' : 'Right';
        const wrist = solved[side + 'Wrist'];
        if (wrist) bones.push({ name: `${side}Hand`, rot: eulerToQuat(wrist.x, wrist.y, wrist.z, 'XYZ') });
      });
    }

    const blendshapes = solvedFace ? faceToBlendshapes(solvedFace) : [];
    if (!bones.length && !blendshapes.length) return null;
    return {
      v: 1, type: 'tracking.frame', source: 'camera', ts: Date.now(),
      bones, blendshapes,
      meta: { calibrated: true, space: 'vrm', confidence: 0.75 },
    };
  }

  let lastFrameAt = 0;
  let lastDetectAt = 0;
  let detectCount = 0;
  let lastHandRes: HandLandmarkerResult | undefined;
  const DETECT_INTERVAL_MS = 100; // ~10fps detection cap to reduce mobile CPU load
  function loop() {
    if (status !== 'running') return;
    const now = performance.now();
    if (video.readyState >= 2 && video.currentTime !== lastVideoTime && now - lastDetectAt >= DETECT_INTERVAL_MS) {
      lastVideoTime = video.currentTime;
      lastDetectAt = now;
      detectCount++;
      try {
        const faceRes = face!.detectForVideo(video, now);
        const poseRes = pose!.detectForVideo(video, now);
        // Hand detection is expensive; run every 3rd detection and reuse last result.
        if (detectCount % 3 === 1 || !lastHandRes) lastHandRes = hand!.detectForVideo(video, now);
        const frame = buildFrame(faceRes, poseRes, lastHandRes);
        if (frame) {
          onFrame(frame);
          lastFrameAt = now;
          if (status === 'running') setStatus('running', 'tracking active');
        } else if (now - lastFrameAt > 2000) {
          setStatus('running', 'no face/body detected - cek cahaya/posisi kamera');
        }
      } catch (e) {
        console.error('camera tracking error', e);
        setStatus('error', e instanceof Error ? e.message : String(e));
      }
    }
    raf = requestAnimationFrame(loop);
  }

  return {
    getStatus: () => status,
    async start() {
      if (status === 'running' || status === 'loading') return;
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          const secure = typeof window !== 'undefined' ? window.isSecureContext : false;
          throw new Error(`Camera API unavailable (isSecureContext=${secure}). Gunakan http://localhost via SSH tunnel atau HTTPS.`);
        }
        setStatus('loading', 'requesting camera permission');
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 30 } }, audio: false });
        video.srcObject = stream;
        await video.play();
        await initModels();
        setStatus('running', 'camera tracking active');
        raf = requestAnimationFrame(loop);
      } catch (err) {
        console.error(err);
        setStatus('error', err instanceof Error ? err.message : String(err));
        this.stop();
      }
    },
    stop() {
      cancelAnimationFrame(raf);
      if (stream) { stream.getTracks().forEach(t => t.stop()); stream = undefined; }
      video.srcObject = null;
      face?.close(); pose?.close(); hand?.close();
      face = pose = hand = undefined;
      lastVideoTime = -1;
      if (status !== 'error') setStatus('stopped');
    },
  };
}
