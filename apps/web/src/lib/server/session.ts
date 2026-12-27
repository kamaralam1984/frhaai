import "server-only";
import { headers } from "next/headers";
import { auth, authConfigured } from "@/lib/server/auth";

export async function getSession() {
  if (!authConfigured()) return null;
  try {
    return await auth().api.getSession({ headers: await headers() });
  } catch {
    return null;
  }
}

export async function requireUser() {
  const s = await getSession();
  if (!s) throw new Response("Unauthorized", { status: 401 });
  return s;
}

export async function requireAdmin() {
  const s = await getSession();
  if (!s || s.user.role !== "admin") throw new Response("Forbidden", { status: 403 });
  return s;
}

/** For route handlers: map thrown Responses to replies. */
export async function guard<T>(fn: () => Promise<T>): Promise<T | Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Response) return e;
    throw e;
  }
}
