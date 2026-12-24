import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  CorrectionMode,
  ImportBatchStatus,
  PracticeMode,
  PracticeStatus,
  QuestionStatus,
  QuestionType,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import type { Actor } from '../questions/questions.service.js';
import { branchWhere } from '../topics/topic-path.js';
import type {
  AnswerPracticeQuestionDto,
  CreatePracticeDto,
  CustomPracticeFiltersDto,
  PracticeDetailDto,
  PracticeOptionsDto,
  PracticeQuestionItemDto,
  PracticeSummaryDto,
  TopicPerformanceDto,
} from './practice.dto.js';

@Injectable()
export class PracticeService {
  constructor(private readonly prisma: PrismaService) {}

  async getOptions(actor: Actor): Promise<PracticeOptionsDto> {
    const isAdmin = actor.roles.includes(KeycloakRole.QUIZ_ADMIN);

    const [exams, boards, agencies, contests] = await Promise.all([
      this.prisma.exam.findMany({
        where: { archivedAt: null },
        orderBy: [{ position: { contest: { year: 'desc' } } }, { code: 'asc' }],
        include: {
          position: { include: { contest: { include: { board: true, agency: true } } } },
          questions: {
            include: {
              question: {
                select: {
                  status: true,
                  batch: { select: { submittedById: true, status: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.examBoard.findMany({ where: { archivedAt: null }, orderBy: { acronym: 'asc' }, select: { id: true, acronym: true, name: true } }),
      this.prisma.agency.findMany({ where: { archivedAt: null }, orderBy: { name: 'asc' }, select: { id: true, acronym: true, name: true } }),
      this.prisma.contest.findMany({ where: { archivedAt: null }, distinct: ['year'], orderBy: { year: 'desc' }, select: { year: true } }),
    ]);

    const examOptions = exams
      .map((e) => {
        const visible = e.questions.filter((l) => {
          if (l.question.status === QuestionStatus.APPROVED) return true;
          if (l.question.status === QuestionStatus.PENDING && l.question.batch?.status === ImportBatchStatus.PENDING) {
            return isAdmin || l.question.batch.submittedById === actor.sub;
          }
          return false;
        });
        // Com versões, o candidato faz uma só: conta os números, não as linhas
        const visibleCount = new Set(visible.map((l) => l.number)).size;
        const variants = [...new Set(e.questions.map((l) => l.variant).filter(Boolean))].sort((a, b) =>
          a.localeCompare(b, 'pt-BR'),
        );
        return {
          id: e.id,
          label: formatExamLabel(e),
          questionType: e.questionType,
          durationMin: e.durationMin,
          answerKeyStatus: e.answerKeyStatus,
          questionCount: visibleCount,
          variants,
        };
      })
      .filter((e) => e.questionCount > 0);

    return {
      exams: examOptions,
      boards,
      agencies,
      years: contests.map((c) => c.year),
    };
  }

  async countCustom(filters: CustomPracticeFiltersDto, actor: Actor): Promise<{ count: number }> {
    const where = await this.buildCustomWhere(filters, actor.sub);
    const count = await this.prisma.question.count({ where });
    return { count };
  }

  async create(dto: CreatePracticeDto, actor: Actor): Promise<PracticeDetailDto> {
    if (dto.mode === PracticeMode.EXAM) {
      return this.createExamPractice(dto, actor);
    }
    return this.createCustomPractice(dto, actor);
  }

  private async createExamPractice(dto: CreatePracticeDto, actor: Actor): Promise<PracticeDetailDto> {
    if (!dto.examId) {
      throw new BadRequestException({ statusCode: 400, code: 'EXAM_REQUIRED', message: 'Selecione uma prova.' });
    }
    const exam = await this.prisma.exam.findUnique({
      where: { id: dto.examId },
      include: {
        questions: {
          orderBy: { number: 'asc' },
          include: {
            question: {
              select: {
                id: true,
                status: true,
                batch: { select: { submittedById: true, status: true } },
              },
            },
          },
        },
      },
    });
    if (!exam) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Prova não encontrada.' });
    }

    const isAdmin = actor.roles.includes(KeycloakRole.QUIZ_ADMIN);
    const variants = new Set(exam.questions.map((l) => l.variant).filter(Boolean));
    const examVariant = dto.examVariant?.trim() || null;
    if (variants.size > 0 && (!examVariant || !variants.has(examVariant))) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'VARIANT_REQUIRED',
        message: `Escolha a versão da prova: ${[...variants].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ')}.`,
      });
    }
    if (variants.size === 0 && examVariant) {
      throw new BadRequestException({ statusCode: 400, code: 'INVALID_VARIANT', message: 'Esta prova não tem versões.' });
    }
    const links = exam.questions.filter((l) => {
      if (l.variant && l.variant !== examVariant) return false;
      if (l.question.status === QuestionStatus.APPROVED) return true;
      if (l.question.status === QuestionStatus.PENDING && l.question.batch?.status === ImportBatchStatus.PENDING) {
        return isAdmin || l.question.batch.submittedById === actor.sub;
      }
      return false;
    });

    if (links.length === 0) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'NO_QUESTIONS',
        message: 'Esta prova ainda não possui questões liberadas para simulado.',
      });
    }

    const trueFalsePenalty = dto.trueFalsePenalty ?? exam.questionType === QuestionType.TRUE_FALSE;
    const practice = await this.prisma.practiceExam.create({
      data: {
        userId: actor.sub,
        mode: PracticeMode.EXAM,
        examId: exam.id,
        examVariant,
        correctionMode: dto.correctionMode ?? CorrectionMode.END,
        trueFalsePenalty,
        durationMin: dto.durationMin !== undefined ? dto.durationMin : exam.durationMin,
        questions: {
          create: links.map((l, idx) => ({
            questionId: l.questionId,
            order: idx + 1,
            examNumber: l.number,
          })),
        },
      },
    });
    return this.getById(practice.id, actor.sub);
  }

  private async createCustomPractice(dto: CreatePracticeDto, actor: Actor): Promise<PracticeDetailDto> {
    const filters = dto.filters ?? {};
    const where = await this.buildCustomWhere(filters, actor.sub);
    const matching = await this.prisma.question.findMany({ where, select: { id: true } });

    if (matching.length === 0) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'NO_QUESTIONS',
        message: 'Nenhuma questão encontrada para os filtros escolhidos.',
      });
    }

