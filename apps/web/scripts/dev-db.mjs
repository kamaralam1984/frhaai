// Local development PostgreSQL (embedded binaries, data in apps/web/.data/pg). Production uses a real PostgreSQL server.
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DEV_DB_DIR ?? join(here, "..", ".data", "pg");
const port = Number(process.env.DEV_DB_PORT ?? 54419);
const socketDir = join(here, "..", ".data");
// Keep the unix socket inside the project (the system /tmp may not be writable) and listen on localhost only.
const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: "frha", password: "frha-dev", port, persistent: true, postgresFlags: ["-k", socketDir, "-h", "localhost"] });

const fresh = !existsSync(join(dataDir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase("frha");
console.log(`[dev-db] PostgreSQL ready: postgresql://frha:frha-dev@localhost:${port}/frha`);
const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
