-- Product redesign: holidays, alerts, plans, points, store, TV, member photo, access tokens

-- CreateEnum
CREATE TYPE "AlertRuleKind" AS ENUM ('CONSECUTIVE_ABSENCE', 'CONSECUTIVE_LATE', 'NO_RECITATION', 'PAGES_MILESTONE');
CREATE TYPE "OrgHolidayScope" AS ENUM ('ORGANIZATION', 'COURSES');
CREATE TYPE "MemorizationPlanStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED');
CREATE TYPE "PointEntryKind" AS ENUM ('EARN', 'SPEND', 'ADJUST');
CREATE TYPE "StoreRedemptionStatus" AS ENUM ('REQUESTED', 'APPROVED', 'DELIVERED', 'REJECTED', 'REFUNDED');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'FOLLOW_UP_ALERT';
ALTER TYPE "NotificationType" ADD VALUE 'STORE_REDEMPTION';

-- AlterTable
ALTER TABLE "Member" ADD COLUMN "photoKey" TEXT;

-- CreateTable
CREATE TABLE "OrgHoliday" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "scope" "OrgHolidayScope" NOT NULL DEFAULT 'ORGANIZATION',
    "courseIds" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OrgHoliday_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AlertRule" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "kind" "AlertRuleKind" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "threshold" INTEGER NOT NULL,
    "notifyGuardian" BOOLEAN NOT NULL DEFAULT true,
    "notifyTeacher" BOOLEAN NOT NULL DEFAULT false,
    "notifyStaff" BOOLEAN NOT NULL DEFAULT true,
    "repeatEveryDays" INTEGER,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "AlertRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AlertDelivery" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "ruleId" UUID NOT NULL,
    "memberId" UUID,
    "dedupeKey" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AlertDelivery_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MemorizationPlan" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "courseId" UUID,
    "memberId" UUID,
    "materialId" UUID NOT NULL,
    "pagesPerSession" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "status" "MemorizationPlanStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "MemorizationPlan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PointActivity" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PointActivity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PointEntry" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "kind" "PointEntryKind" NOT NULL,
    "earnedDelta" INTEGER NOT NULL DEFAULT 0,
    "spendDelta" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "activityId" UUID,
    "idempotencyKey" UUID,
    "voidedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PointEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StoreItem" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "costPoints" INTEGER NOT NULL,
    "stock" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoreItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StoreRedemption" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "costPoints" INTEGER NOT NULL,
    "status" "StoreRedemptionStatus" NOT NULL DEFAULT 'REQUESTED',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "StoreRedemption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TvDisplay" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "pairingCode" TEXT NOT NULL,
    "config" JSONB NOT NULL DEFAULT '{}',
    "lastSeenAt" TIMESTAMPTZ(6),
    "revokedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TvDisplay_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MemberAccessToken" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "revokedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MemberAccessToken_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX "OrgHoliday_organizationId_fromDate_toDate_idx" ON "OrgHoliday"("organizationId", "fromDate", "toDate");
CREATE UNIQUE INDEX "AlertRule_organizationId_kind_key" ON "AlertRule"("organizationId", "kind");
CREATE UNIQUE INDEX "AlertDelivery_organizationId_dedupeKey_key" ON "AlertDelivery"("organizationId", "dedupeKey");
CREATE INDEX "AlertDelivery_organizationId_createdAt_idx" ON "AlertDelivery"("organizationId", "createdAt" DESC);
CREATE INDEX "MemorizationPlan_organizationId_status_idx" ON "MemorizationPlan"("organizationId", "status");
CREATE INDEX "MemorizationPlan_courseId_idx" ON "MemorizationPlan"("courseId");
CREATE INDEX "MemorizationPlan_memberId_idx" ON "MemorizationPlan"("memberId");
CREATE UNIQUE INDEX "PointActivity_organizationId_key_key" ON "PointActivity"("organizationId", "key");
CREATE UNIQUE INDEX "PointEntry_organizationId_idempotencyKey_key" ON "PointEntry"("organizationId", "idempotencyKey");
CREATE INDEX "PointEntry_organizationId_memberId_createdAt_idx" ON "PointEntry"("organizationId", "memberId", "createdAt" DESC);
CREATE INDEX "StoreItem_organizationId_active_idx" ON "StoreItem"("organizationId", "active");
CREATE INDEX "StoreRedemption_organizationId_status_createdAt_idx" ON "StoreRedemption"("organizationId", "status", "createdAt" DESC);
CREATE UNIQUE INDEX "TvDisplay_organizationId_pairingCode_key" ON "TvDisplay"("organizationId", "pairingCode");
CREATE UNIQUE INDEX "MemberAccessToken_tokenHash_key" ON "MemberAccessToken"("tokenHash");
CREATE INDEX "MemberAccessToken_organizationId_memberId_idx" ON "MemberAccessToken"("organizationId", "memberId");

-- Foreign keys
ALTER TABLE "OrgHoliday" ADD CONSTRAINT "OrgHoliday_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AlertRule" ADD CONSTRAINT "AlertRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AlertDelivery" ADD CONSTRAINT "AlertDelivery_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AlertDelivery" ADD CONSTRAINT "AlertDelivery_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "AlertRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MemorizationPlan" ADD CONSTRAINT "MemorizationPlan_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MemorizationPlan" ADD CONSTRAINT "MemorizationPlan_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MemorizationPlan" ADD CONSTRAINT "MemorizationPlan_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MemorizationPlan" ADD CONSTRAINT "MemorizationPlan_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PointActivity" ADD CONSTRAINT "PointActivity_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PointEntry" ADD CONSTRAINT "PointEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PointEntry" ADD CONSTRAINT "PointEntry_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PointEntry" ADD CONSTRAINT "PointEntry_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "PointActivity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StoreItem" ADD CONSTRAINT "StoreItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StoreRedemption" ADD CONSTRAINT "StoreRedemption_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StoreRedemption" ADD CONSTRAINT "StoreRedemption_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StoreRedemption" ADD CONSTRAINT "StoreRedemption_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "StoreItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TvDisplay" ADD CONSTRAINT "TvDisplay_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MemberAccessToken" ADD CONSTRAINT "MemberAccessToken_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MemberAccessToken" ADD CONSTRAINT "MemberAccessToken_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;