/** Tema da árvore (espelho de /api/topics). A árvore é montada no front pelo parentId. */
export interface Topic {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  path: string;
  depth: number;
  order: number;
  archivedAt: string | null;
  childCount: number;
  /** Questões ligadas direto a este tema. */
  questionCount: number;
  /** Questões distintas (não arquivadas) no ramo inteiro. */
  branchQuestionCount: number;
}
