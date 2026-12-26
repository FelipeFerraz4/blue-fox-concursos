import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { AnswerKeyStatus, GovernmentSphere, ImportBatchStatus, QuestionType } from '../../generated/prisma/enums.js';

/** Correções da conferência (etapa 2): campo ausente = mantém o do arquivo; null limpa (id, data, ênfase, duração) */
export class ImportExamOverridesDto {
  @IsOptional()
  @IsUUID()
  boardId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  boardName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  boardAcronym?: string;

  @IsOptional()
  @IsUUID()
  agencyId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  agencyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  agencyAcronym?: string;

  @IsOptional()
  @IsIn(['FEDERAL', 'STATE', 'MUNICIPAL', 'STATE_COMPANY'])
  agencySphere?: GovernmentSphere;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  contestName?: string;

  @IsOptional()
  @IsInt()
  @Min(1950)
  @Max(2100)
  year?: number;

  @ValidateIf((_, v) => v !== undefined && v !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  positionName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  specialty?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @ValidateIf((_, v) => v !== undefined && v !== null)
  @IsInt()
  @Min(1)
  durationMin?: number | null;

  @IsOptional()
  @IsIn(['MULTIPLE_CHOICE', 'TRUE_FALSE'])
  questionType?: QuestionType;

  @IsOptional()
  @IsIn(['PRELIMINARY', 'FINAL'])
  answerKeyStatus?: AnswerKeyStatus;
}

export class ImportPartsDto {
  @IsArray()
  @ArrayMinSize(1)
  parts!: unknown[];

  @IsOptional()
  @ValidateNested()
  @Type(() => ImportExamOverridesDto)
  exam?: ImportExamOverridesDto;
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
  /** Banca encontrada (id) ou proposta para cadastro (id null), já separada em nome e sigla */
  board: { id: string | null; name: string; acronym: string };
  /** Órgão encontrado (id) ou proposto (id null); `sphere` é a do cadastro ou a que será usada */
  agency: { id: string | null; name: string; acronym: string; sphere: GovernmentSphere };
  /** A esfera veio do arquivo ou da conferência (false = padrão federal) */
  sphereInformed: boolean;
  durationMin: number | null;
  /** Campos da prova deduzidos pelo sistema (tipo, ano, versoes) */
  deduced: string[];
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
