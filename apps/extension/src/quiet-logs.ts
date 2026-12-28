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
