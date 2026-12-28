// Steady ~60 Hz ticks for the offscreen document, so no 30 fps camera frame is missed (the face
// engine ignores ticks without a new frame). Timers in dedicated workers are not
// throttled the way timers in hidden documents are.
let id = null;
self.onmessage = (e) => {
  if (e.data === "start" && id === null) id = setInterval(() => self.postMessage(0), 16);
  if (e.data === "stop" && id !== null) {
    clearInterval(id);
    id = null;
  }
};
