import { toNextJsHandler } from "better-auth/next-js";
import { auth, authConfigured } from "@/lib/server/auth";

const notConfigured = () => Response.json({ error: "Accounts are not configured on this server." }, { status: 503 });

export async function GET(req: Request) {
  if (!authConfigured()) return notConfigured();
  return toNextJsHandler(auth()).GET(req);
}

export async function POST(req: Request) {
  if (!authConfigured()) return notConfigured();
  return toNextJsHandler(auth()).POST(req);
}
