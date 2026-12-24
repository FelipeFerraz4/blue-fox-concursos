import type { PrismaService } from '../../prisma/prisma.service.js';
import { QuestionStatus, ReportCategory, ReportStatus, SuggestionAction, SuggestionStatus } from '../../generated/prisma/enums.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import { CollaborationService } from './collaboration.service.js';

const USER_2 = { sub: 'user-2', roles: [KeycloakRole.QUIZ_USER] };

describe('CollaborationService', () => {
  it('aplica sugestão automaticamente quando N usuários distintos votam no modo AUTOMATIC', async () => {
    const createQt = vi.fn().mockResolvedValue({});
    const updateManySuggestions = vi.fn().mockResolvedValue({ count: 2 });
    const updateSuggestion = vi.fn().mockResolvedValue({});

    const suggestionRow = {
      id: 'sug-2',
      questionId: 'q1',
      userId: 'user-2',
      action: SuggestionAction.ADD,
      topicId: 't-joins',
      newTopicName: null,
      newTopicParentId: null,
      status: SuggestionStatus.AUTO_APPROVED,
      decidedById: 'system:auto',
      decidedAt: new Date('2026-12-13T12:00:00Z'),
      createdAt: new Date('2026-12-13T12:00:00Z'),
      question: { statement: 'Sobre JOINs' },
      topic: { name: 'JOINs' },
      newTopicParent: null,
    };

    const tx = {
      topicSuggestion: {
        create: vi.fn().mockResolvedValue({ id: 'sug-2' }),
        findMany: vi.fn().mockResolvedValue([
          { id: 'sug-1', userId: 'user-1' },
          { id: 'sug-2', userId: 'user-2' },
        ]),
        findUnique: vi.fn().mockResolvedValue(suggestionRow),
        update: updateSuggestion,
        updateMany: updateManySuggestions,
      },
      questionTopic: {
        findUnique: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(1),
        create: createQt,
      },
    };

    const prisma = {
      question: { findUnique: vi.fn().mockResolvedValue({ id: 'q1' }) },
      topic: { findUnique: vi.fn().mockResolvedValue({ id: 't-joins' }) },
      appSetting: {
        findMany: vi.fn().mockResolvedValue([
          { key: 'suggestion.mode', value: 'AUTOMATIC' },
          { key: 'suggestion.threshold', value: '2' },
        ]),
      },
      topicSuggestion: {
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([suggestionRow]),
      },
      $transaction: vi.fn().mockImplementation((fn: (t: unknown) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new CollaborationService(prisma);
    const res = await service.createSuggestion(
      { questionId: 'q1', action: SuggestionAction.ADD, topicId: 't-joins' },
      USER_2,
    );

    expect(createQt).toHaveBeenCalledWith({
      data: { questionId: 'q1', topicId: 't-joins', isPrimary: false },
    });
    expect(updateManySuggestions).toHaveBeenCalled();
    expect(res.status).toBe(SuggestionStatus.AUTO_APPROVED);
  });

  it('oculta a questão automaticamente após N relatos distintos quando report.autoHide está ativo', async () => {
    const updateQuestion = vi.fn().mockResolvedValue({});
    const reportRow = {
      id: 'rep-2',
      questionId: 'q1',
      userId: 'user-2',
      category: ReportCategory.WRONG_ANSWER,
      message: 'Gabarito está errado.',
      status: ReportStatus.NEW,
      internalNote: null,
      resolvedById: null,
      resolvedAt: null,
      createdAt: new Date('2026-12-13T12:00:00Z'),
      question: { statement: 'Sobre TCP', status: QuestionStatus.HIDDEN },
    };

    const tx = {
      questionReport: {
        create: vi.fn().mockResolvedValue({ id: 'rep-2' }),
        findMany: vi.fn().mockResolvedValue([{ userId: 'user-1' }, { userId: 'user-2' }]),
      },
      question: { update: updateQuestion },
    };

    const prisma = {
      question: { findUnique: vi.fn().mockResolvedValue({ id: 'q1', status: QuestionStatus.APPROVED }) },
      appSetting: {
        findMany: vi.fn().mockResolvedValue([
          { key: 'report.autoHide', value: 'true' },
          { key: 'report.autoHideThreshold', value: '2' },
        ]),
      },
      questionReport: { findMany: vi.fn().mockResolvedValue([reportRow]) },
      $transaction: vi.fn().mockImplementation((fn: (t: unknown) => Promise<unknown>) => fn(tx)),
    } as unknown as PrismaService;

    const service = new CollaborationService(prisma);
    await service.createReport(
      { questionId: 'q1', category: ReportCategory.WRONG_ANSWER, message: 'Gabarito está errado.' },
      USER_2,
    );

    expect(updateQuestion).toHaveBeenCalledWith({
      where: { id: 'q1' },
      data: { status: QuestionStatus.HIDDEN },
    });
  });
});
