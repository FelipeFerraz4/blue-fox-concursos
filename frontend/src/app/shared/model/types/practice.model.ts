import type { AnswerKeyStatus, QuestionType } from './import.model';

export type PracticeMode = 'EXAM' | 'CUSTOM';
export type CorrectionMode = 'IMMEDIATE' | 'END';
export type PracticeStatus = 'IN_PROGRESS' | 'FINISHED';
export type PracticeSituation = 'ALL' | 'UNSEEN' | 'WRONG';

export interface CustomPracticeFilters {
  topicIds?: string[];
  boardIds?: string[];
  agencyIds?: string[];
  years?: number[];
  type?: QuestionType;
  situation?: PracticeSituation;
}

export interface PracticeExamOption {
  id: string;
  label: string;
  questionType: QuestionType;
  durationMin: number | null;
  answerKeyStatus: AnswerKeyStatus;
  questionCount: number;
  /** Versões da prova (ex.: ["Espanhol", "Inglês"]); vazio = prova única */
  variants: string[];
}

export interface PracticeOptions {
  exams: PracticeExamOption[];
  boards: { id: string; acronym: string; name: string }[];
  agencies: { id: string; acronym: string | null; name: string }[];
  years: number[];
}

export interface PracticeQuestionItem {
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
  revealed: boolean;
  answer: string | null;
  isCorrect: boolean | null;
  explanation: string | null;
  primaryTopic: { id: string; name: string; rootName: string } | null;
}

export interface TopicPerformance {
  topicId: string | null;
  topicName: string;
  rootName: string;
  total: number;
  correct: number;
  wrong: number;
  blank: number;
  accuracyPct: number;
}

export interface PracticeSummary {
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

export interface PracticeDetail extends PracticeSummary {
  totalTimeSec: number;
  questions: PracticeQuestionItem[];
  topicBreakdown: TopicPerformance[];
}

export interface CreatePracticeRequest {
  mode: PracticeMode;
  examId?: string;
  /** Versão escolhida (obrigatória quando a prova tem versões) */
  examVariant?: string;
  filters?: CustomPracticeFilters;
  limit?: number;
  correctionMode?: CorrectionMode;
  trueFalsePenalty?: boolean;
  durationMin?: number | null;
}
