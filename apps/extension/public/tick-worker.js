// Steady ~30 Hz ticks for the offscreen document. Timers in dedicated workers are not
// throttled the way timers in hidden documents are.
let id = null;
self.onmessage = (e) => {
  if (e.data === "start" && id === null) id = setInterval(() => self.postMessage(0), 33);
  if (e.data === "stop" && id !== null) {
    clearInterval(id);
    id = null;
  }
};
