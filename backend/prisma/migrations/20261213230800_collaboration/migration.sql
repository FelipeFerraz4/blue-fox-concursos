-- CreateEnum
CREATE TYPE "SuggestionAction" AS ENUM ('ADD', 'REMOVE', 'NEW_TOPIC');

-- CreateEnum
CREATE TYPE "SuggestionStatus" AS ENUM ('PENDING', 'APPROVED', 'AUTO_APPROVED', 'REJECTED', 'UNDONE');

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('WRONG_ANSWER', 'TEXT_ERROR', 'MISSING_IMAGE', 'ANNULLED_OR_OUTDATED', 'WRONG_TOPIC', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('NEW', 'IN_REVIEW', 'FIXED', 'DISMISSED');

-- CreateTable
CREATE TABLE "topic_suggestions" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" "SuggestionAction" NOT NULL,
    "topicId" TEXT,
    "newTopicName" TEXT,
    "newTopicParentId" TEXT,
    "status" "SuggestionStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "topic_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_reports" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "category" "ReportCategory" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'NEW',
    "internalNote" TEXT,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "topic_suggestions_questionId_action_topicId_status_idx" ON "topic_suggestions"("questionId", "action", "topicId", "status");

-- CreateIndex
CREATE INDEX "topic_suggestions_status_idx" ON "topic_suggestions"("status");

-- CreateIndex
CREATE INDEX "topic_suggestions_userId_idx" ON "topic_suggestions"("userId");

-- CreateIndex
CREATE INDEX "question_reports_questionId_status_idx" ON "question_reports"("questionId", "status");

-- CreateIndex
CREATE INDEX "question_reports_userId_idx" ON "question_reports"("userId");

-- CreateIndex
CREATE INDEX "question_reports_status_idx" ON "question_reports"("status");

-- AddForeignKey
ALTER TABLE "topic_suggestions" ADD CONSTRAINT "topic_suggestions_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_suggestions" ADD CONSTRAINT "topic_suggestions_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "topics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "topic_suggestions" ADD CONSTRAINT "topic_suggestions_newTopicParentId_fkey" FOREIGN KEY ("newTopicParentId") REFERENCES "topics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
