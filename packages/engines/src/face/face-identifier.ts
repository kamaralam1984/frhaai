import type { Point3 } from "./face-engine";

/** Where the recogniser expects eyes, nose and mouth corners in its 112 x 112 picture. */
const TEMPLATE = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
] as const;
/** The same points in the face mesh: iris centres, nose tip, mouth corners (left to right in the picture). */
const POINTS = [468, 473, 1, 61, 291] as const;
const SIZE = 112;

/** Rotation, scale and shift (least squares) that lay the face on the template: x' = a·x - b·y + tx, y' = b·x + a·y + ty. */
export function alignment(face: Point3[], w: number, h: number) {
  const src = POINTS.map((i) => ({ x: face[i]!.x * w, y: face[i]!.y * h }));
  const n = src.length;
  const mx = src.reduce((s, p) => s + p.x, 0) / n, my = src.reduce((s, p) => s + p.y, 0) / n;
  const ux = TEMPLATE.reduce((s, p) => s + p[0], 0) / n, uy = TEMPLATE.reduce((s, p) => s + p[1], 0) / n;
  let re = 0, im = 0, len = 0;
  src.forEach((p, i) => {
    const x = p.x - mx, y = p.y - my, u = TEMPLATE[i]![0] - ux, v = TEMPLATE[i]![1] - uy;
    re += x * u + y * v;
    im += x * v - y * u;
    len += x * x + y * y;
  });
  const a = re / (len || 1), b = im / (len || 1);
  return { a, b, tx: ux - a * mx + b * my, ty: uy - b * mx - a * my };
}

/**
 * Turns a face into 128 numbers that are alike for the same person (SFace, Apache 2.0). Runs on the device;
 * the cut-out picture exists only in memory while it is being read.
 */
export class FaceIdentifier {
  private worker: Worker | null = null;
  private loading: Promise<unknown> | null = null;
  private canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
  private waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private next = 0;

  constructor(private urls: { model: string }) {}

  load() {
    this.loading ??= this.open().catch((err: unknown) => {
      this.dispose(); // so that trying again starts afresh
      throw err;
    });
    return this.loading;
  }

  private open() {
    const w = new Worker(new URL("./face-worker.ts", import.meta.url), { type: "module" });
    this.worker = w;
    w.onmessage = ({ data }: MessageEvent<{ id: number; value?: unknown; error?: string }>) => {
      const q = this.waiting.get(data.id);
      this.waiting.delete(data.id);
      if (data.error) q?.reject(new Error(data.error));
      else q?.resolve(data.value);
    };
    w.onerror = (e) => this.fail(e.message || "the worker could not start");
    return this.ask({ load: { model: new URL(this.urls.model, location.href).href } });
  }

  private ask(m: object, transfer: Transferable[] = []) {
    const id = this.next++;
    return new Promise<unknown>((resolve, reject) => {
      if (!this.worker) return reject(new Error("not loaded"));
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ id, ...m }, transfer);
    });
  }

  private fail(message: string) {
    this.waiting.forEach((q) => q.reject(new Error(message)));
    this.waiting.clear();
  }

  async read(source: CanvasImageSource, w: number, h: number, face: Point3[]): Promise<Float32Array | null> {
    if (!this.worker) return null;
    this.canvas ??= typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }) : new OffscreenCanvas(SIZE, SIZE);
    const ctx = this.canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | null;
    if (!ctx) return null;
    const m = alignment(face, w, h);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.setTransform(m.a, m.b, -m.b, m.a, m.tx, m.ty);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
    const input = new Float32Array(3 * SIZE * SIZE);
    for (let i = 0; i < SIZE * SIZE; i++) for (let c = 0; c < 3; c++) input[c * SIZE * SIZE + i] = data[i * 4 + c]!;
    return (await this.ask({ input }, [input.buffer])) as Float32Array;
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.loading = null;
    this.fail("stopped");
  }
}
