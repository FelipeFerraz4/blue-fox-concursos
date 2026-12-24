import type { QuestionType } from './import.model';

export interface TopicStatNode {
  id: string;
  name: string;
  parentId: string | null;
  depth: number;
  answered: number;
  correct: number;
  wrong: number;
  accuracyPct: number;
}

export interface DimensionStat {
  label: string;
  answered: number;
  correct: number;
  accuracyPct: number;
}

export interface WeeklyStat {
  week: string;
  answered: number;
  correct: number;
  accuracyPct: number;
}

export interface UserAnalytics {
  summary: {
    finishedExams: number;
    totalAnswered: number;
    totalCorrect: number;
    accuracyPct: number;
    dueReviewsCount: number;
  };
  byTopic: TopicStatNode[];
  byBoard: DimensionStat[];
  byType: { type: QuestionType; label: string; answered: number; correct: number; accuracyPct: number }[];
  weeklyEvolution: WeeklyStat[];
  weakestTopics: TopicStatNode[];
  unstudiedTopics: { id: string; name: string; path: string }[];
}

export interface DueReviews {
  count: number;
  questionIds: string[];
}

export interface AdminDashboard {
  questionsByStatus: { status: string; count: number }[];
  questionsByBoard: { board: string; count: number }[];
  lowCoverageTopics: { id: string; name: string; path: string; questionCount: number }[];
  pendingBatches: number;
  pendingReports: number;
  pendingSuggestions: number;
  autoApprovedSuggestions: number;
}
