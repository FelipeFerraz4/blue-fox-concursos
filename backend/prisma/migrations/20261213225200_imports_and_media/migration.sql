-- CreateEnum
CREATE TYPE "ImportBatchStatus" AS ENUM ('PENDING', 'APPROVED', 'PARTIAL', 'REJECTED');

-- AlterTable
ALTER TABLE "base_texts" ADD COLUMN     "needsImage" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pdfPage" INTEGER;

-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "importConfidence" TEXT,
ADD COLUMN     "importNotes" TEXT,
ADD COLUMN     "needsImage" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pdfPage" INTEGER;

-- CreateTable
CREATE TABLE "import_batches" (
    "id" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "status" "ImportBatchStatus" NOT NULL DEFAULT 'PENDING',
    "answerKeyStatus" "AnswerKeyStatus" NOT NULL,
    "totalQuestions" INTEGER NOT NULL,
    "createdCount" INTEGER NOT NULL,
    "linkedCount" INTEGER NOT NULL,
    "updatedCount" INTEGER NOT NULL DEFAULT 0,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rawPayload" JSONB NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "import_batches_examId_idx" ON "import_batches"("examId");

-- CreateIndex
CREATE INDEX "import_batches_submittedById_idx" ON "import_batches"("submittedById");

-- CreateIndex
CREATE INDEX "import_batches_status_idx" ON "import_batches"("status");

-- CreateIndex
CREATE INDEX "questions_batchId_idx" ON "questions"("batchId");

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_examId_fkey" FOREIGN KEY ("examId") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
