import { AnswerKeyStatus, Dependents, EducationLevel, GovernmentSphere, Position, QuestionType } from '../../../shared/model/types/catalog.model';

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: 'Múltipla escolha',
  TRUE_FALSE: 'Certo ou errado',
};

export const SPHERE_LABEL: Record<GovernmentSphere, string> = {
  FEDERAL: 'Federal',
  STATE: 'Estadual',
  MUNICIPAL: 'Municipal',
  STATE_COMPANY: 'Estatal',
};

export const LEVEL_LABEL: Record<EducationLevel, string> = {
  ELEMENTARY: 'Fundamental',
  HIGH_SCHOOL: 'Médio',
  TECHNICAL: 'Técnico',
  HIGHER: 'Superior',
};

export const ANSWER_KEY_LABEL: Record<AnswerKeyStatus, string> = {
  PRELIMINARY: 'Gabarito preliminar',
  FINAL: 'Gabarito definitivo',
};

/** "Analista · Ênfase 4" */
export function positionLabel(p: Pick<Position, 'name' | 'specialty'>): string {
  return p.specialty ? `${p.name} · ${p.specialty}` : p.name;
}

const DEPENDENT_NAMES: Record<keyof Dependents, [string, string]> = {
  contests: ['concurso', 'concursos'],
  positions: ['cargo', 'cargos'],
  exams: ['prova', 'provas'],
  questions: ['questão', 'questões'],
  topics: ['subtema', 'subtemas'],
};

/** { contests: 2, exams: 1 } → "2 concursos e 1 prova" */
export function dependentsText(dependents: Dependents): string {
  const parts = (Object.entries(dependents) as [keyof Dependents, number][])
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${DEPENDENT_NAMES[k][n === 1 ? 0 : 1]}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : (parts[0] ?? '');
}

/** "15/03/2025" a partir de "2025-03-15" (sem passar por Date, para não cair no fuso). */
export function formatDateOnly(value: string): string {
  const [y, m, d] = value.split('-');
  return `${d}/${m}/${y}`;
}

/** Busca sem acento e sem diferenciar maiúsculas. */
export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
