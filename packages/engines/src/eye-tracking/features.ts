import type { FaceFrame, Point3 } from "../face/face-engine";
import { LEFT_EYE, NOSE_TIP, RIGHT_EYE } from "../face/landmarks";

/**
 * Gaze features from one face frame. Measured in video pixel space so the
 * camera's aspect ratio doesn't distort ratios.
 */
export interface GazeFeatures {
  /** Iris position along each eye's corner-to-corner axis (0 = image-left corner, 1 = image-right corner) */
  hL: number;
  hR: number;
  /** Iris offset perpendicular to the eye axis, relative to eye width (negative = up in image) */
  vL: number;
  vR: number;
  /** Head rotation in radians (from MediaPipe's facial transformation matrix) */
  yaw: number;
  pitch: number;
  roll: number;
  /** Nose position, normalised 0..1 in the video frame */
  noseX: number;
  noseY: number;
  /** Inter-ocular distance relative to frame width (proxy for distance to camera) */
  scale: number;
  /** Eye closure 0..1 (max of both eyes, from blendshapes) */
  blink: number;
}

type V2 = { x: number; y: number };

function px(p: Point3, w: number, h: number): V2 {
  return { x: p.x * w, y: p.y * h };
}

function eyeRatios(lm: Point3[], eye: typeof LEFT_EYE | typeof RIGHT_EYE, w: number, h: number) {
  const c1 = px(lm[eye.inner]!, w, h);
  const c2 = px(lm[eye.outer]!, w, h);
  const [A, B] = c1.x <= c2.x ? [c1, c2] : [c2, c1];
  const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
  const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
  const n = { x: -u.y, y: u.x };
  const iris = px(lm[eye.iris[0]]!, w, h);
  const avg = (idx: readonly number[]) => {
    const pts = idx.map((i) => px(lm[i]!, w, h));
    return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
  };
  const top = avg(eye.top);
  const bot = avg(eye.bottom);
  const mid = { x: (top.x + bot.x) / 2, y: (top.y + bot.y) / 2 };
  const hRatio = ((iris.x - A.x) * u.x + (iris.y - A.y) * u.y) / len;
  const vRatio = ((iris.x - mid.x) * n.x + (iris.y - mid.y) * n.y) / len;
  return { h: hRatio, v: vRatio, width: len };
}

/** Euler angles from a 4x4 column-major matrix. */
export function headPose(m?: number[]) {
  if (!m || m.length < 16) return { yaw: 0, pitch: 0, roll: 0 };
  const R = (r: number, c: number) => m[c * 4 + r]!;
  const pitch = Math.atan2(R(2, 1), R(2, 2));
  const yaw = Math.atan2(-R(2, 0), Math.hypot(R(2, 1), R(2, 2)));
  const roll = Math.atan2(R(1, 0), R(0, 0));
  return { yaw, pitch, roll };
}

export function extractGazeFeatures(frame: FaceFrame): GazeFeatures | null {
  const lm = frame.landmarks;
  if (!frame.faceDetected || lm.length < 478) return null; // need iris points
  const w = frame.videoWidth || 640;
  const h = frame.videoHeight || 480;
  const L = eyeRatios(lm, LEFT_EYE, w, h);
  const Rr = eyeRatios(lm, RIGHT_EYE, w, h);
  const pose = headPose(frame.matrix);
  const nose = lm[NOSE_TIP]!;
  const lc = px(lm[LEFT_EYE.iris[0]]!, w, h);
  const rc = px(lm[RIGHT_EYE.iris[0]]!, w, h);
  const blink = Math.max(frame.blendshapes.eyeBlinkLeft ?? 0, frame.blendshapes.eyeBlinkRight ?? 0);
  return {
    hL: L.h,
    hR: Rr.h,
    vL: L.v,
    vR: Rr.v,
    ...pose,
    noseX: nose.x,
    noseY: nose.y,
    scale: Math.hypot(lc.x - rc.x, lc.y - rc.y) / w,
    blink,
  };
}

/**
 * Model input vector. Quadratic terms on the eye signals capture the non-linear
 * eye-to-screen mapping; head pose and position terms compensate for small head movement.
 */
export function featureVector(f: GazeFeatures): number[] {
  const h = (f.hL + f.hR) / 2;
  const v = (f.vL + f.vR) / 2;
  return [h, v, h * h, v * v, h * v, f.hL - f.hR, f.yaw, f.pitch, f.noseX, f.noseY, f.scale];
}