    const limit = Math.min(dto.limit ?? 20, matching.length);
    const shuffled = shuffle(matching.map((m) => m.id)).slice(0, limit);

    const practice = await this.prisma.practiceExam.create({
      data: {
        userId: actor.sub,
        mode: PracticeMode.CUSTOM,
        filters: filters as unknown as Prisma.InputJsonValue,
        correctionMode: dto.correctionMode ?? CorrectionMode.END,
        trueFalsePenalty: dto.trueFalsePenalty ?? false,
        durationMin: dto.durationMin ?? null,
        questions: {
          create: shuffled.map((questionId, idx) => ({
            questionId,
            order: idx + 1,
          })),
        },
      },
    });
    return this.getById(practice.id, actor.sub);
  }

  async list(userId: string): Promise<PracticeSummaryDto[]> {
    const rows = await this.prisma.practiceExam.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      take: 50,
      include: {
        exam: {
          include: {
            position: { include: { contest: { include: { agency: true, board: true } } } },
          },
        },
        questions: { select: { selectedAnswer: true } },
      },
    });

    return rows.map((p) => ({
      id: p.id,
      mode: p.mode,
      status: p.status,
      correctionMode: p.correctionMode,
      trueFalsePenalty: p.trueFalsePenalty,
      durationMin: p.durationMin,
      examLabel: p.exam ? withVariant(formatExamLabel(p.exam), p.examVariant) : null,
      totalQuestions: p.questions.length,
      answeredCount: p.questions.filter((q) => q.selectedAnswer !== null).length,
      correctCount: p.correctCount,
      wrongCount: p.wrongCount,
      blankCount: p.blankCount,
      annulledCount: p.annulledCount,
      score: p.score,
      startedAt: p.startedAt.toISOString(),
      finishedAt: p.finishedAt ? p.finishedAt.toISOString() : null,
    }));
  }

  async getById(id: string, userId: string): Promise<PracticeDetailDto> {
    const practice = await this.prisma.practiceExam.findFirst({
      where: { id, userId },
      include: {
        exam: {
          include: {
            position: { include: { contest: { include: { agency: true, board: true } } } },
          },
        },
        questions: {
          orderBy: { order: 'asc' },
          include: {
            question: {
              include: {
                baseText: true,
                alternatives: { orderBy: { letter: 'asc' } },
                topics: { where: { isPrimary: true }, include: { topic: true } },
              },
            },
          },
        },
      },
    });
    if (!practice) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Simulado não encontrado.' });
    }

    const allTopics = await this.prisma.topic.findMany({ select: { id: true, name: true, parentId: true } });
    const topicById = new Map(allTopics.map((t) => [t.id, t]));
    const rootTopicName = (topicId: string): string => {
      let cur = topicById.get(topicId);
      while (cur?.parentId) {
        const parent = topicById.get(cur.parentId);
        if (!parent) break;
        cur = parent;
      }
      return cur?.name ?? 'Geral';
    };

    const isFinished = practice.status === PracticeStatus.FINISHED;
    const isImmediate = practice.correctionMode === CorrectionMode.IMMEDIATE;

    const questions: PracticeQuestionItemDto[] = practice.questions.map((pq) => {
      const q = pq.question;
      const primary = q.topics[0]?.topic ?? null;
      const revealed = isFinished || (isImmediate && pq.selectedAnswer !== null);
      return {
        questionId: q.id,
        order: pq.order,
        examNumber: pq.examNumber,
        type: q.type,
        statement: q.statement,
        baseText: q.baseText ? { id: q.baseText.id, title: q.baseText.title, content: q.baseText.content } : null,
        alternatives: q.alternatives.map((a) => ({ letter: a.letter, text: a.text })),
        annulled: q.annulled,
        selectedAnswer: pq.selectedAnswer,
        flaggedForReview: pq.flaggedForReview,
        timeSpentSec: pq.timeSpentSec,
        answeredAt: pq.answeredAt ? pq.answeredAt.toISOString() : null,
        revealed,
        answer: revealed ? q.answer : null,
        isCorrect: revealed ? pq.isCorrect : null,
        explanation: revealed ? q.explanation : null,
        primaryTopic: primary ? { id: primary.id, name: primary.name, rootName: rootTopicName(primary.id) } : null,
      };
    });

    const topicBreakdown = isFinished ? computeTopicBreakdown(questions) : [];

    return {
      id: practice.id,
      mode: practice.mode,
      status: practice.status,
      correctionMode: practice.correctionMode,
      trueFalsePenalty: practice.trueFalsePenalty,
      durationMin: practice.durationMin,
      examLabel: practice.exam ? withVariant(formatExamLabel(practice.exam), practice.examVariant) : null,
      totalQuestions: questions.length,
      answeredCount: questions.filter((q) => q.selectedAnswer !== null).length,
      correctCount: practice.correctCount,
      wrongCount: practice.wrongCount,
      blankCount: practice.blankCount,
      annulledCount: practice.annulledCount,
      score: practice.score,
      startedAt: practice.startedAt.toISOString(),
      finishedAt: practice.finishedAt ? practice.finishedAt.toISOString() : null,
      totalTimeSec: questions.reduce((sum, q) => sum + q.timeSpentSec, 0),
      questions,
      topicBreakdown,
    };
  }

  async answerQuestion(
    practiceId: string,
    questionId: string,
    dto: AnswerPracticeQuestionDto,
    userId: string,
  ): Promise<{
    selectedAnswer: string | null;
    flaggedForReview: boolean;
    timeSpentSec: number;
    revealed: boolean;
    answer: string | null;
    isCorrect: boolean | null;
    explanation: string | null;
  }> {
    const practice = await this.prisma.practiceExam.findFirst({ where: { id: practiceId, userId } });
    if (!practice) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Simulado não encontrado.' });
    }
    if (practice.status === PracticeStatus.FINISHED) {
      throw new BadRequestException({ statusCode: 400, code: 'ALREADY_FINISHED', message: 'Este simulado já foi finalizado.' });
    }

    const pq = await this.prisma.practiceQuestion.findUnique({
      where: { practiceExamId_questionId: { practiceExamId: practiceId, questionId } },
      include: { question: { select: { answer: true, annulled: true, explanation: true } } },
    });
    if (!pq) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Questão não pertence a este simulado.' });
    }

    const nextAnswer = dto.selectedAnswer !== undefined ? (dto.selectedAnswer?.trim() || null) : pq.selectedAnswer;
    const isImmediate = practice.correctionMode === CorrectionMode.IMMEDIATE;
    const isCorrect =
      nextAnswer !== null && !pq.question.annulled ? nextAnswer === pq.question.answer : null;

    const updated = await this.prisma.practiceQuestion.update({
      where: { id: pq.id },
      data: {
        selectedAnswer: nextAnswer,
        isCorrect: isImmediate ? isCorrect : null,
        flaggedForReview: dto.flaggedForReview ?? pq.flaggedForReview,
        timeSpentSec: dto.timeSpentSec ?? pq.timeSpentSec,
        answeredAt: nextAnswer !== null ? new Date() : null,
      },
    });

    const revealed = isImmediate && updated.selectedAnswer !== null;
    return {
      selectedAnswer: updated.selectedAnswer,
      flaggedForReview: updated.flaggedForReview,
      timeSpentSec: updated.timeSpentSec,
      revealed,
      answer: revealed ? pq.question.answer : null,
      isCorrect: revealed ? updated.isCorrect : null,
      explanation: revealed ? pq.question.explanation : null,
    };
  }

  async finish(id: string, userId: string): Promise<PracticeDetailDto> {
    const practice = await this.prisma.practiceExam.findFirst({
      where: { id, userId },
      include: {
        questions: {
          include: { question: { select: { answer: true, annulled: true } } },
        },
      },
    });
    if (!practice) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Simulado não encontrado.' });
    }
    if (practice.status === PracticeStatus.FINISHED) {
      return this.getById(id, userId);
    }

    let correctCount = 0;
    let wrongCount = 0;
    let blankCount = 0;
    let annulledCount = 0;

    await this.prisma.$transaction(async (tx) => {
      for (const pq of practice.questions) {
        let isCorrect: boolean | null = null;
        if (pq.question.annulled) {
          annulledCount++;
        } else if (!pq.selectedAnswer) {
          blankCount++;
        } else if (pq.selectedAnswer === pq.question.answer) {
          correctCount++;
          isCorrect = true;
        } else {
          wrongCount++;
          isCorrect = false;
        }

        if (pq.isCorrect !== isCorrect) {
          await tx.practiceQuestion.update({ where: { id: pq.id }, data: { isCorrect } });
        }

        if (isCorrect !== null) {
          await updateReviewItem(tx, userId, pq.questionId, isCorrect);
        }
      }

      const score = practice.trueFalsePenalty ? correctCount - wrongCount : correctCount;
      await tx.practiceExam.update({
        where: { id },
        data: {
          status: PracticeStatus.FINISHED,
          finishedAt: new Date(),
          correctCount,
          wrongCount,
          blankCount,
          annulledCount,
          score,
        },
      });
    });

    return this.getById(id, userId);
  }

  async retryWrong(id: string, userId: string): Promise<PracticeDetailDto> {
    const practice = await this.prisma.practiceExam.findFirst({
      where: { id, userId, status: PracticeStatus.FINISHED },
      include: {
        questions: {
          where: { isCorrect: false },
          orderBy: { order: 'asc' },
          select: { questionId: true },
        },
      },
    });
    if (!practice) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Simulado finalizado não encontrado.' });
    }
    if (practice.questions.length === 0) {
      throw new BadRequestException({ statusCode: 400, code: 'NO_WRONG_QUESTIONS', message: 'Você não errou nenhuma questão neste simulado.' });
    }

    const created = await this.prisma.practiceExam.create({
      data: {
        userId,
        mode: PracticeMode.CUSTOM,
        correctionMode: practice.correctionMode,
        trueFalsePenalty: practice.trueFalsePenalty,
        questions: {
          create: practice.questions.map((q, idx) => ({ questionId: q.questionId, order: idx + 1 })),
        },
      },
    });
    return this.getById(created.id, userId);
  }

  private async buildCustomWhere(filters: CustomPracticeFiltersDto, userId: string): Promise<Prisma.QuestionWhereInput> {
    const where: Prisma.QuestionWhereInput = {
      status: QuestionStatus.APPROVED,
      annulled: false,
    };

    if (filters.type) where.type = filters.type;

    if (filters.topicIds?.length) {
      const topics = await this.prisma.topic.findMany({ where: { id: { in: filters.topicIds } }, select: { path: true } });
      if (topics.length > 0) {
        where.topics = { some: { topic: { OR: topics.map((t) => branchWhere(t.path)) } } };
      }
    }

    const examFilter: Prisma.ExamWhereInput = {};
    const positionFilter: Prisma.PositionWhereInput = {};
    const contestFilter: Prisma.ContestWhereInput = {};
    if (filters.boardIds?.length) contestFilter.boardId = { in: filters.boardIds };
    if (filters.agencyIds?.length) contestFilter.agencyId = { in: filters.agencyIds };
    if (filters.years?.length) contestFilter.year = { in: filters.years };
    if (Object.keys(contestFilter).length > 0) positionFilter.contest = contestFilter;
    if (filters.educationLevel) positionFilter.level = filters.educationLevel;
    if (Object.keys(positionFilter).length > 0) examFilter.position = positionFilter;
    if (Object.keys(examFilter).length > 0) where.exams = { some: { exam: examFilter } };

    if (filters.situation === 'UNSEEN') {
      where.practiceItems = { none: { practiceExam: { userId }, selectedAnswer: { not: null } } };
    } else if (filters.situation === 'WRONG') {
      where.practiceItems = { some: { practiceExam: { userId, status: PracticeStatus.FINISHED }, isCorrect: false } };
    }

    return where;
  }
}

