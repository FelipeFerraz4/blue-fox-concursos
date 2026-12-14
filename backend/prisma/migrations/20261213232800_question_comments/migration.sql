-- CreateTable
CREATE TABLE "question_comments" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "authorCode" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "isOfficialExplanation" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "question_comments_questionId_createdAt_idx" ON "question_comments"("questionId", "createdAt");

-- AddForeignKey
ALTER TABLE "question_comments" ADD CONSTRAINT "question_comments_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
