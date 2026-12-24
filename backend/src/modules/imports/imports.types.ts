export type ImportExamType = 'MULTIPLA_ESCOLHA' | 'CERTO_ERRADO';
export type ImportAnswerKeyType = 'PRELIMINAR' | 'DEFINITIVO';
export type ImportConfidence = 'alta' | 'media' | 'baixa';

export interface ImportExamV1 {
  banca: string;
  orgao: string;
  concurso: string;
  ano: number;
  data?: string | null;
  numeroProva: string;
  cargo: string;
  enfase?: string | null;
  tipo: ImportExamType;
  duracaoMin?: number | null;
  gabaritoTipo: ImportAnswerKeyType;
  /** Versões da prova quando parte dela muda conforme a escolha do candidato (ex.: ["Inglês", "Espanhol"]) */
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
  anulada: boolean;
  temImagem?: boolean;
  paginaPdf?: number | null;
  temas: ImportTopicRefV1[];
  confianca?: ImportConfidence;
  observacoes?: string | null;
}

export interface ImportPayloadV1 {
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