function computeTopicBreakdown(questions: PracticeQuestionItemDto[]): TopicPerformanceDto[] {
  const byTopic = new Map<string, TopicPerformanceDto>();
  for (const q of questions) {
    if (q.annulled) continue;
    const topicId = q.primaryTopic?.id ?? null;
    const key = topicId ?? 'sem-tema';
    let entry = byTopic.get(key);
    if (!entry) {
      entry = {
        topicId,
        topicName: q.primaryTopic?.name ?? 'Sem tema',
        rootName: q.primaryTopic?.rootName ?? 'Geral',
        total: 0,
        correct: 0,
        wrong: 0,
        blank: 0,
        accuracyPct: 0,
      };
      byTopic.set(key, entry);
    }
    entry.total++;
    if (q.isCorrect === true) entry.correct++;
    else if (q.isCorrect === false) entry.wrong++;
    else entry.blank++;
  }
  return [...byTopic.values()]
    .map((e) => ({
      ...e,
      accuracyPct: e.total > 0 ? Math.round((e.correct / e.total) * 100) : 0,
    }))
    .sort((a, b) => a.accuracyPct - b.accuracyPct);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function formatExamLabel(exam: {
  code: string | null;
  position: { specialty: string | null; contest: { year: number; agency: { acronym: string | null; name: string }; board: { acronym: string } } };
}): string {
  const agency = exam.position.contest.agency.acronym || exam.position.contest.agency.name;
  const code = exam.code ? `Prova ${exam.code}` : 'Prova';
  const spec = exam.position.specialty ? ` · ${exam.position.specialty}` : '';
  return `${exam.position.contest.board.acronym} · ${agency} ${exam.position.contest.year} · ${code}${spec}`;
}

const REVIEW_INTERVALS = [1, 3, 7, 15, 30] as const;

async function updateReviewItem(
  tx: Prisma.TransactionClient,
  userId: string,
  questionId: string,
  isCorrect: boolean,
): Promise<void> {
  const now = new Date();
  if (!isCorrect) {
    const nextReviewAt = new Date(now.getTime() + 1 * 86_400_000);
    await tx.reviewItem.upsert({
      where: { userId_questionId: { userId, questionId } },
      update: { intervalDays: 1, consecutiveCorrect: 0, nextReviewAt },
      create: { userId, questionId, intervalDays: 1, consecutiveCorrect: 0, nextReviewAt },
    });
    return;
  }

  const existing = await tx.reviewItem.findUnique({
    where: { userId_questionId: { userId, questionId } },
  });
  if (!existing) return;

  const nextStreak = existing.consecutiveCorrect + 1;
  const nextInterval = REVIEW_INTERVALS[Math.min(nextStreak, REVIEW_INTERVALS.length - 1)];
  await tx.reviewItem.update({
    where: { id: existing.id },
    data: {
      consecutiveCorrect: nextStreak,
      intervalDays: nextInterval,
      nextReviewAt: new Date(now.getTime() + nextInterval * 86_400_000),
    },
  });
}

/** "… · Prova 01 · Inglês" quando o simulado usa uma versão da prova */
function withVariant(label: string, variant: string | null): string {
  return variant ? `${label} · ${variant}` : label;
}
