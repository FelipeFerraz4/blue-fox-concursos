import { BadRequestException, Injectable } from '@nestjs/common';
import {
  CorrectionMode,
  ImportBatchStatus,
  PracticeMode,
  PracticeStatus,
  QuestionStatus,
  QuestionType,
  ReportStatus,
  SuggestionStatus,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  AdminDashboardDto,
  DimensionStatDto,
  DueReviewsDto,
  TopicStatNodeDto,
  UserAnalyticsDto,
  WeeklyStatDto,
} from './analytics.dto.js';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getUserAnalytics(userId: string): Promise<UserAnalyticsDto> {
    const now = new Date();
    const [finishedExams, answeredRows, topics, dueReviewsCount] = await Promise.all([
      this.prisma.practiceExam.count({ where: { userId, status: PracticeStatus.FINISHED } }),
      this.prisma.practiceQuestion.findMany({
        where: {
          practiceExam: { userId, status: PracticeStatus.FINISHED },
          isCorrect: { not: null },
        },
        select: {
          isCorrect: true,
          answeredAt: true,
          practiceExam: { select: { finishedAt: true } },
          question: {
            select: {
              type: true,
              topics: { where: { isPrimary: true }, select: { topicId: true, topic: { select: { path: true } } } },
              exams: {
                take: 1,
                select: {
                  exam: { select: { position: { select: { contest: { select: { board: { select: { acronym: true } } } } } } } },
                },
              },
            },
          },
        },
      }),
      this.prisma.topic.findMany({
        where: { archivedAt: null },
        orderBy: [{ depth: 'asc' }, { order: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, parentId: true, depth: true, path: true },
      }),
      this.prisma.reviewItem.count({ where: { userId, nextReviewAt: { lte: now } } }),
    ]);

    const totalAnswered = answeredRows.length;
    const totalCorrect = answeredRows.filter((r) => r.isCorrect === true).length;
    const accuracyPct = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

    // Agregação hierárquica por path do tema principal
    const directTopicStats = new Map<string, { answered: number; correct: number }>();
    const boardMap = new Map<string, { answered: number; correct: number }>();
    const typeMap = new Map<QuestionType, { answered: number; correct: number }>();
    const weekMap = new Map<string, { answered: number; correct: number }>();

    for (const row of answeredRows) {
      const ok = row.isCorrect === true;

      const primaryPath = row.question.topics[0]?.topic?.path;
      if (primaryPath) {
        const cur = directTopicStats.get(primaryPath) ?? { answered: 0, correct: 0 };
        cur.answered++;
        if (ok) cur.correct++;
        directTopicStats.set(primaryPath, cur);
      }

      const board = row.question.exams[0]?.exam?.position?.contest?.board?.acronym ?? 'Avulsa';
      const bCur = boardMap.get(board) ?? { answered: 0, correct: 0 };
      bCur.answered++;
      if (ok) bCur.correct++;
      boardMap.set(board, bCur);

      const tCur = typeMap.get(row.question.type) ?? { answered: 0, correct: 0 };
      tCur.answered++;
      if (ok) tCur.correct++;
      typeMap.set(row.question.type, tCur);

      const refDate = row.answeredAt ?? row.practiceExam.finishedAt;
      if (refDate) {
        const week = isoWeekKey(refDate);
        const wCur = weekMap.get(week) ?? { answered: 0, correct: 0 };
        wCur.answered++;
        if (ok) wCur.correct++;
        weekMap.set(week, wCur);
      }
    }

    // Cada tema na árvore soma todas as questões cujo path começa com `topic.path` ou `topic.path + '/'`
    const byTopic: TopicStatNodeDto[] = topics.map((t) => {
      let answered = 0;
      let correct = 0;
      const prefix = `${t.path}/`;
      for (const [path, stat] of directTopicStats) {
        if (path === t.path || path.startsWith(prefix)) {
          answered += stat.answered;
          correct += stat.correct;
        }
      }
      return {
        id: t.id,
        name: t.name,
        parentId: t.parentId,
        depth: t.depth,
        answered,
        correct,
        wrong: answered - correct,
        accuracyPct: answered > 0 ? Math.round((correct / answered) * 100) : 0,
      };
    });

    const byBoard: DimensionStatDto[] = [...boardMap.entries()]
      .map(([label, s]) => ({
        label,
        answered: s.answered,
        correct: s.correct,
        accuracyPct: s.answered > 0 ? Math.round((s.correct / s.answered) * 100) : 0,
      }))
      .sort((a, b) => b.answered - a.answered);

    const byType = ([QuestionType.MULTIPLE_CHOICE, QuestionType.TRUE_FALSE] as const).map((type) => {
      const s = typeMap.get(type) ?? { answered: 0, correct: 0 };
      return {
        type,
        label: type === QuestionType.TRUE_FALSE ? 'Certo/Errado' : 'Múltipla escolha',
        answered: s.answered,
        correct: s.correct,
        accuracyPct: s.answered > 0 ? Math.round((s.correct / s.answered) * 100) : 0,
      };
    });

    const weeklyEvolution: WeeklyStatDto[] = [...weekMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, s]) => ({
        week,
        answered: s.answered,
        correct: s.correct,
        accuracyPct: s.answered > 0 ? Math.round((s.correct / s.answered) * 100) : 0,
      }));

    const weakestTopics = byTopic
      .filter((t) => t.answered > 0)
      .sort((a, b) => a.accuracyPct - b.accuracyPct || b.wrong - a.wrong)
      .slice(0, 8);

    const parentIds = new Set(topics.map((t) => t.parentId).filter(Boolean));
    const unstudiedTopics = topics
      .filter((t) => !parentIds.has(t.id))
      .filter((t) => (byTopic.find((s) => s.id === t.id)?.answered ?? 0) === 0)
      .slice(0, 15)
      .map((t) => ({ id: t.id, name: t.name, path: t.path }));

    return {
      summary: { finishedExams, totalAnswered, totalCorrect, accuracyPct, dueReviewsCount },
      byTopic,
      byBoard,
      byType,
      weeklyEvolution,
      weakestTopics,
      unstudiedTopics,
    };
  }

  async getDueReviews(userId: string): Promise<DueReviewsDto> {
    const now = new Date();
    const rows = await this.prisma.reviewItem.findMany({
      where: { userId, nextReviewAt: { lte: now } },
      orderBy: { nextReviewAt: 'asc' },
      take: 20,
      select: { questionId: true },
    });
    return { count: rows.length, questionIds: rows.map((r) => r.questionId) };
  }

  async startDueReviewPractice(userId: string): Promise<{ practiceId: string }> {
    const due = await this.getDueReviews(userId);
    if (due.questionIds.length === 0) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'NO_DUE_REVIEWS',
        message: 'Nenhuma questão vencida para revisar hoje.',
      });
    }

    const practice = await this.prisma.practiceExam.create({
      data: {
        userId,
        mode: PracticeMode.CUSTOM,
        correctionMode: CorrectionMode.IMMEDIATE,
        trueFalsePenalty: false,
        questions: {
          create: due.questionIds.map((questionId, idx) => ({ questionId, order: idx + 1 })),
        },
      },
      select: { id: true },
    });
    return { practiceId: practice.id };
  }

  async getAdminDashboard(): Promise<AdminDashboardDto> {
    const [statusGroups, boards, topics, pendingBatches, pendingReports, pendingSuggestions, autoApprovedSuggestions] =
      await Promise.all([
        this.prisma.question.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.examBoard.findMany({
          where: { archivedAt: null },
          select: {
            acronym: true,
            contests: {
              select: {
                positions: {
                  select: {
                    exams: { select: { _count: { select: { questions: true } } } },
                  },
                },
              },
            },
          },
        }),
        this.prisma.topic.findMany({
          where: { archivedAt: null },
          select: { id: true, name: true, path: true, _count: { select: { questions: true, children: true } } },
        }),
        this.prisma.importBatch.count({ where: { status: ImportBatchStatus.PENDING } }),
        this.prisma.questionReport.count({ where: { status: { in: [ReportStatus.NEW, ReportStatus.IN_REVIEW] } } }),
        this.prisma.topicSuggestion.count({ where: { status: SuggestionStatus.PENDING } }),
        this.prisma.topicSuggestion.count({ where: { status: SuggestionStatus.AUTO_APPROVED } }),
      ]);

    const statusCountMap = new Map(statusGroups.map((g) => [g.status, g._count._all]));
    const questionsByStatus = (
      [QuestionStatus.APPROVED, QuestionStatus.PENDING, QuestionStatus.HIDDEN, QuestionStatus.ARCHIVED] as const
    ).map((status) => ({
      status,
      count: statusCountMap.get(status) ?? 0,
    }));

    const questionsByBoard = boards
      .map((b) => ({
        board: b.acronym,
        count: b.contests.reduce(
          (s1, c) => s1 + c.positions.reduce((s2, p) => s2 + p.exams.reduce((s3, e) => s3 + e._count.questions, 0), 0),
          0,
        ),
      }))
      .sort((a, b) => b.count - a.count);

    const lowCoverageTopics = topics
      .filter((t) => t._count.children === 0)
      .sort((a, b) => a._count.questions - b._count.questions)
      .slice(0, 10)
      .map((t) => ({ id: t.id, name: t.name, path: t.path, questionCount: t._count.questions }));

    return {
      questionsByStatus,
      questionsByBoard,
      lowCoverageTopics,
      pendingBatches,
      pendingReports,
      pendingSuggestions,
      autoApprovedSuggestions,
    };
  }
}

function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
