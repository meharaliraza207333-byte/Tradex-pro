import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "./env.js";

/** node-pg does not accept Prisma-only parameters such as pgbouncer or schema. */
export function pgConnectionString(databaseUrl: string) {
  const url = new URL(databaseUrl);
  url.searchParams.delete("pgbouncer");
  url.searchParams.delete("schema");
  url.searchParams.delete("connection_limit");
  return url.toString();
}

const adapter = new PrismaPg({
  connectionString: pgConnectionString(env.DATABASE_URL),
  max: 10,
  connectionTimeoutMillis: 5000,
});

export const prisma = new PrismaClient({ adapter });
