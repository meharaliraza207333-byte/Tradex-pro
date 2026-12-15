import { randomUUID } from "node:crypto";
import type { Prisma as PrismaNamespace } from "../generated/prisma/client.js";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../config/prisma.js";
import { AppError } from "../errors/app-error.js";

export const WALLET_TYPES = ["FUNDING", "TRADING", "INVESTMENT", "EARNINGS", "COMMISSION"] as const;
export type WalletType = (typeof WALLET_TYPES)[number];
type BalanceBucket = "AVAILABLE" | "LOCKED";
type TransactionClient = PrismaNamespace.TransactionClient;

const ASSET_CODE = "USDT";
const BUCKET_FIELD = {
  AVAILABLE: "availableBalance",
  LOCKED: "lockedBalance",
} as const;

function decimalAmount(value: string | Prisma.Decimal) {
  if (typeof value === "string" && !/^(?:0|[1-9]\d{0,19})(?:\.\d{1,18})?$/.test(value)) {
    throw new AppError(422, "INVALID_AMOUNT", "Enter a positive decimal amount with up to 18 fractional digits.");
  }
  let amount: Prisma.Decimal;
  try {
    amount = new Prisma.Decimal(value);
  } catch {
    throw new AppError(422, "INVALID_AMOUNT", "Enter a valid positive USDT amount.");
  }
  if (!amount.isFinite() || amount.lte(0) || amount.decimalPlaces() > 18 || amount.gte("1e20")) {
    throw new AppError(422, "INVALID_AMOUNT", "Enter a positive amount with at most 18 decimal places.");
  }
  return amount;
}

function amountString(value: Prisma.Decimal) {
  return value.toFixed(18).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

function transactionReference() {
  return `TXW-${randomUUID().replaceAll("-", "").toUpperCase()}`;
}

function validateIdempotencyKey(value: string) {
  if (value.length < 16 || value.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(value)) {
    throw new AppError(422, "INVALID_IDEMPOTENCY_KEY", "Provide a valid idempotency key.");
  }
}

async function financialTransaction<T>(operation: (client: TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(operation, {
        isolationLevel: "Serializable",
        maxWait: 5_000,
        timeout: 15_000,
      });
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      if (code === "P2034" && attempt < 2) continue;
      if (code === "P2034") {
        throw new AppError(409, "CONCURRENT_WALLET_UPDATE", "Wallet changed concurrently. Retry the request with the same idempotency key.");
      }
      if (code === "P2002") {
        throw new AppError(409, "DUPLICATE_IDEMPOTENCY_KEY", "This idempotency key has already been used.");
      }
      throw error;
    }
  }
}

async function initializeWallets(client: TransactionClient, userId: string) {
  await client.$queryRaw`SELECT public.initialize_trade_x_wallets_for_user(${userId}::uuid)`;
}

export async function ensureWallets(userId: string) {
  await prisma.$transaction((client) => initializeWallets(client, userId));
}

async function loadWallet(client: TransactionClient, userId: string, walletType: WalletType, requireActive = false) {
  const wallet = await client.walletAccount.findFirst({
    where: { userId, walletType, assetCode: ASSET_CODE },
    include: { balance: true },
  });
  const balance = wallet?.balance;
  if (!wallet || !balance) {
    throw new AppError(409, "WALLET_NOT_INITIALIZED", "This wallet is not initialized. Contact support.");
  }
  if (requireActive && wallet.status !== "ACTIVE") {
    throw new AppError(409, "WALLET_UNAVAILABLE", "This wallet is not available for transfers.");
  }
  return { ...wallet, balance };
}

