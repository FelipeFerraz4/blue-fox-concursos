-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "createdById" TEXT,
ALTER COLUMN "lastSeenAt" DROP NOT NULL,
ALTER COLUMN "lastSeenAt" DROP DEFAULT;
