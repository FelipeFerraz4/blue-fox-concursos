-- CreateEnum
CREATE TYPE "PracticeMode" AS ENUM ('EXAM', 'CUSTOM');

-- CreateEnum
CREATE TYPE "CorrectionMode" AS ENUM ('IMMEDIATE', 'END');

-- CreateEnum
CREATE TYPE "PracticeStatus" AS ENUM ('IN_PROGRESS', 'FINISHED');

-- CreateTable
CREATE TABLE "practice_exams" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mode" "PracticeMode" NOT NULL,
    "examId" TEXT,
    "filters" JSONB,
    "correctionMode" "CorrectionMode" NOT NULL DEFAULT 'END',
    "trueFalsePenalty" BOOLEAN NOT NULL DEFAULT false,
    "durationMin" INTEGER,
    "status" "PracticeStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "score" DOUBLE PRECISION,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "wrongCount" INTEGER NOT NULL DEFAULT 0,
    "blankCount" INTEGER NOT NULL DEFAULT 0,
    "annulledCount" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "practice_exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_questions" (
    "id" TEXT NOT NULL,
    "practiceExamId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "examNumber" INTEGER,
    "selectedAnswer" TEXT,
    "isCorrect" BOOLEAN,
    "flaggedForReview" BOOLEAN NOT NULL DEFAULT false,
    "timeSpentSec" INTEGER NOT NULL DEFAULT 0,
    "answeredAt" TIMESTAMP(3),

    CONSTRAINT "practice_questions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "practice_exams_userId_status_idx" ON "practice_exams"("userId", "status");

-- CreateIndex
CREATE INDEX "practice_exams_examId_idx" ON "practice_exams"("examId");

-- CreateIndex
CREATE INDEX "practice_questions_questionId_idx" ON "practice_questions"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "practice_questions_practiceExamId_order_key" ON "practice_questions"("practiceExamId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "practice_questions_practiceExamId_questionId_key" ON "practice_questions"("practiceExamId", "questionId");

-- AddForeignKey
ALTER TABLE "practice_exams" ADD CONSTRAINT "practice_exams_examId_fkey" FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_questions" ADD CONSTRAINT "practice_questions_practiceExamId_fkey" FOREIGN KEY ("practiceExamId") REFERENCES "practice_exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_questions" ADD CONSTRAINT "practice_questions_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
