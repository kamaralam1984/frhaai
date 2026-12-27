import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // `prisma generate` doesn't need a database; migrations do (set DATABASE_URL).
  datasource: { url: process.env.DATABASE_URL ?? "postgresql://localhost:5432/frha" },
});
