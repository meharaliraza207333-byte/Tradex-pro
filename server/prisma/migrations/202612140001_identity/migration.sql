-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('NOT_SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESUBMISSION_REQUIRED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "LoginOutcome" AS ENUM ('SUCCESS', 'FAILURE');

-- CreateTable
CREATE TABLE "tradex_users" (
    "id" UUID NOT NULL,
    "uid" VARCHAR(16) NOT NULL,
    "username" VARCHAR(24) NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "mobileNumber" VARCHAR(32),
    "passwordHash" VARCHAR(255) NOT NULL,
    "termsAcceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "termsVersion" VARCHAR(32) NOT NULL DEFAULT 'v1',
    "emailVerifiedAt" TIMESTAMP(3),
    "phoneVerifiedAt" TIMESTAMP(3),
    "accountStatus" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tradex_users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tradex_users_uid_format_check" CHECK ("uid" ~ '^TX[0-9A-F]{12}$'),
    CONSTRAINT "tradex_users_username_format_check" CHECK ("username" ~ '^[a-z0-9_]{3,24}$'),
    CONSTRAINT "tradex_users_email_lowercase_check" CHECK ("email" = lower("email")),
    CONSTRAINT "tradex_users_mobile_format_check" CHECK ("mobileNumber" IS NULL OR "mobileNumber" ~ '^\+[1-9][0-9]{7,14}$'),
    CONSTRAINT "tradex_users_failed_login_count_check" CHECK ("failedLoginCount" >= 0)
);

-- CreateTable
CREATE TABLE "tradex_user_profiles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "fullName" VARCHAR(120) NOT NULL,
    "country" VARCHAR(80) NOT NULL,
    "profilePictureUrl" VARCHAR(2048),
    "kycStatus" "KycStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tradex_user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tradex_user_sessions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "refreshTokenHash" CHAR(64) NOT NULL,
    "userAgent" VARCHAR(512),
    "ipAddress" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "tradex_user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tradex_email_verification_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "tradex_email_verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tradex_password_reset_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "tradex_password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tradex_referral_codes" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "code" VARCHAR(20) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tradex_referral_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tradex_referral_relationships" (
    "id" UUID NOT NULL,
    "ancestorUserId" UUID NOT NULL,
    "descendantUserId" UUID NOT NULL,
    "level" SMALLINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tradex_referral_relationships_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tradex_referral_relationships_level_check" CHECK ("level" BETWEEN 1 AND 3),
    CONSTRAINT "tradex_referral_relationships_not_self_check" CHECK ("ancestorUserId" <> "descendantUserId")
);

-- CreateTable
CREATE TABLE "tradex_login_history" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(512),
    "outcome" "LoginOutcome" NOT NULL,

    CONSTRAINT "tradex_login_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tradex_user_security_settings" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
    "loginAlerts" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tradex_user_security_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tradex_audit_logs" (
    "id" UUID NOT NULL,
    "actorId" UUID,
    "subjectUserId" UUID,
    "action" VARCHAR(100) NOT NULL,
    "details" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tradex_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tradex_kyc_applications" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "status" "KycStatus" NOT NULL DEFAULT 'PENDING',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "tradex_kyc_applications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tradex_users_uid_key" ON "tradex_users"("uid");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_users_username_key" ON "tradex_users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_users_email_key" ON "tradex_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_users_mobileNumber_key" ON "tradex_users"("mobileNumber");

-- CreateIndex
CREATE INDEX "tradex_users_accountStatus_createdAt_idx" ON "tradex_users"("accountStatus", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_user_profiles_userId_key" ON "tradex_user_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_user_sessions_refreshTokenHash_key" ON "tradex_user_sessions"("refreshTokenHash");

-- CreateIndex
CREATE INDEX "tradex_user_sessions_userId_revokedAt_expiresAt_idx" ON "tradex_user_sessions"("userId", "revokedAt", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_email_verification_tokens_tokenHash_key" ON "tradex_email_verification_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "tradex_email_verification_tokens_userId_expiresAt_idx" ON "tradex_email_verification_tokens"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_password_reset_tokens_tokenHash_key" ON "tradex_password_reset_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "tradex_password_reset_tokens_userId_expiresAt_idx" ON "tradex_password_reset_tokens"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_referral_codes_userId_key" ON "tradex_referral_codes"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_referral_codes_code_key" ON "tradex_referral_codes"("code");

-- CreateIndex
CREATE INDEX "tradex_referral_relationships_ancestorUserId_level_createdA_idx" ON "tradex_referral_relationships"("ancestorUserId", "level", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_referral_relationships_ancestorUserId_descendantUser_key" ON "tradex_referral_relationships"("ancestorUserId", "descendantUserId");

-- CreateIndex
CREATE UNIQUE INDEX "tradex_referral_relationships_descendantUserId_level_key" ON "tradex_referral_relationships"("descendantUserId", "level");

-- CreateIndex
CREATE INDEX "tradex_login_history_userId_occurredAt_idx" ON "tradex_login_history"("userId", "occurredAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "tradex_user_security_settings_userId_key" ON "tradex_user_security_settings"("userId");

-- CreateIndex
CREATE INDEX "tradex_audit_logs_subjectUserId_createdAt_idx" ON "tradex_audit_logs"("subjectUserId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "tradex_audit_logs_actorId_createdAt_idx" ON "tradex_audit_logs"("actorId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "tradex_kyc_applications_userId_submittedAt_idx" ON "tradex_kyc_applications"("userId", "submittedAt" DESC);

-- AddForeignKey
ALTER TABLE "tradex_user_profiles" ADD CONSTRAINT "tradex_user_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tradex_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_user_sessions" ADD CONSTRAINT "tradex_user_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tradex_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_email_verification_tokens" ADD CONSTRAINT "tradex_email_verification_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tradex_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_password_reset_tokens" ADD CONSTRAINT "tradex_password_reset_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tradex_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_referral_codes" ADD CONSTRAINT "tradex_referral_codes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tradex_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_referral_relationships" ADD CONSTRAINT "tradex_referral_relationships_ancestorUserId_fkey" FOREIGN KEY ("ancestorUserId") REFERENCES "tradex_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_referral_relationships" ADD CONSTRAINT "tradex_referral_relationships_descendantUserId_fkey" FOREIGN KEY ("descendantUserId") REFERENCES "tradex_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_login_history" ADD CONSTRAINT "tradex_login_history_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tradex_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_user_security_settings" ADD CONSTRAINT "tradex_user_security_settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tradex_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_audit_logs" ADD CONSTRAINT "tradex_audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "tradex_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_audit_logs" ADD CONSTRAINT "tradex_audit_logs_subjectUserId_fkey" FOREIGN KEY ("subjectUserId") REFERENCES "tradex_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tradex_kyc_applications" ADD CONSTRAINT "tradex_kyc_applications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "tradex_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE FUNCTION prevent_tradex_uid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW."uid" IS DISTINCT FROM OLD."uid" THEN
        RAISE EXCEPTION 'TradeX UID is permanent';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER tradex_uid_immutable
    BEFORE UPDATE ON "tradex_users"
    FOR EACH ROW EXECUTE FUNCTION prevent_tradex_uid_change();

CREATE FUNCTION prevent_tradex_referral_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Established referral relationships are immutable';
END;
$$;

CREATE TRIGGER tradex_referral_relationship_immutable
    BEFORE UPDATE ON "tradex_referral_relationships"
    FOR EACH ROW EXECUTE FUNCTION prevent_tradex_referral_update();
