import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { BoardsService } from './boards.service.js';
import { ContestsService } from './contests.service.js';
import { ExamsService } from './exams.service.js';

const ID = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-08T10:00:00Z');

/** Captura o corpo do erro HTTP (code, dependents) de uma promise rejeitada. */
async function errorBody(promise: Promise<unknown>): Promise<Record<string, unknown>> {
  try {
    await promise;
  } catch (err) {
    return (err as ConflictException).getResponse() as Record<string, unknown>;
  }
  throw new Error('era para falhar');
}

describe('BoardsService', () => {
  const board = { id: ID, name: 'Fundação Cesgranrio', acronym: 'Cesgranrio', website: null, defaultQuestionType: 'MULTIPLE_CHOICE', archivedAt: null, createdAt: NOW, updatedAt: NOW };

  function setup(contests = 0) {
    const examBoard = {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue({ ...board, _count: { contests } }),
      create: vi.fn().mockImplementation(({ data }: { data: object }) => Promise.resolve({ ...board, ...data, _count: { contests: 0 } })),
      update: vi.fn().mockImplementation(({ data }: { data: object }) => Promise.resolve({ ...board, ...data, _count: { contests } })),
      delete: vi.fn().mockResolvedValue(board),
    };
    return { examBoard, service: new BoardsService({ examBoard } as unknown as PrismaService) };
  }

  it('limpa espaços e recusa sigla repetida sem diferenciar maiúsculas', async () => {
    const { service, examBoard } = setup();
    const created = await service.create({ name: '  Fundação   Getulio Vargas ', acronym: ' FGV ', website: '' });
    expect(created).toMatchObject({ name: 'Fundação Getulio Vargas', acronym: 'FGV', website: null });
    expect(examBoard.findFirst).toHaveBeenCalledWith({ where: { acronym: { equals: 'FGV', mode: 'insensitive' } } });

    examBoard.findFirst.mockResolvedValueOnce(board);
    expect(await errorBody(service.create({ name: 'Outra', acronym: 'cesgranrio' }))).toMatchObject({ code: 'DUPLICATE' });
  });

  it('não exclui banca usada por concursos e devolve as contagens', async () => {
    const { service, examBoard } = setup(2);
    expect(await errorBody(service.remove(ID))).toMatchObject({ code: 'HAS_DEPENDENTS', dependents: { contests: 2 } });
    expect(examBoard.delete).not.toHaveBeenCalled();
  });

  it('exclui banca sem dependentes e arquiva/restaura', async () => {
    const { service, examBoard } = setup(0);
    await service.remove(ID);
    expect(examBoard.delete).toHaveBeenCalledWith({ where: { id: ID } });
    expect((await service.setArchived(ID, true)).archivedAt).not.toBeNull();
    expect((await service.setArchived(ID, false)).archivedAt).toBeNull();
  });

  it('404 para banca inexistente', async () => {
    const { service, examBoard } = setup();
    examBoard.findUnique.mockResolvedValueOnce(null);
    await expect(service.update(ID, { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ContestsService', () => {
  function setup(opts: { agencyArchived?: boolean; boardArchived?: boolean; positions?: number } = {}) {
    const contestRow = {
      id: ID,
      agencyId: 'a1',
      boardId: 'b1',
      year: 2026,
      name: 'PSP 2026',
      noticeUrl: null,
      archivedAt: null,
      agency: { id: 'a1', name: 'Petrobras Transporte S.A.', acronym: 'Transpetro' },
      board: { id: 'b1', acronym: 'Cesgranrio' },
      positions: Array.from({ length: opts.positions ?? 0 }, (_, i) => ({
        id: `p${i}`, contestId: ID, name: 'Analista', specialty: null, level: 'HIGHER', area: null, archivedAt: null, _count: { exams: 1 },
      })),
    };
    const prisma = {
      agency: { findUnique: vi.fn().mockResolvedValue({ id: 'a1', archivedAt: opts.agencyArchived ? NOW : null }) },
      examBoard: { findUnique: vi.fn().mockResolvedValue({ id: 'b1', archivedAt: opts.boardArchived ? NOW : null }) },
      contest: {
        findMany: vi.fn().mockResolvedValue([contestRow]),
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue(contestRow),
        create: vi.fn().mockResolvedValue(contestRow),
        update: vi.fn().mockResolvedValue(contestRow),
        delete: vi.fn().mockResolvedValue(contestRow),
      },
      position: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }: { data: object }) =>
          Promise.resolve({ id: 'pn', archivedAt: null, level: 'HIGHER', area: null, ...data, _count: { exams: 0 } }),
        ),
      },
    };
    return { prisma, service: new ContestsService(prisma as unknown as PrismaService) };
  }
  const dto = { agencyId: 'a1', boardId: 'b1', year: 2026, name: 'PSP 2026' };

  it('não cria concurso em banca ou órgão arquivado', async () => {
    expect(await errorBody(setup({ boardArchived: true }).service.create(dto))).toMatchObject({ code: 'PARENT_ARCHIVED' });
    await expect(setup({ agencyArchived: true }).service.create(dto)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa concurso repetido (mesmo órgão, ano e nome)', async () => {
    const { service, prisma } = setup();
    prisma.contest.findFirst.mockResolvedValueOnce({ id: 'other' });
    expect(await errorBody(service.create(dto))).toMatchObject({ code: 'DUPLICATE' });
  });

  it('lista com rótulos curtos e total de provas dos cargos', async () => {
    const [contest] = await setup({ positions: 2 }).service.list();
    expect(contest).toMatchObject({ agency: { label: 'Transpetro' }, board: { label: 'Cesgranrio' }, examCount: 2 });
  });

  it('não exclui concurso com cargos', async () => {
    expect(await errorBody(setup({ positions: 1 }).service.remove(ID))).toMatchObject({ dependents: { positions: 1 } });
  });

  it('cargo: ênfase vazia vira null e a duplicata considera a ênfase', async () => {
    const { service, prisma } = setup();
    const position = await service.addPosition(ID, { name: 'Analista', specialty: '  ' });
    expect(position.specialty).toBeNull();
    expect(prisma.position.findFirst).toHaveBeenCalledWith({
      where: { contestId: ID, name: { equals: 'Analista', mode: 'insensitive' }, specialty: null },
    });
  });
});

describe('ExamsService', () => {
  function setup(opts: { positionArchived?: boolean; duplicate?: boolean; questions?: number } = {}) {
    const position = {
      id: 'p1',
      archivedAt: opts.positionArchived ? NOW : null,
      contest: { archivedAt: null, board: { defaultQuestionType: 'TRUE_FALSE' } },
    };
    const examRow = (data: Record<string, unknown>) => ({
      id: ID,
      positionId: 'p1',
      code: null,
      date: new Date('2026-08-11T00:00:00Z'),
      questionType: 'TRUE_FALSE',
      durationMin: null,
      totalQuestions: null,
      answerKeyStatus: 'PRELIMINARY',
      notes: null,
      archivedAt: null,
      _count: { questions: opts.questions ?? 0 },
      ...data,
      position: {
        id: 'p1',
        name: 'Analista',
        specialty: 'Infraestrutura',
        archivedAt: null,
        contest: { id: 'c1', name: 'PSP', year: 2026, archivedAt: null, board: { acronym: 'Cebraspe', defaultQuestionType: 'TRUE_FALSE' }, agency: { name: 'Tribunal', acronym: null } },
      },
    });
    const prisma = {
      position: { findUnique: vi.fn().mockResolvedValue(position) },
      exam: {
        findUnique: vi.fn().mockImplementation(() => Promise.resolve(examRow({}))),
        delete: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(opts.duplicate ? { id: 'x' } : null),
        create: vi.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) => Promise.resolve(examRow(data))),
      },
    };
    return { prisma, service: new ExamsService(prisma as unknown as PrismaService) };
  }

  it('herda o tipo de questão da banca e devolve a data como YYYY-MM-DD', async () => {
    const { service, prisma } = setup();
    const exam = await service.create({ positionId: 'p1', date: '2026-08-11' });
    const data = (prisma.exam.create.mock.calls[0][0] as { data: { questionType: string; date: Date } }).data;
    expect(data.questionType).toBe('TRUE_FALSE');
    expect(data.date.toISOString()).toBe('2026-08-11T00:00:00.000Z');
    expect(exam).toMatchObject({ date: '2026-08-11', positionLabel: 'Analista · Infraestrutura', agencyLabel: 'Tribunal' });
  });

  it('recusa prova repetida e cargo arquivado', async () => {
    expect(await errorBody(setup({ duplicate: true }).service.create({ positionId: 'p1', date: '2026-08-11' }))).toMatchObject({
      code: 'DUPLICATE',
    });
    expect(await errorBody(setup({ positionArchived: true }).service.create({ positionId: 'p1', date: '2026-08-11' }))).toMatchObject({
      code: 'PARENT_ARCHIVED',
    });
  });

  it('não exclui prova com questões (fase 3)', async () => {
    const { service, prisma } = setup({ questions: 3 });
    expect(await errorBody(service.remove(ID))).toMatchObject({ code: 'HAS_DEPENDENTS', dependents: { questions: 3 } });
    expect(prisma.exam.delete).not.toHaveBeenCalled();
  });
});
