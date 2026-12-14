/** Cadastros (espelho dos DTOs de /api/catalog). Datas de prova em YYYY-MM-DD. */
export type QuestionType = 'MULTIPLE_CHOICE' | 'TRUE_FALSE';
export type GovernmentSphere = 'FEDERAL' | 'STATE' | 'MUNICIPAL' | 'STATE_COMPANY';
export type EducationLevel = 'ELEMENTARY' | 'HIGH_SCHOOL' | 'TECHNICAL' | 'HIGHER';
export type AnswerKeyStatus = 'PRELIMINARY' | 'FINAL';

export interface Board {
  id: string;
  name: string;
  acronym: string;
  website: string | null;
  defaultQuestionType: QuestionType;
  archivedAt: string | null;
  contestCount: number;
}

export interface Agency {
  id: string;
  name: string;
  acronym: string | null;
  sphere: GovernmentSphere;
  archivedAt: string | null;
  contestCount: number;
}

export interface Position {
  id: string;
  contestId: string;
  name: string;
  specialty: string | null;
  level: EducationLevel;
  area: string | null;
  archivedAt: string | null;
  examCount: number;
}

export interface Contest {
  id: string;
  agencyId: string;
  boardId: string;
  agency: { id: string; label: string };
  board: { id: string; label: string };
  year: number;
  name: string;
  noticeUrl: string | null;
  archivedAt: string | null;
  positions: Position[];
  examCount: number;
}

export interface Exam {
  id: string;
  positionId: string;
  contestId: string;
  code: string | null;
  date: string;
  questionType: QuestionType;
  durationMin: number | null;
  totalQuestions: number | null;
  answerKeyStatus: AnswerKeyStatus;
  notes: string | null;
  archivedAt: string | null;
  positionLabel: string;
  contestLabel: string;
  boardLabel: string;
  agencyLabel: string;
  questionCount: number;
}

export type BoardPayload = Pick<Board, 'name' | 'acronym' | 'website' | 'defaultQuestionType'>;
export type AgencyPayload = Pick<Agency, 'name' | 'acronym' | 'sphere'>;
export type ContestPayload = Pick<Contest, 'agencyId' | 'boardId' | 'year' | 'name' | 'noticeUrl'>;
export type PositionPayload = Pick<Position, 'name' | 'specialty' | 'level' | 'area'>;
export type ExamPayload = Pick<
  Exam,
  'positionId' | 'code' | 'date' | 'questionType' | 'durationMin' | 'totalQuestions' | 'answerKeyStatus' | 'notes'
>;

/** Corpo do 409 HAS_DEPENDENTS: quantos itens usam o que se tentou excluir. */
export type Dependents = Partial<Record<'contests' | 'positions' | 'exams' | 'questions' | 'topics', number>>;
