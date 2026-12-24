-- Versões da prova (língua estrangeira): as questões existentes ficam comuns (variant vazio).

-- DropIndex
DROP INDEX "exam_questions_examId_number_key";

-- AlterTable
ALTER TABLE "exam_questions" ADD COLUMN     "variant" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "practice_exams" ADD COLUMN     "examVariant" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "exam_questions_examId_number_variant_key" ON "exam_questions"("examId", "number", "variant");

