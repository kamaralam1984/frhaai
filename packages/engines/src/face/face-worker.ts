import * as ort from "onnxruntime-web/wasm";

/** Runs the face recogniser away from the page, so a comparison never makes the pointer stutter. */
type In = { id: number; load: { model: string } } | { id: number; input: Float32Array };
const scope = self as unknown as { onmessage: (e: { data: In }) => void; postMessage(m: unknown): void };
let session: Promise<ort.InferenceSession> | null = null;

async function handle(m: In) {
  if ("load" in m) {
    ort.env.wasm.numThreads = 1; // more would need cross-origin isolation
    session = ort.InferenceSession.create(m.load.model, { executionProviders: ["wasm"], logSeverityLevel: 3 });
    await session;
    return true;
  }
  const s = await session;
  if (!s) throw new Error("not loaded");
  const out = await s.run({ [s.inputNames[0]!]: new ort.Tensor("float32", m.input, [1, 3, 112, 112]) });
  return Float32Array.from(out[s.outputNames[0]!]!.data as Float32Array);
}

scope.onmessage = ({ data }) =>
  void handle(data).then(
    (value) => scope.postMessage({ id: data.id, value }),
    (err: unknown) => scope.postMessage({ id: data.id, error: String((err as Error)?.message ?? err) }),
  );
