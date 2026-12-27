export const publicRoutes = ["/", "/features", "/how-it-works", "/accessibility", "/pricing", "/about", "/contact", "/privacy", "/terms"];
export const appRoutes = [
  "/dashboard",
  "/control-studio",
  "/camera-test",
  "/calibrate",
  "/blink-test",
  "/face-test",
  "/hand-test",
  "/voice",
  "/eye-keyboard",
  "/communicate",
  "/smart-browser",
  "/settings/gestures",
  "/settings/accessibility",
  "/setup",
];
export const authRoutes = ["/login", "/register", "/forgot-password", "/reset-password"];
export const allRoutes = [...publicRoutes, ...appRoutes, ...authRoutes];
