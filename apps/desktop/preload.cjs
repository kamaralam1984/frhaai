// Narrow, validated bridge between the Frha AI web app and the OS. No Node APIs are exposed.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("frhaDesktop", {
  version: "0.2.0",
  platform: process.platform,
  screen: () => ipcRenderer.invoke("frha:screen"),
  accessibility: (prompt) => ipcRenderer.invoke("frha:accessibility", !!prompt),
  moveCursor: (x, y) => ipcRenderer.send("frha:move", Number(x), Number(y)),
  click: () => ipcRenderer.invoke("frha:click"),
  scroll: (steps) => ipcRenderer.invoke("frha:scroll", Number(steps)),
  keepAwake: (on) => ipcRenderer.invoke("frha:awake", !!on),
  fullscreen: (on) => ipcRenderer.invoke("frha:fullscreen", !!on),
  /** Named, allow-listed shortcuts only (e.g. "zoom:mic-toggle"). */
  shortcut: (name) => ipcRenderer.invoke("frha:shortcut", String(name)),
  onStop: (cb) => {
    const h = () => cb();
    ipcRenderer.on("frha:stop", h);
    return () => ipcRenderer.removeListener("frha:stop", h);
  },
  dryLog: () => ipcRenderer.invoke("frha:dry-log"),
});
