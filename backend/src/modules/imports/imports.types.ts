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
