import { FACE_OVAL, LEFT_EYE, LIPS_OUTER, RIGHT_EYE, type FaceFrame } from "@frha/engines/face";

/** Draws real landmarks from the latest frame onto a canvas sized to the video. */
export function drawFaceOverlay(canvas: HTMLCanvasElement, frame: FaceFrame | null, colors: { line: string; point: string }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!frame?.faceDetected) return;

  // Map normalised video coords to the canvas, honouring object-cover cropping.
  const vw = frame.videoWidth || 16;
  const vh = frame.videoHeight || 9;
  const scale = Math.max(w / vw, h / vh);
  const ox = (w - vw * scale) / 2;
  const oy = (h - vh * scale) / 2;
  const P = (i: number) => {
    const p = frame.landmarks[i]!;
    return [ox + p.x * vw * scale, oy + p.y * vh * scale] as const;
  };
  const path = (idx: readonly number[], close = true) => {
    ctx.beginPath();
    idx.forEach((i, n) => {
      const [x, y] = P(i);
      if (n === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    if (close) ctx.closePath();
    ctx.stroke();
  };

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = colors.line;
  ctx.globalAlpha = 0.55;
  path(FACE_OVAL);
  path(LIPS_OUTER);
  ctx.globalAlpha = 0.95;
  path(LEFT_EYE.ring);
  path(RIGHT_EYE.ring);

  // Iris centres + radius
  ctx.fillStyle = colors.point;
  for (const eye of [LEFT_EYE, RIGHT_EYE]) {
    if (frame.landmarks.length <= eye.iris[0]) continue;
    const [cx, cy] = P(eye.iris[0]);
    const [ex, ey] = P(eye.iris[1]);
    const r = Math.hypot(ex - cx, ey - cy);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(r, 2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
