import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Min, MinLength } from 'class-validator';
import type { ReportCategory, ReportStatus, SuggestionAction, SuggestionStatus } from '../../generated/prisma/enums.js';

export class UpdateSettingsDto {
  @IsIn(['MANUAL', 'AUTOMATIC'])
  suggestionMode!: 'MANUAL' | 'AUTOMATIC';

  @IsInt()
  @Min(1)
  suggestionThreshold!: number;

  @IsBoolean()
  reportAutoHide!: boolean;

  @IsInt()
  @Min(1)
  reportAutoHideThreshold!: number;
}

export class CreateSuggestionDto {
  @IsUUID('4')
  questionId!: string;

  @IsIn(['ADD', 'REMOVE', 'NEW_TOPIC'])
  action!: SuggestionAction;

  @IsOptional()
  @IsUUID('4')
  topicId?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  newTopicName?: string;

  @IsOptional()
  @IsUUID('4')
  newTopicParentId?: string | null;
}

export class CreateReportDto {
  @IsUUID('4')
  questionId!: string;

  @IsIn(['WRONG_ANSWER', 'TEXT_ERROR', 'MISSING_IMAGE', 'ANNULLED_OR_OUTDATED', 'WRONG_TOPIC', 'OTHER'])
  category!: ReportCategory;

  @IsString()
  @MinLength(3)
  message!: string;
}

export class UpdateReportDto {
  @IsIn(['NEW', 'IN_REVIEW', 'FIXED', 'DISMISSED'])
  status!: ReportStatus;

  @IsOptional()
  @IsString()
  internalNote?: string;

  @IsOptional()
  @IsBoolean()
  restoreQuestion?: boolean;
}

export interface ModerationSettingsDto {
  suggestionMode: 'MANUAL' | 'AUTOMATIC';
  suggestionThreshold: number;
  reportAutoHide: boolean;
  reportAutoHideThreshold: number;
}

export interface TopicSuggestionViewDto {
  id: string;
  questionId: string;
  questionPreview: string;
  userId: string;
  action: SuggestionAction;
  topicId: string | null;
  topicName: string | null;
  newTopicName: string | null;
  newTopicParentName: string | null;
  status: SuggestionStatus;
  decidedById: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface QuestionReportViewDto {
  id: string;
  questionId: string;
  questionPreview: string;
  questionStatus: string;
  userId: string;
  category: ReportCategory;
  message: string;
  status: ReportStatus;
  internalNote: string | null;
  resolvedById: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface PendingCountsDto {
  batches: number;
  suggestions: number;
  reports: number;
}