async function postMovement(input: {
  userId: string;
  sourceWalletType: WalletType;
  destinationWalletType: WalletType;
  sourceBucket: BalanceBucket;
  destinationBucket: BalanceBucket;
  amount: string | Prisma.Decimal;
  idempotencyKey: string;
  transactionType: "INTERNAL_WALLET_TRANSFER" | "FUNDS_LOCK" | "FUNDS_RELEASE";
  description: string;
}) {
  const amount = decimalAmount(input.amount);
  validateIdempotencyKey(input.idempotencyKey);
  if (input.sourceWalletType === input.destinationWalletType && input.sourceBucket === input.destinationBucket) {
    throw new AppError(422, "INVALID_WALLET_MOVEMENT", "Source and destination must be different balance buckets.");
  }

  return financialTransaction(async (client) => {
    const source = await loadWallet(client, input.userId, input.sourceWalletType, true);
    const destination = input.sourceWalletType === input.destinationWalletType
      ? source
      : await loadWallet(client, input.userId, input.destinationWalletType, true);

    const walletIds = [...new Set([source.id, destination.id])];
    await client.$queryRaw`SELECT id FROM public.wallet_accounts WHERE id IN (${Prisma.join(walletIds)}) ORDER BY id FOR UPDATE`;
    await client.$queryRaw`SELECT wallet_account_id FROM public.wallet_balances WHERE wallet_account_id IN (${Prisma.join(walletIds)}) ORDER BY wallet_account_id FOR UPDATE`;

    const currentSourceBalance = await client.walletBalance.findUnique({ where: { walletAccountId: source.id } });
    if (!currentSourceBalance) throw new AppError(409, "WALLET_NOT_INITIALIZED", "Wallet balance projection is missing.");
    const sourceBalance = currentSourceBalance[BUCKET_FIELD[input.sourceBucket]];
    if (sourceBalance.lt(amount)) {
      throw new AppError(422, "INSUFFICIENT_BALANCE", "The source wallet balance is insufficient.");
    }

    if (input.transactionType === "INTERNAL_WALLET_TRANSFER") {
      const rule = await client.walletTransferRule.findUnique({
        where: {
          sourceWalletType_destinationWalletType_assetCode: {
            sourceWalletType: source.walletType,
            destinationWalletType: destination.walletType,
            assetCode: ASSET_CODE,
          },
        },
      });
      if (!rule?.enabled) throw new AppError(403, "TRANSFER_NOT_ALLOWED", "This wallet transfer is not enabled.");
    }

    const ledgerAccounts = await client.ledgerAccount.findMany({
      where: {
        walletAccountId: { in: walletIds },
        balanceBucket: { in: [...new Set([input.sourceBucket, input.destinationBucket])] },
        status: "ACTIVE",
      },
      select: { id: true, walletAccountId: true, balanceBucket: true },
    });
    const sourceAccount = ledgerAccounts.find((account) => account.walletAccountId === source.id && account.balanceBucket === input.sourceBucket);
    const destinationAccount = ledgerAccounts.find((account) => account.walletAccountId === destination.id && account.balanceBucket === input.destinationBucket);
    if (!sourceAccount || !destinationAccount) {
      throw new AppError(409, "LEDGER_ACCOUNT_UNAVAILABLE", "Wallet ledger accounts are not initialized.");
    }

    const transaction = await client.ledgerTransaction.create({
      data: {
        transactionReference: transactionReference(),
        transactionType: input.transactionType,
        status: "PENDING",
        idempotencyKey: input.idempotencyKey,
        description: input.description.slice(0, 240),
        initiatedBy: input.userId,
        metadata: {
          sourceWalletType: source.walletType,
          destinationWalletType: destination.walletType,
          sourceBucket: input.sourceBucket,
          destinationBucket: input.destinationBucket,
        } as PrismaNamespace.InputJsonValue,
      },
    });

    await client.ledgerEntry.createMany({
      data: [
        { transactionId: transaction.id, ledgerAccountId: sourceAccount.id, entryType: "DEBIT", amount, assetCode: ASSET_CODE },
        { transactionId: transaction.id, ledgerAccountId: destinationAccount.id, entryType: "CREDIT", amount, assetCode: ASSET_CODE },
      ],
    });

    const sourceField = BUCKET_FIELD[input.sourceBucket];
    const destinationField = BUCKET_FIELD[input.destinationBucket];
    await client.walletBalance.update({
      where: { walletAccountId: source.id },
      data: { [sourceField]: { decrement: amount }, updatedAt: new Date() },
    });
    await client.walletBalance.update({
      where: { walletAccountId: destination.id },
      data: { [destinationField]: { increment: amount }, updatedAt: new Date() },
    });
    const posted = await client.ledgerTransaction.update({
      where: { id: transaction.id },
      data: { status: "POSTED", postedAt: new Date() },
      select: { id: true, transactionReference: true, transactionType: true, status: true, postedAt: true },
    });
    await client.auditLog.create({
      data: {
        actorId: input.userId,
        subjectUserId: input.userId,
        action: input.transactionType,
        details: {
          transactionId: posted.id,
          transactionReference: posted.transactionReference,
          amount: amountString(amount),
          assetCode: ASSET_CODE,
        } as PrismaNamespace.InputJsonValue,
      },
    });
    return { ...posted, amount: amountString(amount), assetCode: ASSET_CODE };
  });
}

