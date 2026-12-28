// Frha AI desktop (Electron): runs the Frha AI app in a window and, in system-wide mode,
// moves the real OS cursor and clicks using gaze — so any app (Word, the desktop, …) can be used.
const { app, BrowserWindow, ipcMain, screen, session, systemPreferences, globalShortcut, powerSaveBlocker, shell } = require("electron");
const path = require("node:path");

const APP_URL = process.env.FRHA_URL || "http://127.0.0.1:4317/control-studio";
const DRY_RUN = process.env.FRHA_DRY_RUN === "1"; // tests: log instead of moving the real cursor
let win = null;
let nut = null;
const dryLog = [];

async function input() {
  if (DRY_RUN) return null;
  if (!nut) nut = require("@nut-tree-fork/nut-js");
  nut.mouse.config.autoDelayMs = 0;
  nut.mouse.config.mouseSpeed = 100000;
  return nut;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    title: "Frha AI",
    backgroundColor: "#f7f8fa",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // keep tracking at full speed when the window is in the background
      backgroundThrottling: false,
    },
  });
  const allowed = new URL(APP_URL).origin;
  // Camera/microphone only for the Frha AI origin.
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    try {
      cb(["media", "notifications", "clipboard-sanitized-write"].includes(permission) && new URL(wc.getURL()).origin === allowed);
    } catch {
      cb(false);
    }
  });
  // Open external links in the default browser, never inside the app window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(allowed)) void shell.openExternal(url);
    return { action: url.startsWith(allowed) ? "allow" : "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(allowed)) {
      e.preventDefault();
      void shell.openExternal(url);
    }
  });
  // A reload, crash or closed window ends tracking; let the display sleep again.
  win.webContents.on("did-start-navigation", (d) => d.isMainFrame && !d.isSameDocument && keepAwake(false));
  win.webContents.on("render-process-gone", () => keepAwake(false));
  win.on("closed", () => {
    keepAwake(false);
    win = null;
  });
  void win.loadURL(APP_URL);
}

ipcMain.handle("frha:screen", () => {
  const d = screen.getPrimaryDisplay();
  return { width: d.size.width, height: d.size.height, scaleFactor: d.scaleFactor, workArea: d.workArea };
});

ipcMain.handle("frha:accessibility", (_e, prompt) => {
  if (process.platform !== "darwin" || DRY_RUN) return true; // a dry run never touches the real cursor
  return systemPreferences.isTrustedAccessibilityClient(!!prompt);
});

ipcMain.on("frha:move", async (_e, x, y) => {
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const d = screen.getPrimaryDisplay().size;
  const px = Math.max(0, Math.min(d.width - 1, Math.round(x)));
  const py = Math.max(0, Math.min(d.height - 1, Math.round(y)));
  if (DRY_RUN) return void dryLog.push(["move", px, py]);
  const n = await input();
  await n.mouse.setPosition(new n.Point(px, py)).catch(() => {});
});

ipcMain.handle("frha:click", async () => {
  if (DRY_RUN) {
    dryLog.push(["click"]);
    return true;
  }
  const n = await input();
  await n.mouse.leftClick();
  return true;
});

// Positive = up, negative = down. Clamped so a bad value can't fling the page.
ipcMain.handle("frha:scroll", async (_e, steps) => {
  if (typeof steps !== "number" || !Number.isFinite(steps) || steps === 0) return false;
  const n = Math.max(-20, Math.min(20, Math.round(steps)));
  if (DRY_RUN) {
    dryLog.push(["scroll", n]);
    return true;
  }
  const { mouse } = await input();
  // One step in native units: Windows wheel notch, macOS pixels, X11 wheel click.
  const amount = Math.abs(n) * ({ win32: 120, darwin: 80 }[process.platform] ?? 1);
  await (n > 0 ? mouse.scrollUp(amount) : mouse.scrollDown(amount));
  return true;
});

// Someone using only their eyes never touches the keyboard, so the display would go to sleep.
let blocker = null;
const keepAwake = (on) => {
  if (on && blocker === null) blocker = powerSaveBlocker.start("prevent-display-sleep");
  if (!on && blocker !== null) {
    powerSaveBlocker.stop(blocker);
    blocker = null;
  }
  return blocker !== null;
};
ipcMain.handle("frha:awake", (_e, on) => keepAwake(!!on));

// Resolves once the (animated) change is finished, so window coordinates are right afterwards.
ipcMain.handle("frha:fullscreen", async (_e, on) => {
  if (!win) return false;
  if (win.isFullScreen() !== !!on) {
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 2500);
      win.once(on ? "enter-full-screen" : "leave-full-screen", () => {
        clearTimeout(t);
        resolve();
      });
      win.setFullScreen(!!on);
    });
  }
  return win.isFullScreen();
});

// Zoom desktop app shortcuts (Zoom's own defaults). Only these names are accepted — no arbitrary keys.
const SHORTCUTS = {
  darwin: {
    "zoom:mic-toggle": ["LeftSuper", "LeftShift", "A"],
    "zoom:camera-toggle": ["LeftSuper", "LeftShift", "V"],
    "zoom:raise-hand": ["LeftAlt", "Y"],
    "zoom:open-chat": ["LeftSuper", "LeftShift", "H"],
    "zoom:leave-call": ["LeftSuper", "W"],
    "nav:back": ["LeftSuper", "LeftBracket"],
    "nav:forward": ["LeftSuper", "RightBracket"],
  },
  other: {
    "zoom:mic-toggle": ["LeftAlt", "A"],
    "zoom:camera-toggle": ["LeftAlt", "V"],
    "zoom:raise-hand": ["LeftAlt", "Y"],
    "zoom:open-chat": ["LeftAlt", "H"],
    "zoom:leave-call": ["LeftAlt", "Q"],
    "nav:back": ["LeftAlt", "Left"],
    "nav:forward": ["LeftAlt", "Right"],
  },
};

ipcMain.handle("frha:shortcut", async (_e, name) => {
  const table = SHORTCUTS[process.platform === "darwin" ? "darwin" : "other"];
  const keys = typeof name === "string" ? table[name] : undefined;
  if (!keys) return false;
  if (DRY_RUN) {
    dryLog.push(["shortcut", name]);
    return true;
  }
  const n = await input();
  n.keyboard.config.autoDelayMs = 0;
  const k = keys.map((x) => n.Key[x]);
  await n.keyboard.pressKey(...k);
  await n.keyboard.releaseKey(...k);
  return true;
});

ipcMain.handle("frha:dry-log", () => (DRY_RUN ? dryLog.slice(-2000) : null));

app.whenReady().then(() => {
  createWindow();
  // System-wide emergency stop works even when another app is focused.
  globalShortcut.register("Alt+Shift+S", () => win?.webContents.send("frha:stop"));
  app.on("activate", () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});

app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => process.platform !== "darwin" && app.quit());
