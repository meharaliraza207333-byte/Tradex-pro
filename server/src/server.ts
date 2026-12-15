import { app } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";

async function start() {
  const port = env.PORT ?? env.API_PORT;
  await prisma.$connect();
  app.listen(port, "0.0.0.0", () => {
    console.info(`TradeX Pro API listening on port ${port}`);
  });
}

void start().catch((error: unknown) => {
  const errorType = error instanceof Error ? error.name : "UnknownError";
  console.error(`TradeX Pro API startup failed: ${errorType}. Verify backend configuration and database availability.`);
  process.exitCode = 1;
});