export async function postTransaction(input: {
  userId: string;
  sourceWalletType: WalletType;
  destinationWalletType: WalletType;
  amount: string;
  idempotencyKey: string;
}) {
  if (input.sourceWalletType === input.destinationWalletType) {
    throw new AppError(422, "INVALID_WALLET_MOVEMENT", "Choose two different wallets.");
  }
  return postMovement({
    ...input,
    sourceBucket: "AVAILABLE",
    destinationBucket: "AVAILABLE",
    transactionType: "INTERNAL_WALLET_TRANSFER",
    description: `Internal transfer ${input.sourceWalletType} to ${input.destinationWalletType}`,
  });
}

export async function lockFunds(input: { userId: string; walletType: WalletType; amount: string; idempotencyKey: string; reason: string }) {
  return postMovement({
    userId: input.userId,
    sourceWalletType: input.walletType,
    destinationWalletType: input.walletType,
    sourceBucket: "AVAILABLE",
    destinationBucket: "LOCKED",
    amount: input.amount,
    idempotencyKey: input.idempotencyKey,
    transactionType: "FUNDS_LOCK",
    description: `Funds locked: ${input.reason}`,
  });
}

export async function releaseLockedFunds(input: { userId: string; walletType: WalletType; amount: string; idempotencyKey: string; reason: string }) {
  return postMovement({
    userId: input.userId,
    sourceWalletType: input.walletType,
    destinationWalletType: input.walletType,
    sourceBucket: "LOCKED",
    destinationBucket: "AVAILABLE",
    amount: input.amount,
    idempotencyKey: input.idempotencyKey,
    transactionType: "FUNDS_RELEASE",
    description: `Locked funds released: ${input.reason}`,
  });
}

