-- AlterTable
ALTER TABLE "Ride" ADD COLUMN "startedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "RideRequest" ADD COLUMN "riderPointsAwarded" BOOLEAN NOT NULL DEFAULT false;
