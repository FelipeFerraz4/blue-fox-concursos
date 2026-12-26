export type ImportExamType = 'MULTIPLA_ESCOLHA' | 'CERTO_ERRADO';
export type ImportAnswerKeyType = 'PRELIMINAR' | 'DEFINITIVO';
export type ImportConfidence = 'alta' | 'media' | 'baixa';
export type ImportSphere = 'FEDERAL' | 'ESTADUAL' | 'MUNICIPAL' | 'ESTATAL';

export interface ImportExamV1 {
  banca: string;
  orgao: string;
  /** Escolhidos na conferência do site (etapa 2): usam esse cadastro em vez de casar pelo texto */
  bancaId?: string | null;
  orgaoId?: string | null;
  /** Esfera do órgão, usada só quando o órgão ainda não está cadastrado (padrão: FEDERAL) */
  esfera?: ImportSphere | null;
  concurso: string;
  ano: number;
  data?: string | null;
  numeroProva: string;
  cargo: string;
  enfase?: string | null;
  /** Ausente = deduzido das questões (todas sem alternativas → CERTO_ERRADO) */
  tipo: ImportExamType;
  duracaoMin?: number | null;
  gabaritoTipo: ImportAnswerKeyType;
  /**
   * Versões da prova quando parte dela muda conforme a escolha do candidato (ex.: ["Inglês", "Espanhol"]).
   * Ausente = deduzido dos `versao` das questões, na ordem em que aparecem.
   */
  versoes?: string[] | null;
}

export interface ImportBaseTextV1 {
  ref: string;
  titulo?: string | null;
  conteudo: string;
  temImagem?: boolean;
  paginaPdf?: number | null;
}

export interface ImportTopicRefV1 {
  caminho: string;
  /** Ausente = o primeiro tema da questão é o principal */
  principal: boolean;
}

export interface ImportQuestionV1 {
  numero: number;
  /** Versão a que a questão pertence (uma das `prova.versoes`); ausente = comum a todas */
  versao?: string | null;
  secao?: string | null;
  textoBase?: string | null;
  enunciado: string;
  alternativas: Record<string, string> | null;
  gabarito: string | null;
  /** Ausente = false */
  anulada: boolean;
  temImagem?: boolean;
  paginaPdf?: number | null;
  temas: ImportTopicRefV1[];
  confianca?: ImportConfidence;
  observacoes?: string | null;
}

export interface ImportPayloadV1 {
  /** Opcional no arquivo; o normalizador preenche */
  formato: 'blue-fox-concursos/v1';
  prova: ImportExamV1;
  textosBase?: ImportBaseTextV1[];
  questoes: ImportQuestionV1[];
}

/** Versão normalizada da questão ('' = comum a todas as versões) */
export function questionVariant(q: Partial<Pick<ImportQuestionV1, 'versao'>>): string {
  return typeof q.versao === 'string' ? q.versao.trim() : '';
}

/** "6" ou "6 (Espanhol)", para mensagens */
export function questionLabel(q: Partial<Pick<ImportQuestionV1, 'numero' | 'versao'>>): string {
  const number = typeof q.numero === 'number' ? String(q.numero) : '?';
  const variant = questionVariant(q);
  return variant ? `${number} (${variant})` : number;
}

/** Chave única da questão dentro da prova: número + versão */
export function questionKey(number: number, variant: string): string {
  return `${number}|${variant}`;
}

/**
 * Separa "Nome completo (SIGLA)" em nome e sigla. Sem parênteses no fim, o texto é o nome e a sigla.
 * Ex.: "Corpo de Bombeiros Militar de Pernambuco (CBMPE)" → { name: "Corpo de …", acronym: "CBMPE" }.
 */
export function splitNameAcronym(text: string): { name: string; acronym: string } {
  const clean = text.trim();
  const match = /^(.+?)\s*\(([^()]+)\)$/.exec(clean);
  if (match && match[1].trim() && match[2].trim()) {
    return { name: match[1].trim(), acronym: match[2].trim() };
  }
  return { name: clean, acronym: clean };
}

/**
 * Correções da conferência (etapa 2 da tela de importação), aplicadas por cima do arquivo.
 * Campo ausente = mantém o do arquivo. Nomes em inglês porque vêm da API, não do arquivo.
 */
export interface ImportExamOverrides {
  boardId?: string | null;
  boardName?: string;
  boardAcronym?: string;
  agencyId?: string | null;
  agencyName?: string;
  agencyAcronym?: string;
  agencySphere?: 'FEDERAL' | 'STATE' | 'MUNICIPAL' | 'STATE_COMPANY';
  contestName?: string;
  year?: number;
  date?: string | null;
  positionName?: string;
  specialty?: string | null;
  code?: string;
  durationMin?: number | null;
  questionType?: 'MULTIPLE_CHOICE' | 'TRUE_FALSE';
  answerKeyStatus?: 'PRELIMINARY' | 'FINAL';
}

/** Junta nome e sigla de volta em "Nome (SIGLA)" (o inverso de `splitNameAcronym`) */
export function joinNameAcronym(name: string, acronym: string): string {
  const n = name.trim();
  const a = acronym.trim();
  if (!a || a.toLowerCase() === n.toLowerCase()) return n || a;
  if (!n) return a;
  return `${n} (${a})`;
}

const SPHERE_TO_IMPORT: Record<NonNullable<ImportExamOverrides['agencySphere']>, ImportSphere> = {
  FEDERAL: 'FEDERAL',
  STATE: 'ESTADUAL',
  MUNICIPAL: 'MUNICIPAL',
  STATE_COMPANY: 'ESTATAL',
};

/** Aplica as correções da conferência no `prova` do payload (muda o próprio objeto) */
export function applyExamOverrides(payload: ImportPayloadV1, o: ImportExamOverrides | undefined): void {
  const p = payload?.prova;
  if (!o || !p || typeof p !== 'object') return;
  if (o.boardId !== undefined) p.bancaId = o.boardId || null;
  if (o.boardName !== undefined || o.boardAcronym !== undefined) {
    const current = splitNameAcronym(p.banca ?? '');
    p.banca = joinNameAcronym(o.boardName ?? current.name, o.boardAcronym ?? current.acronym);
  }
  if (o.agencyId !== undefined) p.orgaoId = o.agencyId || null;
  if (o.agencyName !== undefined || o.agencyAcronym !== undefined) {
    const current = splitNameAcronym(p.orgao ?? '');
    p.orgao = joinNameAcronym(o.agencyName ?? current.name, o.agencyAcronym ?? current.acronym);
  }
  if (o.agencySphere !== undefined) p.esfera = SPHERE_TO_IMPORT[o.agencySphere];
  if (o.contestName !== undefined) p.concurso = o.contestName;
  if (o.year !== undefined) p.ano = o.year;
  if (o.date !== undefined) p.data = o.date || null;
  if (o.positionName !== undefined) p.cargo = o.positionName;
  if (o.specialty !== undefined) p.enfase = o.specialty?.trim() ? o.specialty : null;
  if (o.code !== undefined) p.numeroProva = o.code;
  if (o.durationMin !== undefined) p.duracaoMin = o.durationMin;
  if (o.questionType !== undefined) p.tipo = o.questionType === 'TRUE_FALSE' ? 'CERTO_ERRADO' : 'MULTIPLA_ESCOLHA';
  if (o.answerKeyStatus !== undefined) p.gabaritoTipo = o.answerKeyStatus === 'FINAL' ? 'DEFINITIVO' : 'PRELIMINAR';
}
