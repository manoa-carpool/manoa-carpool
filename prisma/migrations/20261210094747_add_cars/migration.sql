BEGIN;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "activeCarId" INTEGER;

-- CreateTable
CREATE TABLE "Car" (
    "id" SERIAL NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "seats" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Car_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Car_ownerId_idx" ON "Car"("ownerId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_activeCarId_fkey" FOREIGN KEY ("activeCarId") REFERENCES "Car"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Car" ADD CONSTRAINT "Car_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Keep each existing driver’s description and seat count as their first active car.
INSERT INTO "Car" ("ownerId", "description", "seats")
SELECT "id", "carDescription", "seatsAvailable"
FROM "User"
WHERE "carDescription" IS NOT NULL AND btrim("carDescription") <> '';

UPDATE "User"
SET "activeCarId" = "Car"."id"
FROM "Car"
WHERE "Car"."ownerId" = "User"."id";

COMMIT;
