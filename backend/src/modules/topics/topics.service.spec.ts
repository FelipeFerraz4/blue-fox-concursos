import type { PrismaService } from '../../prisma/prisma.service.js';
import { inBranch, slugify } from './topic-path.js';
import { TopicsService } from './topics.service.js';

const NOW = new Date('2026-12-08T10:00:00Z');

async function errorBody(promise: Promise<unknown>): Promise<Record<string, unknown>> {
  try {
    await promise;
  } catch (err) {
    return (err as { getResponse(): Record<string, unknown> }).getResponse();
  }
  throw new Error('era para falhar');
}

function topic(id: string, path: string, extra: Record<string, unknown> = {}) {
  const slug = path.split('/').pop() ?? path;
  const depth = path.split('/').length - 1;
  return { id, name: slug, slug, path, depth, parentId: null, order: 0, archivedAt: null, createdAt: NOW, updatedAt: NOW, _count: { questions: 0, children: 0 }, ...extra };
}

function setup(rows: ReturnType<typeof topic>[]) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(0),
    topic: {
      count: vi.fn().mockResolvedValue(0),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
    },
    questionTopic: {
      findMany: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
    },
  };
  const prisma = {
    topic: {
      findMany: vi.fn().mockResolvedValue(rows),
      findUnique: vi.fn().mockImplementation(({ where }: { where: { id?: string; path?: string } }) =>
        Promise.resolve(where.id ? (byId.get(where.id) ?? null) : (rows.find((r) => r.path === where.path) ?? null)),
      ),
      count: vi.fn().mockResolvedValue(2),
      create: vi.fn().mockImplementation(({ data }: { data: object }) => Promise.resolve({ ...topic('new', 'x'), ...data })),
      update: vi.fn().mockResolvedValue({}),
      delete: vi.fn().mockResolvedValue({}),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn().mockImplementation((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { prisma, tx, service: new TopicsService(prisma as unknown as PrismaService) };
}

describe('topic-path', () => {
  it('slug sem acento, só [a-z0-9-]', () => {
    expect(slugify('Tecnologia da Informação')).toBe('tecnologia-da-informacao');
    expect(slugify('LEFT JOIN vs. INNER_JOIN / 100%')).toBe('left-join-vs-inner-join-100');
    expect(slugify('***')).toBe('tema');
  });

  it('ramo = o próprio path ou começando com "<path>/" (não pega prefixo de outro slug)', () => {
    expect(inBranch('ti/sql', 'ti/sql')).toBe(true);
    expect(inBranch('ti/sql', 'ti/sql/joins')).toBe(true);
    expect(inBranch('ti/sql', 'ti/sql-server')).toBe(false);
  });
});

describe('TopicsService', () => {
  const ti = topic('ti', 'ti');
  const bd = topic('bd', 'ti/bd', { parentId: 'ti' });
  const sql = topic('sql', 'ti/bd/sql', { parentId: 'bd' });
  const prog = topic('prog', 'ti/prog', { parentId: 'ti' });

  it('cria filho com path, profundidade e ordem de irmão', async () => {
    const { service, prisma } = setup([ti, bd]);
    await service.create({ name: ' Banco   de Dados ', parentId: 'ti' }).catch(() => undefined);
    // "ti/banco-de-dados" está livre; o "bd" do fixture tem outro slug
    expect(prisma.topic.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: 'Banco de Dados', path: 'ti/banco-de-dados', depth: 1, order: 2 }) }),
    );
  });

  it('recusa irmão com o mesmo nome (sem acento/maiúsculas)', async () => {
    const { service } = setup([ti, bd]);
    expect(await errorBody(service.create({ name: 'BD', parentId: 'ti' }))).toMatchObject({ code: 'DUPLICATE' });
  });

  it('não cria debaixo de tema arquivado', async () => {
    const { service } = setup([topic('old', 'old', { archivedAt: NOW })]);
    expect(await errorBody(service.create({ name: 'Novo', parentId: 'old' }))).toMatchObject({ code: 'PARENT_ARCHIVED' });
  });

  it('recusa mover um ramo para dentro dele mesmo', async () => {
    const { service } = setup([ti, bd, sql]);
    expect(await errorBody(service.move('bd', { parentId: 'sql' }))).toMatchObject({ code: 'INVALID_MOVE' });
    expect(await errorBody(service.move('bd', { parentId: 'bd' }))).toMatchObject({ code: 'INVALID_MOVE' });
  });

  it('mover recalcula o path do ramo inteiro e a profundidade', async () => {
    const { service, tx } = setup([ti, bd, sql, prog]);
    await service.move('sql', { parentId: 'prog' });
    // descendentes: troca o prefixo "ti/bd/sql" por "ti/prog/sql" (delta de profundidade 0)
    const [, ...params] = tx.$executeRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(params).toEqual(['ti/prog/sql', 'ti/bd/sql'.length + 1, 0, 'ti/bd/sql/%']);
    expect(tx.topic.update).toHaveBeenCalledWith({ where: { id: 'sql' }, data: { path: 'ti/prog/sql', depth: 2 } });
    expect(tx.topic.update).toHaveBeenCalledWith({ where: { id: 'sql' }, data: { parentId: 'prog', order: 0 } });
  });

  it('mover para a raiz', async () => {
    const { service, tx } = setup([ti, bd, sql]);
    await service.move('sql', { parentId: null });
    expect(tx.topic.update).toHaveBeenCalledWith({ where: { id: 'sql' }, data: { path: 'sql', depth: 0 } });
  });

  it('renomear muda o slug e o path do ramo', async () => {
    const { service, tx } = setup([ti, bd, sql]);
    await service.rename('bd', { name: 'Bancos de Dados' });
    expect(tx.topic.update).toHaveBeenCalledWith({ where: { id: 'bd' }, data: { path: 'ti/bancos-de-dados', depth: 1 } });
  });

  it('mesclar: vínculo repetido some e o destino herda o "principal"; filhos vão para o destino', async () => {
    const { service, prisma, tx } = setup([ti, bd, sql, prog]);
    prisma.topic.findMany.mockImplementation(({ where }: { where?: { parentId?: string } } = {}) =>
      Promise.resolve(where?.parentId === 'bd' ? [sql] : [ti, bd, sql, prog]),
    );
    tx.questionTopic.findMany
      .mockResolvedValueOnce([
        { questionId: 'q1', topicId: 'bd', isPrimary: true },
        { questionId: 'q2', topicId: 'bd', isPrimary: false },
      ])
      .mockResolvedValueOnce([{ questionId: 'q1' }]);
    await service.merge('bd', { targetId: 'prog' });
    expect(tx.topic.update).toHaveBeenCalledWith({ where: { id: 'sql' }, data: { path: 'ti/prog/sql', depth: 2 } });
    expect(tx.questionTopic.update).toHaveBeenCalledWith({
      where: { questionId_topicId: { questionId: 'q1', topicId: 'prog' } },
      data: { isPrimary: true },
    });
    expect(tx.questionTopic.delete).toHaveBeenCalledWith({ where: { questionId_topicId: { questionId: 'q1', topicId: 'bd' } } });
    expect(tx.questionTopic.update).toHaveBeenCalledWith({
      where: { questionId_topicId: { questionId: 'q2', topicId: 'bd' } },
      data: { topicId: 'prog' },
    });
    expect(tx.topic.delete).toHaveBeenCalledWith({ where: { id: 'bd' } });
  });

  it('não mescla no próprio ramo', async () => {
    const { service } = setup([ti, bd, sql]);
    expect(await errorBody(service.merge('bd', { targetId: 'sql' }))).toMatchObject({ code: 'INVALID_MERGE' });
  });

  it('não exclui tema com filhos ou questões', async () => {
    const { service } = setup([topic('t', 't', { _count: { questions: 3, children: 1 } })]);
    expect(await errorBody(service.remove('t'))).toMatchObject({ code: 'HAS_DEPENDENTS', dependents: { topics: 1, questions: 3 } });
  });
});
