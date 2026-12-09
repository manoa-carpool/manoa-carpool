CREATE TABLE "SemesterPrize" (
    "id" SERIAL NOT NULL,
    "semester" TEXT NOT NULL,
    "place" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    CONSTRAINT "SemesterPrize_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SemesterPrize_semester_place_key" ON "SemesterPrize"("semester", "place");

CREATE TABLE "SemesterWinner" (
    "id" SERIAL NOT NULL,
    "semester" TEXT NOT NULL,
    "place" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "SemesterWinner_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SemesterWinner_semester_place_key" ON "SemesterWinner"("semester", "place");
