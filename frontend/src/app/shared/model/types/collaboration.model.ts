export type SuggestionAction = 'ADD' | 'REMOVE' | 'NEW_TOPIC';
export type SuggestionStatus = 'PENDING' | 'APPROVED' | 'AUTO_APPROVED' | 'REJECTED' | 'UNDONE';
export type ReportCategory =
  | 'WRONG_ANSWER'
  | 'TEXT_ERROR'
  | 'MISSING_IMAGE'
  | 'ANNULLED_OR_OUTDATED'
  | 'WRONG_TOPIC'
  | 'OTHER';
export type ReportStatus = 'NEW' | 'IN_REVIEW' | 'FIXED' | 'DISMISSED';

export interface ModerationSettings {
  suggestionMode: 'MANUAL' | 'AUTOMATIC';
  suggestionThreshold: number;
  reportAutoHide: boolean;
  reportAutoHideThreshold: number;
}

export interface TopicSuggestionView {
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

export interface QuestionReportView {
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

export interface PendingCounts {
  batches: number;
  suggestions: number;
  reports: number;
}

export const REPORT_CATEGORY_LABELS: Record<ReportCategory, string> = {
  WRONG_ANSWER: 'Gabarito errado',
  TEXT_ERROR: 'Erro no texto ou extração',
  MISSING_IMAGE: 'Imagem faltando ou ilegível',
  ANNULLED_OR_OUTDATED: 'Questão anulada ou desatualizada',
  WRONG_TOPIC: 'Tema errado',
  OTHER: 'Outro',
};
