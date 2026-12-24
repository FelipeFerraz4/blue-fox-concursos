import { ArrayMinSize, IsArray, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import type { AnswerKeyStatus, ImportBatchStatus, QuestionType } from '../../generated/prisma/enums.js';

export class ImportPartsDto {
  @IsArray()
  @ArrayMinSize(1)
  parts!: unknown[];
}

export class RejectBatchDto {
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ReviewBatchQuestionDto {
  @IsIn(['APPROVED', 'REJECTED'])
  decision!: 'APPROVED' | 'REJECTED';
}

export class AttachQuestionImageDto {
  @IsUUID()
  mediaId!: string;

  @IsIn(['statement', 'baseText'])
  target!: 'statement' | 'baseText';

  @IsOptional()
  @IsString()
  caption?: string;
}

export interface PreviewExamSummaryDto {
  matchedExamId: string | null;
  boardName: string;
  agencyName: string;
  contestName: string;
  year: number;
  positionName: string;
  specialty: string | null;
  code: string;
  date: string | null;
  questionType: QuestionType;
  answerKeyStatus: AnswerKeyStatus;
  /** Versões declaradas no arquivo (ex.: ["Inglês", "Espanhol"]); vazio = prova única */
  variants: string[];
  willCreate: {
    board: boolean;
    agency: boolean;
    contest: boolean;
    position: boolean;
    exam: boolean;
  };
}

export interface PreviewTopicMatchDto {
  path: string;
  matchedTopicId: string | null;
  isNew: boolean;
}

export interface AnswerKeyDiffDto {
  questionId: string;
  number: number;
  variant: string | null;
  previousAnswer: string | null;
  newAnswer: string | null;
  previousAnnulled: boolean;
  newAnnulled: boolean;
}

export interface PreviewQuestionDto {
  number: number;
  /** Versão da questão (ex.: "Espanhol"); null = comum */
  variant: string | null;
  statementPreview: string;
  type: QuestionType;
  answer: string | null;
  annulled: boolean;
  needsImage: boolean;
  pdfPage: number | null;
  confidence: string;
  notes: string | null;
  duplicateQuestionId: string | null;
  action: 'create' | 'link' | 'update' | 'unchanged';
}

export interface ImportPreviewDto {
  valid: boolean;
  errors: string[];
  warnings: string[];
  exam: PreviewExamSummaryDto | null;
  isAnswerKeyUpdate: boolean;
  answerKeyDiffs: AnswerKeyDiffDto[];
  topics: PreviewTopicMatchDto[];
  questions: PreviewQuestionDto[];
  summary: {
    total: number;
    newCount: number;
    linkedCount: number;
    updatedCount: number;
    unchangedCount: number;
    needsImageCount: number;
    lowConfidenceCount: number;
    newTopicsCount: number;
  };
}

export interface ImportBatchSummaryDto {
  id: string;
  status: ImportBatchStatus;
  answerKeyStatus: AnswerKeyStatus;
  totalQuestions: number;
  createdCount: number;
  linkedCount: number;
  updatedCount: number;
  pendingImagesCount: number;
  submittedById: string;
  approvedById: string | null;
  approvedAt: string | null;
  notes: string | null;
  createdAt: string;
  exam: {
    id: string;
    code: string | null;
    label: string;
    answerKeyStatus: AnswerKeyStatus;
  };
}

export interface BatchQuestionViewDto {
  id: string;
  number: number | null;
  variant: string | null;
  section: string | null;
  type: QuestionType;
  status: string;
  statement: string;
  baseText: { id: string; title: string | null; content: string; needsImage: boolean; pdfPage: number | null } | null;
  alternatives: { letter: string; text: string }[];
  answer: string | null;
  annulled: boolean;
  needsImage: boolean;
  pdfPage: number | null;
  importConfidence: string | null;
  importNotes: string | null;
  topics: { id: string; label: string; isPrimary: boolean }[];
}

export interface ImportBatchDetailDto extends ImportBatchSummaryDto {
  questions: BatchQuestionViewDto[];
}

export interface ExistingExamItemDto {
  id: string;
  board: string;
  agency: string;
  contest: string;
  year: number;
  code: string | null;
  specialty: string | null;
  answerKeyStatus: AnswerKeyStatus;
  questionCount: number;
  variants: string[];
  hasPendingBatch: boolean;
}
