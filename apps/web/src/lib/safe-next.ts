/** Where to go after signing in. Only pages of this site, so a crafted link can't send people elsewhere. */
export function safeNext(next: string | null, origin: string, fallback = "/account"): string {
  if (!next?.startsWith("/")) return fallback;
  try {
    const u = new URL(next, origin);
    return u.origin === origin ? u.pathname + u.search + u.hash : fallback;
  } catch {
    return fallback;
  }
}