export async function reverseTransaction(input: { userId: string; transactionId: string; idempotencyKey: string; reason: string }) {
  validateIdempotencyKey(input.idempotencyKey);
  const reason = input.reason.trim();
  if (reason.length < 8 || reason.length > 240) {
    throw new AppError(422, "REVERSAL_REASON_REQUIRED", "Provide a reversal reason between 8 and 240 characters.");
  }

  return financialTransaction(async (client) => {
    const [original] = await client.$queryRaw<Array<{ id: string; transactionReference: string; transactionType: string; status: string }>>`
      SELECT id, transaction_reference AS "transactionReference", transaction_type AS "transactionType", status
      FROM public.ledger_transactions
      WHERE id=${input.transactionId}::uuid AND initiated_by=${input.userId}::uuid
      FOR UPDATE`;
    if (!original) throw new AppError(404, "TRANSACTION_NOT_FOUND", "Transaction was not found.");
    if (original.status !== "POSTED") throw new AppError(409, "TRANSACTION_NOT_REVERSIBLE", "Only posted transactions can be reversed.");

    const entries = await client.ledgerEntry.findMany({
      where: { transactionId: original.id },
      include: { ledgerAccount: { include: { walletAccount: true } } },
      orderBy: [{ ledgerAccountId: "asc" }, { id: "asc" }],
    });
    if (!entries.length || entries.some((entry) =>
      entry.ledgerAccount.accountType !== "USER_WALLET_LIABILITY"
      || entry.ledgerAccount.walletAccount?.userId !== input.userId
      || !entry.ledgerAccount.walletAccountId
      || !["AVAILABLE", "LOCKED"].includes(entry.ledgerAccount.balanceBucket))) {
      throw new AppError(409, "TRANSACTION_NOT_REVERSIBLE", "This transaction cannot be reversed through user wallet controls.");
    }

    const walletIds = [...new Set(entries.map((entry) => entry.ledgerAccount.walletAccountId!))].sort();
    await client.$queryRaw`SELECT id FROM public.wallet_accounts WHERE id IN (${Prisma.join(walletIds)}) ORDER BY id FOR UPDATE`;
    await client.$queryRaw`SELECT wallet_account_id FROM public.wallet_balances WHERE wallet_account_id IN (${Prisma.join(walletIds)}) ORDER BY wallet_account_id FOR UPDATE`;

    const projectionDeltas = new Map<string, Prisma.Decimal>();
    for (const entry of entries) {
      const key = `${entry.ledgerAccount.walletAccountId}:${entry.ledgerAccount.balanceBucket}`;
      const delta = entry.entryType === "DEBIT" ? entry.amount : entry.amount.negated();
      projectionDeltas.set(key, (projectionDeltas.get(key) ?? new Prisma.Decimal(0)).plus(delta));
    }
    for (const [key, delta] of projectionDeltas) {
      const [walletAccountId, bucket] = key.split(":") as [string, BalanceBucket];
      const balance = await client.walletBalance.findUniqueOrThrow({ where: { walletAccountId } });
      const current = balance[BUCKET_FIELD[bucket]];
      if (current.plus(delta).lt(0)) {
        throw new AppError(409, "REVERSAL_BALANCE_UNAVAILABLE", "The reversal would create a negative wallet balance.");
      }
    }

    const reversal = await client.ledgerTransaction.create({
      data: {
        transactionReference: transactionReference(),
        transactionType: "REVERSAL",
        status: "PENDING",
        idempotencyKey: input.idempotencyKey,
        description: `Reversal of ${original.transactionReference}: ${reason}`.slice(0, 240),
        initiatedBy: input.userId,
        reversalOfTransactionId: original.id,
        metadata: { reversalOf: original.transactionReference, reason } as PrismaNamespace.InputJsonValue,
      },
    });
    await client.ledgerEntry.createMany({
      data: entries.map((entry) => ({
        transactionId: reversal.id,
        ledgerAccountId: entry.ledgerAccountId,
        entryType: entry.entryType === "DEBIT" ? "CREDIT" : "DEBIT",
        amount: entry.amount,
        assetCode: entry.assetCode,
      })),
    });

    for (const [key, delta] of projectionDeltas) {
      const [walletAccountId, bucket] = key.split(":") as [string, BalanceBucket];
      const field = BUCKET_FIELD[bucket];
      await client.walletBalance.update({
        where: { walletAccountId },
        data: { [field]: delta.gte(0) ? { increment: delta } : { decrement: delta.abs() }, updatedAt: new Date() },
      });
    }
    await client.ledgerTransaction.update({ where: { id: original.id }, data: { status: "REVERSED" } });
    const posted = await client.ledgerTransaction.update({
      where: { id: reversal.id },
      data: { status: "POSTED", postedAt: new Date() },
      select: { id: true, transactionReference: true, transactionType: true, status: true, postedAt: true },
    });
    await client.auditLog.create({
      data: {
        actorId: input.userId,
        subjectUserId: input.userId,
        action: "WALLET_TRANSACTION_REVERSED",
        details: { originalTransactionId: original.id, reversalTransactionId: posted.id, reason } as PrismaNamespace.InputJsonValue,
      },
    });
    return posted;
  });
}

export async function getWalletBalance(userId: string, walletType: WalletType) {
  const wallet = await loadWallet(prisma, userId, walletType);
  const available = wallet.balance.availableBalance;
  const locked = wallet.balance.lockedBalance;
  return {
    id: wallet.id,
    type: wallet.walletType,
    assetCode: wallet.assetCode,
    status: wallet.status,
    available: amountString(available),
    locked: amountString(locked),
    total: amountString(available.plus(locked)),
  };
}

