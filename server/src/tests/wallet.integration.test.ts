import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import "dotenv/config";

const integrationEnabled = process.env.RUN_WALLET_INTEGRATION === "true";
if (integrationEnabled) {
  const testDatabaseUrl = process.env.WALLET_TEST_DATABASE_URL;
  if (!testDatabaseUrl) throw new Error("Set WALLET_TEST_DATABASE_URL to an isolated test database before running wallet integration tests.");
  const databaseUrl = new URL(testDatabaseUrl);
  const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1));
  if (!/(?:^|[_-])(test|testing|ci)(?:$|[_-])/i.test(databaseName)) {
    throw new Error("Wallet integration tests require a dedicated database name containing test, testing, or ci; localhost alone is not sufficient.");
  }
  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.DIRECT_URL = testDatabaseUrl;
} else {
  process.env.DATABASE_URL ??= "postgresql://tradex:test@localhost:5432/tradex_test?schema=public";
}
process.env.NODE_ENV = "test";
process.env.WEB_ORIGINS = "http://localhost:3000";
process.env.ACCESS_TOKEN_SECRET = "test-access-token-secret-at-least-32-characters";
process.env.REFRESH_TOKEN_SECRET = "test-refresh-token-secret-at-least-32-characters";
process.env.CSRF_SECRET = "test-csrf-secret-at-least-32-characters";
process.env.EMAIL_HOST = "";
process.env.EMAIL_USER = "";
process.env.EMAIL_PASSWORD = "";

const [{ prisma }, wallets, { Prisma }, { default: request }] = await Promise.all([
  import("../config/prisma.js"),
  import("../services/wallet-posting.service.js"),
  import("../generated/prisma/client.js"),
  import("supertest"),
]);
const security = await import("../utils/security.js");

