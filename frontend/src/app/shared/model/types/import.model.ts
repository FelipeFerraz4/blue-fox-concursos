import type { GovernmentSphere } from './catalog.model';

export type AnswerKeyStatus = 'PRELIMINARY' | 'FINAL';
export type ImportBatchStatus = 'PENDING' | 'APPROVED' | 'PARTIAL' | 'REJECTED';
export type QuestionType = 'MULTIPLE_CHOICE' | 'TRUE_FALSE';

/** Correções da conferência (etapa 2), aplicadas pelo servidor por cima do arquivo */
export interface ImportExamOverrides {
  boardId?: string | null;
  boardName?: string;
  boardAcronym?: string;
  agencyId?: string | null;
  agencyName?: string;
  agencyAcronym?: string;
  agencySphere?: GovernmentSphere;
  contestName?: string;
  year?: number;
  date?: string | null;
  positionName?: string;
  specialty?: string | null;
  code?: string;
  durationMin?: number | null;
  questionType?: QuestionType;
  answerKeyStatus?: AnswerKeyStatus;
}

export interface PreviewExamSummary {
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
  /** Versões do arquivo (ex.: ["Inglês", "Espanhol"]); vazio = prova única */
  variants: string[];
  /** Banca encontrada (id) ou proposta para cadastro (id null) */
  board: { id: string | null; name: string; acronym: string };
  agency: { id: string | null; name: string; acronym: string; sphere: GovernmentSphere };
  /** A esfera veio do arquivo ou da conferência (false = padrão federal) */
  sphereInformed: boolean;
  durationMin: number | null;
  /** Campos deduzidos pelo sistema: 'tipo', 'ano', 'versoes' */
  deduced: string[];
  willCreate: {
    board: boolean;
    agency: boolean;
    contest: boolean;
    position: boolean;
    exam: boolean;
  };
}

export interface PreviewTopicMatch {
  path: string;
  matchedTopicId: string | null;
  isNew: boolean;
}

export interface AnswerKeyDiff {
  questionId: string;
  number: number;
  variant: string | null;
  previousAnswer: string | null;
  newAnswer: string | null;
  previousAnnulled: boolean;
  newAnnulled: boolean;
}

export interface PreviewQuestion {
  number: number;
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

export interface ImportPreview {
  valid: boolean;
  errors: string[];
  warnings: string[];
  exam: PreviewExamSummary | null;
  isAnswerKeyUpdate: boolean;
  answerKeyDiffs: AnswerKeyDiff[];
  topics: PreviewTopicMatch[];
  questions: PreviewQuestion[];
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

export interface ImportBatchSummary {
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

export interface BatchQuestionView {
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

export interface ImportBatchDetail extends ImportBatchSummary {
  questions: BatchQuestionView[];
}

export interface ExistingExamItem {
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

export interface MediaAsset {
  id: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}
