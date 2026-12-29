/**
 * MediaPipe prints routine start-up notes ("INFO: Created TensorFlow Lite XNNPACK delegate…") through
 * console.error, so Chrome shows a red "Errors" button for a healthy extension. Send only those notes
 * to console.info; real errors are untouched. Import this before anything that loads MediaPipe.
 */
const NOTE = /^(INFO:|[IW]\d{4} )/;

for (const level of ["error", "warn"] as const) {
  const original = console[level].bind(console);
  console[level] = (...args: unknown[]) => {
    if (typeof args[0] === "string" && NOTE.test(args[0])) console.info(...args);
    else original(...args);
  };
}

/**
 * MediaPipe also posts usage statistics to Google once a minute. The extension's security policy blocks
 * that, but Chrome lists every blocked request under "Errors". Drop them here so nothing is even tried;
 * the policy stays as the safety net. An OK answer keeps the library from reporting a failure.
 */
const STATISTICS = "https://odml.pa.googleapis.com/";
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  return url.startsWith(STATISTICS) ? Promise.resolve(new Response(null, { status: 204 })) : realFetch(input, init);
};
