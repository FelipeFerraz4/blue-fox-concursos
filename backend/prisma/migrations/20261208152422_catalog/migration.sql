-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('MULTIPLE_CHOICE', 'TRUE_FALSE');

-- CreateEnum
CREATE TYPE "GovernmentSphere" AS ENUM ('FEDERAL', 'STATE', 'MUNICIPAL', 'STATE_COMPANY');

-- CreateEnum
CREATE TYPE "EducationLevel" AS ENUM ('ELEMENTARY', 'HIGH_SCHOOL', 'TECHNICAL', 'HIGHER');

-- CreateEnum
CREATE TYPE "AnswerKeyStatus" AS ENUM ('PRELIMINARY', 'FINAL');

-- CreateTable
CREATE TABLE "exam_boards" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "acronym" TEXT NOT NULL,
    "website" TEXT,
    "defaultQuestionType" "QuestionType" NOT NULL DEFAULT 'MULTIPLE_CHOICE',
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exam_boards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agencies" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "acronym" TEXT,
    "sphere" "GovernmentSphere" NOT NULL,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contests" (
    "id" TEXT NOT NULL,
    "agencyId" TEXT NOT NULL,
    "boardId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "noticeUrl" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "positions" (
    "id" TEXT NOT NULL,
    "contestId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "specialty" TEXT,
    "level" "EducationLevel" NOT NULL DEFAULT 'HIGHER',
    "area" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exams" (
    "id" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,
    "code" TEXT,
    "date" DATE NOT NULL,
    "questionType" "QuestionType" NOT NULL,
    "durationMin" INTEGER,
    "totalQuestions" INTEGER,
    "answerKeyStatus" "AnswerKeyStatus" NOT NULL DEFAULT 'PRELIMINARY',
    "notes" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exams_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contests_agencyId_idx" ON "contests"("agencyId");

-- CreateIndex
CREATE INDEX "contests_boardId_idx" ON "contests"("boardId");

-- CreateIndex
CREATE INDEX "positions_contestId_idx" ON "positions"("contestId");

-- CreateIndex
CREATE INDEX "exams_positionId_idx" ON "exams"("positionId");

-- AddForeignKey
ALTER TABLE "contests" ADD CONSTRAINT "contests_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "agencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contests" ADD CONSTRAINT "contests_boardId_fkey" FOREIGN KEY ("boardId") REFERENCES "exam_boards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_contestId_fkey" FOREIGN KEY ("contestId") REFERENCES "contests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exams" ADD CONSTRAINT "exams_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "positions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
