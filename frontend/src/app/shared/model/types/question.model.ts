import { QuestionType } from './catalog.model';

export type QuestionStatus = 'PENDING' | 'APPROVED' | 'HIDDEN' | 'ARCHIVED';

export interface ExamLink {
  examId: string;
  number: number;
  section: string | null;
  /** Versão da prova (ex.: "Inglês"); null = comum a todas */
  variant: string | null;
  label: string;
}

export interface QuestionSummary {
  id: string;
  type: QuestionType;
  status: QuestionStatus;
  annulled: boolean;
  answer: string | null;
  preview: string;
  primaryTopic: { id: string; label: string } | null;
  topicCount: number;
  exams: ExamLink[];
  hasBaseText: boolean;
  updatedAt: string;
}

export interface QuestionPage {
  items: QuestionSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Question {
  id: string;
  type: QuestionType;
  status: QuestionStatus;
  statement: string;
  baseText: { id: string; title: string | null; content: string; source: string | null; questionCount: number } | null;
  alternatives: { letter: string; text: string }[];
  answer: string | null;
  annulled: boolean;
  explanation: string | null;
  topics: { topicId: string; isPrimary: boolean; label: string; archived: boolean }[];
  exams: ExamLink[];
  createdAt: string;
  updatedAt: string;
}

export interface QuestionPayload {
  type: QuestionType;
  statement: string;
  baseText: { title: string | null; content: string; source: string | null } | null;
  alternatives: { letter: string; text: string }[];
  answer: string | null;
  annulled: boolean;
  explanation: string | null;
  topics: { topicId: string; isPrimary: boolean }[];
  exams: { examId: string; number: number; section: string | null; variant: string | null }[];
}

export interface QuestionFilters {
  search: string;
  topicId: string;
  examId: string;
  status: QuestionStatus | '';
  type: QuestionType | '';
  page: number;
}
