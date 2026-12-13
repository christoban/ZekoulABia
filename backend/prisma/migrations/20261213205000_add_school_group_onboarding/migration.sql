-- Purely additive migration: SchoolGroup onboarding, single-level group approval,
-- delegated compartment auto-approval and verified GroupOwner <-> School ADMIN linkage.

-- AlterTable SchoolGroup
ALTER TABLE "SchoolGroup"
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN "createdByMasterId" TEXT,
ADD COLUMN "approvedAt" TIMESTAMP(3),
ADD COLUMN "approvedByMasterId" TEXT;

-- AlterTable SchoolInvite
ALTER TABLE "SchoolInvite"
ADD COLUMN "autoApproveOnComplete" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable User
ALTER TABLE "User"
ADD COLUMN "linkedGroupOwnerId" TEXT;

-- CreateTable SchoolGroupInvite
CREATE TABLE "SchoolGroupInvite" (
    "id" TEXT NOT NULL,
    "groupId" TEXT,
    "groupName" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "planTier" TEXT NOT NULL DEFAULT 'ETABLISSEMENT_PLUS',
    "token" TEXT NOT NULL,
    "status" "InviteStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "invitedByMasterId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchoolGroupInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SchoolGroup_status_idx" ON "SchoolGroup"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolGroupInvite_token_key" ON "SchoolGroupInvite"("token");

-- CreateIndex
CREATE INDEX "SchoolGroupInvite_email_status_idx" ON "SchoolGroupInvite"("email", "status");

-- CreateIndex
CREATE INDEX "User_linkedGroupOwnerId_idx" ON "User"("linkedGroupOwnerId");

-- AddForeignKey
ALTER TABLE "SchoolGroupInvite"
ADD CONSTRAINT "SchoolGroupInvite_groupId_fkey"
FOREIGN KEY ("groupId") REFERENCES "SchoolGroup"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

