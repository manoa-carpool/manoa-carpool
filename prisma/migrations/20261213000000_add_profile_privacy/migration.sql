-- AlterTable
ALTER TABLE "User"
  ADD COLUMN "avatarPublic" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "homeAreaPublic" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "pronouns" TEXT,
  ADD COLUMN "pronounsPublic" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "hobbies" TEXT,
  ADD COLUMN "hobbiesPublic" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "bio" TEXT,
  ADD COLUMN "bioPublic" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "genderPublic" BOOLEAN NOT NULL DEFAULT false;
