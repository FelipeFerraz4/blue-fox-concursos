import type { QuestionType } from '../generated/prisma/enums.js';

/** Bancas comuns, só para o cadastro não começar vazio. Todas editáveis/arquiváveis como qualquer outra. */
export const SEED_BOARDS: { acronym: string; name: string; defaultQuestionType: QuestionType }[] = [
  { acronym: 'Cebraspe', name: 'Centro Brasileiro de Pesquisa em Avaliação e Seleção e de Promoção de Eventos', defaultQuestionType: 'TRUE_FALSE' },
  { acronym: 'Cesgranrio', name: 'Fundação Cesgranrio', defaultQuestionType: 'MULTIPLE_CHOICE' },
  { acronym: 'FCC', name: 'Fundação Carlos Chagas', defaultQuestionType: 'MULTIPLE_CHOICE' },
  { acronym: 'FGV', name: 'Fundação Getulio Vargas', defaultQuestionType: 'MULTIPLE_CHOICE' },
  { acronym: 'Quadrix', name: 'Instituto Quadrix', defaultQuestionType: 'MULTIPLE_CHOICE' },
  { acronym: 'Vunesp', name: 'Fundação para o Vestibular da Universidade Estadual Paulista', defaultQuestionType: 'MULTIPLE_CHOICE' },
];
