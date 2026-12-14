import type { PrismaService } from '../../prisma/prisma.service.js';
import { QuestionType } from '../../generated/prisma/enums.js';
import { AnalyticsService } from './analytics.service.js';

describe('AnalyticsService', () => {
  it('agrega acertos hierarquicamente pelo path do tema principal', async () => {
    const prisma = {
      practiceExam: { count: vi.fn().mockResolvedValue(2) },
      practiceQuestion: {
        findMany: vi.fn().mockResolvedValue([
          {
            isCorrect: true,
            answeredAt: new Date('2026-12-10T10:00:00Z'),
            practiceExam: { finishedAt: new Date('2026-12-10T10:30:00Z') },
            question: {
              type: QuestionType.MULTIPLE_CHOICE,
              topics: [{ topicId: 't-sql', topic: { path: 'ti/bd/sql' } }],
              exams: [{ exam: { position: { contest: { board: { acronym: 'Cesgranrio' } } } } }],
            },
          },
          {
            isCorrect: false,
            answeredAt: new Date('2026-12-10T10:05:00Z'),
            practiceExam: { finishedAt: new Date('2026-12-10T10:30:00Z') },
            question: {
              type: QuestionType.MULTIPLE_CHOICE,
              topics: [{ topicId: 't-sql', topic: { path: 'ti/bd/sql' } }],
              exams: [{ exam: { position: { contest: { board: { acronym: 'Cesgranrio' } } } } }],
            },
          },
        ]),
      },
      topic: {
        findMany: vi.fn().mockResolvedValue([
          { id: 't-ti', name: 'TI', parentId: null, depth: 0, path: 'ti' },
          { id: 't-bd', name: 'Banco de Dados', parentId: 't-ti', depth: 1, path: 'ti/bd' },
          { id: 't-sql', name: 'SQL', parentId: 't-bd', depth: 2, path: 'ti/bd/sql' },
          { id: 't-nosql', name: 'NoSQL', parentId: 't-bd', depth: 2, path: 'ti/bd/nosql' },
        ]),
      },
      reviewItem: { count: vi.fn().mockResolvedValue(1) },
    } as unknown as PrismaService;

    const service = new AnalyticsService(prisma);
    const res = await service.getUserAnalytics('user-1');

    expect(res.summary).toEqual({
      finishedExams: 2,
      totalAnswered: 2,
      totalCorrect: 1,
      accuracyPct: 50,
      dueReviewsCount: 1,
    });

    const bd = res.byTopic.find((t) => t.id === 't-bd');
    expect(bd?.answered).toBe(2);
    expect(bd?.correct).toBe(1);
    expect(bd?.accuracyPct).toBe(50);

    expect(res.unstudiedTopics.map((t) => t.id)).toEqual(['t-nosql']);
    expect(res.byBoard[0]).toEqual({ label: 'Cesgranrio', answered: 2, correct: 1, accuracyPct: 50 });
  });
});