test("wallet and ledger invariants on an isolated PostgreSQL test database", { skip: !integrationEnabled }, async () => {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12).toLowerCase();
  const user = await prisma.user.create({
    data: {
      uid: `TX${suffix.toUpperCase()}`,
      username: `wallet_${suffix}`,
      email: `wallet-${suffix}@example.test`,
      passwordHash: "test-only-not-a-real-password-hash",
    },
    select: { id: true },
  });

  const createdWallets = await wallets.listWallets(user.id);
  await wallets.ensureWallets(user.id);
  await wallets.ensureWallets(user.id);
  const walletRows = await prisma.walletAccount.findMany({ where: { userId: user.id, assetCode: "USDT" } });
  assert.equal(walletRows.length, 5);
  assert.deepEqual(new Set(walletRows.map((wallet) => wallet.walletType)), new Set(wallets.WALLET_TYPES));
  assert.ok(createdWallets.wallets.every((wallet) => wallet.available === "0" && wallet.locked === "0"));

  // A balancing platform-asset/deposit fixture exists only in the guarded test DB.
  const funding = walletRows.find((wallet) => wallet.walletType === "FUNDING");
  assert.ok(funding);
  const platformAsset = await prisma.ledgerAccount.findUniqueOrThrow({ where: { accountCode: "PLATFORM:ASSET:USDT" } });
  const fundingAvailable = await prisma.ledgerAccount.findUniqueOrThrow({
    where: { walletAccountId_balanceBucket: { walletAccountId: funding.id, balanceBucket: "AVAILABLE" } },
  });
  const seed = await prisma.ledgerTransaction.create({
    data: {
      transactionReference: `TEST-${randomUUID()}`,
      transactionType: "ADJUSTMENT",
      status: "PENDING",
      idempotencyKey: `test-seed-${randomUUID()}`,
      description: "Isolated test fixture only",
      initiatedBy: user.id,
      metadata: { fixture: true },
    },
  });
  const fixtureAmount = new Prisma.Decimal("100.000000000000000001");
  await prisma.$transaction(async (tx) => {
    await tx.ledgerEntry.createMany({
      data: [
        { transactionId: seed.id, ledgerAccountId: platformAsset.id, entryType: "DEBIT", amount: fixtureAmount, assetCode: "USDT" },
        { transactionId: seed.id, ledgerAccountId: fundingAvailable.id, entryType: "CREDIT", amount: fixtureAmount, assetCode: "USDT" },
      ],
    });
    await tx.walletBalance.update({ where: { walletAccountId: funding.id }, data: { availableBalance: fixtureAmount } });
    await tx.ledgerTransaction.update({ where: { id: seed.id }, data: { status: "POSTED", postedAt: new Date() } });
  });

  await assert.rejects(
    wallets.postTransaction({ userId: user.id, sourceWalletType: "FUNDING", destinationWalletType: "TRADING", amount: "-1", idempotencyKey: `wallet-negative-${suffix}` }),
    (error: unknown) => error instanceof Error && "code" in error && error.code === "INVALID_AMOUNT",
  );
  await assert.rejects(
    wallets.postTransaction({ userId: user.id, sourceWalletType: "FUNDING", destinationWalletType: "TRADING", amount: "101", idempotencyKey: `wallet-overdraw-${suffix}` }),
    (error: unknown) => error instanceof Error && "code" in error && error.code === "INSUFFICIENT_BALANCE",
  );

  const firstTransfer = await wallets.postTransaction({
    userId: user.id,
    sourceWalletType: "FUNDING",
    destinationWalletType: "TRADING",
    amount: "20.000000000000000001",
    idempotencyKey: `wallet-transfer-${suffix}-first`,
  });
  await assert.rejects(
    wallets.postTransaction({
      userId: user.id,
      sourceWalletType: "FUNDING",
      destinationWalletType: "TRADING",
      amount: "20.000000000000000001",
      idempotencyKey: `wallet-transfer-${suffix}-first`,
    }),
    (error: unknown) => error instanceof Error && "code" in error && error.code === "DUPLICATE_IDEMPOTENCY_KEY",
  );

  const transferEntries = await prisma.ledgerEntry.findMany({ where: { transactionId: firstTransfer.id } });
  assert.equal(transferEntries.length, 2);
  assert.equal(
    transferEntries.filter((entry) => entry.entryType === "DEBIT").reduce((sum, entry) => sum.plus(entry.amount), new Prisma.Decimal(0)).toString(),
    transferEntries.filter((entry) => entry.entryType === "CREDIT").reduce((sum, entry) => sum.plus(entry.amount), new Prisma.Decimal(0)).toString(),
  );

  await wallets.lockFunds({ userId: user.id, walletType: "FUNDING", amount: "5", idempotencyKey: `wallet-lock-${suffix}`, reason: "isolated accounting test" });
  await wallets.releaseLockedFunds({ userId: user.id, walletType: "FUNDING", amount: "2", idempotencyKey: `wallet-release-${suffix}`, reason: "isolated accounting test" });
  const fundingAfterLock = await wallets.getWalletBalance(user.id, "FUNDING");
  assert.equal(fundingAfterLock.locked, "3");

  const concurrent = await Promise.allSettled([
    wallets.postTransaction({ userId: user.id, sourceWalletType: "FUNDING", destinationWalletType: "TRADING", amount: "40", idempotencyKey: `wallet-concurrent-a-${suffix}` }),
    wallets.postTransaction({ userId: user.id, sourceWalletType: "FUNDING", destinationWalletType: "INVESTMENT", amount: "40", idempotencyKey: `wallet-concurrent-b-${suffix}` }),
  ]);
  assert.equal(concurrent.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(concurrent.filter((result) => result.status === "rejected").length, 1);
  assert.ok((await wallets.getWalletBalance(user.id, "FUNDING")).available.startsWith("37."));

  await wallets.reverseTransaction({ userId: user.id, transactionId: firstTransfer.id, idempotencyKey: `wallet-reversal-${suffix}`, reason: "Test compensating ledger reversal" });
  const reversed = await prisma.ledgerTransaction.findUniqueOrThrow({ where: { id: firstTransfer.id } });
  assert.equal(reversed.status, "REVERSED");

  const reconciliation = await wallets.reconcileWallet(user.id, "FUNDING");
  assert.equal(reconciliation.reconciled, true);
  const attemptedMutation = await prisma.ledgerEntry.update({
    where: { id: transferEntries[0]!.id },
    data: { amount: new Prisma.Decimal("1") },
  }).then(() => false, () => true);
  assert.equal(attemptedMutation, true);

  const anotherUser = await prisma.user.create({
    data: {
      uid: `TX${randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()}`,
      username: `other_${suffix}`,
      email: `other-${suffix}@example.test`,
      passwordHash: "test-only-not-a-real-password-hash",
    },
    select: { id: true },
  });
  await wallets.ensureWallets(anotherUser.id);
  const userAWallets = await wallets.listWallets(user.id);
  const userBWallets = await wallets.listWallets(anotherUser.id);
  assert.equal(userAWallets.wallets.length, 5);
  assert.ok(userAWallets.wallets.every((wallet) => !userBWallets.wallets.some((other) => other.id === wallet.id)));

  const session = await prisma.userSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: security.hashRefreshToken(security.createOpaqueToken()),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  const accessToken = await security.createAccessToken(user.id, session.id);
  const agent = request.agent((await import("../app.js")).app);
  const ownWalletsResponse = await agent.get("/api/v1/wallets").set("Cookie", `tx_access=${accessToken}`);
  assert.equal(ownWalletsResponse.status, 200);
  assert.deepEqual(ownWalletsResponse.body.data.wallets.map((wallet: { id: string }) => wallet.id).sort(), userAWallets.wallets.map((wallet) => wallet.id).sort());
  const ownWalletResponse = await agent.get(`/api/v1/wallets/FUNDING?userId=${anotherUser.id}`).set("Cookie", `tx_access=${accessToken}`);
  assert.equal(ownWalletResponse.status, 200);
  assert.equal(ownWalletResponse.body.data.id, funding.id);
  const csrfResponse = await agent.get("/api/v1/auth/csrf");
  const csrfToken = csrfResponse.body.data.csrfToken as string;
  const massAssignment = await agent.post("/api/v1/wallets/internal-transfer")
    .set("Cookie", `tx_access=${accessToken}; tx_csrf=${csrfToken}`)
    .set("x-csrf-token", csrfToken)
    .send({
      sourceWalletType: "FUNDING",
      destinationWalletType: "TRADING",
      amount: "1",
      idempotencyKey: `wallet-assign-${suffix}`,
      userId: anotherUser.id,
    });
  assert.equal(massAssignment.status, 422);

  const response = await request((await import("../app.js")).app)
    .get("/api/v1/wallets")
    .set("Cookie", "tx_access=invalid");
  assert.equal(response.status, 401);
});
