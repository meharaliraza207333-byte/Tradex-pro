import { app } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";

async function start() {
  await prisma.$connect();
  app.listen(env.API_PORT, () => {
    console.info(`TradeX Pro API listening on http://localhost:${env.API_PORT}`);
  });
}

void start().catch((error: unknown) => {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`TradeX Pro API startup failed: ${errorType}. Verify backend configuration and database availability.`);
  process.exitCode = 1;
});