export async function listWallets(userId: string) {
  const accounts = await prisma.walletAccount.findMany({
    where: { userId, assetCode: ASSET_CODE },
    include: { balance: true },
    orderBy: { walletType: "asc" },
  });
  const wallets = WALLET_TYPES.map((walletType) => {
    const wallet = accounts.find((account) => account.walletType === walletType);
    if (!wallet?.balance) throw new AppError(409, "WALLET_NOT_INITIALIZED", `${walletType} wallet is not initialized.`);
    const available = wallet.balance.availableBalance;
    const locked = wallet.balance.lockedBalance;
    return {
      id: wallet.id,
      type: walletType,
      assetCode: wallet.assetCode,
      status: wallet.status,
      available: amountString(available),
      locked: amountString(locked),
      total: amountString(available.plus(locked)),
    };
  });
  const totals = wallets.reduce((sum, wallet) => ({
    available: sum.available.plus(wallet.available),
    locked: sum.locked.plus(wallet.locked),
  }), { available: new Prisma.Decimal(0), locked: new Prisma.Decimal(0) });
  return {
    wallets,
    totals: {
      available: amountString(totals.available),
      locked: amountString(totals.locked),
      total: amountString(totals.available.plus(totals.locked)),
      assetCode: ASSET_CODE,
    },
  };
}

export async function listWalletTransactions(userId: string, walletType: WalletType, limit = 50) {
  const wallet = await loadWallet(prisma, userId, walletType);
  const entries = await prisma.ledgerEntry.findMany({
    where: { ledgerAccount: { walletAccountId: wallet.id }, transaction: { status: { in: ["POSTED", "REVERSED"] } } },
    include: { ledgerAccount: { select: { balanceBucket: true } }, transaction: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
  });
  return entries.map((entry) => ({
    id: entry.id,
    transactionId: entry.transactionId,
    reference: entry.transaction.transactionReference,
    type: entry.transaction.transactionType,
    status: entry.transaction.status,
    entryType: entry.entryType,
    amount: amountString(entry.amount),
    assetCode: entry.assetCode,
    bucket: entry.ledgerAccount.balanceBucket,
    createdAt: entry.createdAt,
  }));
}

export async function reconcileWallet(userId: string, walletType: WalletType) {
  return prisma.$transaction(async (client) => {
    const wallet = await loadWallet(client, userId, walletType);
    const rows = await client.$queryRaw<Array<{ bucket: BalanceBucket; ledgerBalance: string }>>`
      SELECT a.balance_bucket AS bucket,
        COALESCE(SUM(CASE WHEN t.id IS NULL THEN 0
          WHEN e.entry_type='CREDIT' THEN e.amount ELSE -e.amount END),0)::text AS "ledgerBalance"
      FROM public.ledger_accounts a
      LEFT JOIN public.ledger_entries e ON e.ledger_account_id=a.id
      LEFT JOIN public.ledger_transactions t ON t.id=e.transaction_id AND t.status IN ('POSTED','REVERSED')
      WHERE a.wallet_account_id=${wallet.id} AND a.account_type='USER_WALLET_LIABILITY'
      GROUP BY a.balance_bucket`;
    const ledger = new Map(rows.map((row) => [row.bucket, new Prisma.Decimal(row.ledgerBalance)]));
    const availableLedger = ledger.get("AVAILABLE") ?? new Prisma.Decimal(0);
    const lockedLedger = ledger.get("LOCKED") ?? new Prisma.Decimal(0);
    const reconciled = availableLedger.eq(wallet.balance.availableBalance) && lockedLedger.eq(wallet.balance.lockedBalance);
    return {
      walletId: wallet.id,
      walletType,
      assetCode: ASSET_CODE,
      reconciled,
      projection: {
        available: amountString(wallet.balance.availableBalance),
        locked: amountString(wallet.balance.lockedBalance),
      },
      ledger: { available: amountString(availableLedger), locked: amountString(lockedLedger) },
    };
  }, { isolationLevel: "RepeatableRead", maxWait: 5_000, timeout: 15_000 });
}
