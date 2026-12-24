// Árvore de exemplo para os testes (não é usada pelo app).
import { Topic } from './topic.model';

export function topic(id: string, name: string, parentId: string | null, path: string, extra: Partial<Topic> = {}): Topic {
  return {
    id, name, slug: path.split('/').pop() ?? '', parentId, path, depth: path.split('/').length - 1, order: 0,
    archivedAt: null, childCount: 0, questionCount: 0, branchQuestionCount: 0, ...extra,
  };
}

export const TREE: Topic[] = [
  topic('ti', 'Tecnologia da Informação', null, 'ti', { childCount: 2 }),
  topic('bd', 'Banco de Dados', 'ti', 'ti/bd', { childCount: 1, branchQuestionCount: 3 }),
  topic('sql', 'SQL', 'bd', 'ti/bd/sql', { branchQuestionCount: 3 }),
  topic('old', 'Assunto antigo', 'ti', 'ti/old', { archivedAt: '2026-01-01T00:00:00Z', childCount: 1 }),
  topic('under', 'Debaixo do antigo', 'old', 'ti/old/under'),
];
