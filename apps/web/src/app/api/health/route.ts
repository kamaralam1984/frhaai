import { authConfigured } from "@/lib/server/auth";
import { db, dbConfigured } from "@/lib/server/db";

export const dynamic = "force-dynamic";

/** Liveness + dependency check for monitoring. No sensitive data. */
export async function GET() {
  let database: "up" | "down" | "not-configured" = "not-configured";
  if (dbConfigured()) {
    try {
      await db().$queryRaw`SELECT 1`;
      database = "up";
    } catch {
      database = "down";
    }
  }
  return Response.json({ ok: database !== "down", database, accounts: authConfigured(), time: new Date().toISOString() }, { status: database === "down" ? 503 : 200 });
}
