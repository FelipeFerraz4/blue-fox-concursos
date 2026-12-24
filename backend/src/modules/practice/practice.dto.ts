import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { AnswerKeyStatus, CorrectionMode, EducationLevel, PracticeMode, PracticeStatus, QuestionType } from '../../generated/prisma/enums.js';

export type PracticeSituation = 'ALL' | 'UNSEEN' | 'WRONG';

export class CustomPracticeFiltersDto {
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  topicIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  boardIds?: string[];

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  agencyIds?: string[];

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  years?: number[];

  @IsOptional()
  @IsIn(['ELEMENTARY', 'HIGH_SCHOOL', 'TECHNICAL', 'HIGHER'])
  educationLevel?: EducationLevel;

  @IsOptional()
  @IsIn(['MULTIPLE_CHOICE', 'TRUE_FALSE'])
  type?: QuestionType;

  @IsOptional()
  @IsIn(['ALL', 'UNSEEN', 'WRONG'])
  situation?: PracticeSituation;
}

export class CreatePracticeDto {
  @IsIn(['EXAM', 'CUSTOM'])
  mode!: PracticeMode;

  @IsOptional()
  @IsUUID('4')
  examId?: string;

  // Versão da prova original (ex.: "Inglês"); obrigatória quando a prova tem versões
  @IsOptional()
  @IsString()
  @MaxLength(60)
  examVariant?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CustomPracticeFiltersDto)
  filters?: CustomPracticeFiltersDto;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @IsIn(['IMMEDIATE', 'END'])
  correctionMode?: CorrectionMode;

  @IsOptional()
  @IsBoolean()
  trueFalsePenalty?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  durationMin?: number | null;
}

export class AnswerPracticeQuestionDto {
  @IsOptional()
  @IsString()
  selectedAnswer?: string | null;

  @IsOptional()
  @IsBoolean()
  flaggedForReview?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  timeSpentSec?: number;
}

export interface PracticeExamOptionDto {
  id: string;
  label: string;
  questionType: QuestionType;
  durationMin: number | null;
  answerKeyStatus: AnswerKeyStatus;
  questionCount: number;
  /** Versões da prova (ex.: ["Espanhol", "Inglês"]); vazio = prova única */
  variants: string[];
}

export interface PracticeOptionsDto {
  exams: PracticeExamOptionDto[];
  boards: { id: string; acronym: string; name: string }[];
  agencies: { id: string; acronym: string | null; name: string }[];
  years: number[];
}

export interface PracticeQuestionItemDto {
  questionId: string;
  order: number;
  examNumber: number | null;
  type: QuestionType;
  statement: string;
  baseText: { id: string; title: string | null; content: string } | null;
  alternatives: { letter: string; text: string }[];
  annulled: boolean;
  selectedAnswer: string | null;
  flaggedForReview: boolean;
  timeSpentSec: number;
  answeredAt: string | null;
  // Preenchidos apenas quando a correção já pode ser revelada (IMMEDIATE após responder, ou FINISHED)
  revealed: boolean;
  answer: string | null;
  isCorrect: boolean | null;
  explanation: string | null;
  primaryTopic: { id: string; name: string; rootName: string } | null;
}

export interface TopicPerformanceDto {
  topicId: string | null;
  topicName: string;
  rootName: string;
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  accuracyPct: number;
}

export interface PracticeSummaryDto {
  id: string;
  mode: PracticeMode;
  status: PracticeStatus;
  correctionMode: CorrectionMode;
  trueFalsePenalty: boolean;
  durationMin: number | null;
  examLabel: string | null;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  annulledCount: number;
  score: number | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface PracticeDetailDto extends PracticeSummaryDto {
  totalTimeSec: number;
  questions: PracticeQuestionItemDto[];
  topicBreakdown: TopicPerformanceDto[];
}
