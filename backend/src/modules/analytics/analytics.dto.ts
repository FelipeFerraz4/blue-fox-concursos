import type { QuestionStatus, QuestionType } from '../../generated/prisma/enums.js';

export interface TopicStatNodeDto {
  id: string;
  name: string;
  parentId: string | null;
  depth: number;
  answered: number;
  correct: number;
  wrong: number;
  accuracyPct: number;
}

export interface DimensionStatDto {
  label: string;
  answered: number;
  correct: number;
  accuracyPct: number;
}

export interface WeeklyStatDto {
  week: string;
  answered: number;
  correct: number;
  accuracyPct: number;
}

export interface UserAnalyticsDto {
  summary: {
    finishedExams: number;
    totalAnswered: number;
    totalCorrect: number;
    accuracyPct: number;
    dueReviewsCount: number;
  };
  byTopic: TopicStatNodeDto[];
  byBoard: DimensionStatDto[];
  byType: { type: QuestionType; label: string; answered: number; correct: number; accuracyPct: number }[];
  weeklyEvolution: WeeklyStatDto[];
  weakestTopics: TopicStatNodeDto[];
  unstudiedTopics: { id: string; name: string; path: string }[];
}

export interface DueReviewsDto {
  count: number;
  questionIds: string[];
}

export interface AdminDashboardDto {
  questionsByStatus: { status: QuestionStatus; count: number }[];
  questionsByBoard: { board: string; count: number }[];
  lowCoverageTopics: { id: string; name: string; path: string; questionCount: number }[];
  pendingBatches: number;
  pendingReports: number;
  pendingSuggestions: number;
  autoApprovedSuggestions: number;
}
