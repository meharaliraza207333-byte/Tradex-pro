import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// Prisma 7.10 has datasource.url and shadowDatabaseUrl only (no directUrl).
// migrate deploy reads this URL. Use DIRECT_URL, the Supabase session pooler
// on port 5432. The API uses DATABASE_URL, the transaction pooler on port 6543.
const migrationUrl = process.env.DIRECT_URL || env("DATABASE_URL");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: migrationUrl },
});
