import type { PrismaService } from '../../prisma/prisma.service.js';
import { CorrectionMode, PracticeMode, PracticeStatus, QuestionType } from '../../generated/prisma/enums.js';
import { PracticeService } from './practice.service.js';

describe('PracticeService', () => {
  it('finaliza simulado com penalidade C/E (1 erro anula 1 acerto) e ignora anuladas', async () => {
    const updateQuestion = vi.fn().mockResolvedValue({});
    const updatePractice = vi.fn().mockResolvedValue({});

    const practiceRow = {
      id: 'sim-1',
      userId: 'user-1',
      mode: PracticeMode.EXAM,
      examId: 'exam-1',
      correctionMode: CorrectionMode.END,
      trueFalsePenalty: true,
      durationMin: 120,
      status: PracticeStatus.IN_PROGRESS,
      score: null,
      correctCount: 0,
      wrongCount: 0,
      blankCount: 0,
      annulledCount: 0,
      startedAt: new Date('2026-12-13T10:00:00Z'),
      finishedAt: null,
      exam: null,
      questions: [
        { id: 'pq1', questionId: 'q1', order: 1, examNumber: 1, selectedAnswer: 'C', isCorrect: null, flaggedForReview: false, timeSpentSec: 10, answeredAt: null, question: { answer: 'C', annulled: false } },
        { id: 'pq2', questionId: 'q2', order: 2, examNumber: 2, selectedAnswer: 'C', isCorrect: null, flaggedForReview: false, timeSpentSec: 12, answeredAt: null, question: { answer: 'C', annulled: false } },
        { id: 'pq3', questionId: 'q3', order: 3, examNumber: 3, selectedAnswer: 'E', isCorrect: null, flaggedForReview: false, timeSpentSec: 8, answeredAt: null, question: { answer: 'C', annulled: false } },
        { id: 'pq4', questionId: 'q4', order: 4, examNumber: 4, selectedAnswer: null, isCorrect: null, flaggedForReview: false, timeSpentSec: 5, answeredAt: null, question: { answer: 'E', annulled: false } },
        { id: 'pq5', questionId: 'q5', order: 5, examNumber: 5, selectedAnswer: 'E', isCorrect: null, flaggedForReview: false, timeSpentSec: 3, answeredAt: null, question: { answer: null, annulled: true } },
      ],
    };

    const finishedRow = {
      ...practiceRow,
      status: PracticeStatus.FINISHED,
      finishedAt: new Date('2026-12-13T10:30:00Z'),
      correctCount: 2,
      wrongCount: 1,
      blankCount: 1,
      annulledCount: 1,
      score: 1, // 2 acertos - 1 erro = 1
      questions: practiceRow.questions.map((pq, idx) => ({
        ...pq,
        isCorrect: idx < 2 ? true : idx === 2 ? false : null,
        question: {
          ...pq.question,
          type: QuestionType.TRUE_FALSE,
          statement: `Item ${idx + 1}`,
          baseText: null,
          alternatives: [],
          explanation: null,
          topics: [],
        },
      })),
    };

    const prisma = {
      practiceExam: {
        findFirst: vi.fn().mockResolvedValueOnce(practiceRow).mockResolvedValueOnce(finishedRow),
        update: updatePractice,
      },
      practiceQuestion: { update: updateQuestion },
      topic: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn().mockImplementation((fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          practiceQuestion: { update: updateQuestion },
          practiceExam: { update: updatePractice },
          reviewItem: {
            upsert: vi.fn().mockResolvedValue({}),
            findUnique: vi.fn().mockResolvedValue(null),
            update: vi.fn().mockResolvedValue({}),
          },
        }),
      ),
    } as unknown as PrismaService;

    const service = new PracticeService(prisma);
    const result = await service.finish('sim-1', 'user-1');

    expect(updatePractice).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'sim-1' },
        data: expect.objectContaining({
          correctCount: 2,
          wrongCount: 1,
          blankCount: 1,
          annulledCount: 1,
          score: 1,
        }),
      }),
    );
    expect(result.score).toBe(1);
    expect(result.status).toBe(PracticeStatus.FINISHED);
  });

  it('revela gabarito imediatamente ao responder no modo IMMEDIATE', async () => {
    const update = vi.fn().mockResolvedValue({
      selectedAnswer: 'B',
      flaggedForReview: false,
      timeSpentSec: 20,
      isCorrect: true,
    });
    const prisma = {
      practiceExam: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'sim-1',
          userId: 'user-1',
          status: PracticeStatus.IN_PROGRESS,
          correctionMode: CorrectionMode.IMMEDIATE,
        }),
      },
      practiceQuestion: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'pq-1',
          selectedAnswer: null,
          flaggedForReview: false,
          timeSpentSec: 0,
          question: { answer: 'B', annulled: false, explanation: 'TCP é orientado a conexão.' },
        }),
        update,
      },
    } as unknown as PrismaService;

    const service = new PracticeService(prisma);
    const res = await service.answerQuestion('sim-1', 'q1', { selectedAnswer: 'B', timeSpentSec: 20 }, 'user-1');

    expect(res.revealed).toBe(true);
    expect(res.isCorrect).toBe(true);
    expect(res.answer).toBe('B');
    expect(res.explanation).toBe('TCP é orientado a conexão.');
  });

  describe('prova original com versões (língua estrangeira)', () => {
    const approved = { status: 'APPROVED', batch: null };
    const link = (questionId: string, number: number, variant = '') => ({
      questionId,
      number,
      variant,
      question: { id: questionId, ...approved },
    });
    const exam = {
      id: 'exam-1',
      questionType: QuestionType.MULTIPLE_CHOICE,
      durationMin: 300,
      questions: [link('q1', 1), link('q2-en', 2, 'Inglês'), link('q2-es', 2, 'Espanhol'), link('q3', 3)],
    };

    function setup() {
      const create = vi.fn().mockResolvedValue({ id: 'sim-1' });
      const prisma = {
        exam: { findUnique: vi.fn().mockResolvedValue(exam) },
        practiceExam: { create },
      } as unknown as PrismaService;
      const service = new PracticeService(prisma);
      vi.spyOn(service, 'getById').mockResolvedValue({} as Awaited<ReturnType<PracticeService['getById']>>);
      return { service, create };
    }
    const actor = { sub: 'user-1', roles: [] };

    it('monta as comuns mais as da versão escolhida e guarda a versão', async () => {
      const { service, create } = setup();
      await service.create({ mode: PracticeMode.EXAM, examId: 'exam-1', examVariant: 'Espanhol' }, actor);
      const data = (create.mock.calls[0][0] as { data: { examVariant: string; questions: { create: { questionId: string; order: number }[] } } }).data;
      expect(data.examVariant).toBe('Espanhol');
      expect(data.questions.create.map((q) => q.questionId)).toEqual(['q1', 'q2-es', 'q3']);
      expect(data.questions.create.map((q) => q.order)).toEqual([1, 2, 3]);
    });

    it('exige a versão quando a prova tem versões', async () => {
      const { service } = setup();
      await expect(service.create({ mode: PracticeMode.EXAM, examId: 'exam-1' }, actor)).rejects.toMatchObject({
        response: { code: 'VARIANT_REQUIRED' },
      });
      await expect(
        service.create({ mode: PracticeMode.EXAM, examId: 'exam-1', examVariant: 'Francês' }, actor),
      ).rejects.toMatchObject({ response: { code: 'VARIANT_REQUIRED' } });
    });
  });
});
