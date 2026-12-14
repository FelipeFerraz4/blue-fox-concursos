import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  ImportBatchStatus,
  QuestionStatus,
  ReportStatus,
  SuggestionAction,
  SuggestionStatus,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import { previewText } from '../questions/question-fingerprint.js';
import type { Actor } from '../questions/questions.service.js';
import { childPath, slugify } from '../topics/topic-path.js';
import type {
  CreateReportDto,
  CreateSuggestionDto,
  ModerationSettingsDto,
  PendingCountsDto,
  QuestionReportViewDto,
  TopicSuggestionViewDto,
  UpdateReportDto,
  UpdateSettingsDto,
} from './collaboration.dto.js';

const SETTING_KEYS = {
  suggestionMode: 'suggestion.mode',
  suggestionThreshold: 'suggestion.threshold',
  reportAutoHide: 'report.autoHide',
  reportAutoHideThreshold: 'report.autoHideThreshold',
} as const;

@Injectable()
export class CollaborationService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(): Promise<ModerationSettingsDto> {
    const rows = await this.prisma.appSetting.findMany({
      where: { key: { in: Object.values(SETTING_KEYS) } },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const mode = map.get(SETTING_KEYS.suggestionMode) === 'AUTOMATIC' ? 'AUTOMATIC' : 'MANUAL';
    const threshold = Math.max(1, Number(map.get(SETTING_KEYS.suggestionThreshold) ?? '2') || 2);
    const autoHide = map.get(SETTING_KEYS.reportAutoHide) === 'true';
    const autoHideThreshold = Math.max(1, Number(map.get(SETTING_KEYS.reportAutoHideThreshold) ?? '3') || 3);
    return {
      suggestionMode: mode,
      suggestionThreshold: threshold,
      reportAutoHide: autoHide,
      reportAutoHideThreshold: autoHideThreshold,
    };
  }

  async updateSettings(dto: UpdateSettingsDto): Promise<ModerationSettingsDto> {
    const pairs: [string, string][] = [
      [SETTING_KEYS.suggestionMode, dto.suggestionMode],
      [SETTING_KEYS.suggestionThreshold, String(dto.suggestionThreshold)],
      [SETTING_KEYS.reportAutoHide, String(dto.reportAutoHide)],
      [SETTING_KEYS.reportAutoHideThreshold, String(dto.reportAutoHideThreshold)],
    ];
    await this.prisma.$transaction(
      pairs.map(([key, value]) =>
        this.prisma.appSetting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        }),
      ),
    );
    return this.getSettings();
  }

  async getPendingCounts(): Promise<PendingCountsDto> {
    const [batches, suggestions, reports] = await Promise.all([
      this.prisma.importBatch.count({ where: { status: ImportBatchStatus.PENDING } }),
      this.prisma.topicSuggestion.count({ where: { status: SuggestionStatus.PENDING } }),
      this.prisma.questionReport.count({ where: { status: { in: [ReportStatus.NEW, ReportStatus.IN_REVIEW] } } }),
    ]);
    return { batches, suggestions, reports };
  }

  async createSuggestion(dto: CreateSuggestionDto, actor: Actor): Promise<TopicSuggestionViewDto> {
    const question = await this.prisma.question.findUnique({ where: { id: dto.questionId } });
    if (!question) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Questão não encontrada.' });

    if (dto.action === SuggestionAction.NEW_TOPIC) {
      if (!dto.newTopicName?.trim()) {
        throw new BadRequestException({ statusCode: 400, code: 'NAME_REQUIRED', message: 'Informe o nome do novo tema.' });
      }
      if (dto.newTopicParentId) {
        const parent = await this.prisma.topic.findUnique({ where: { id: dto.newTopicParentId } });
        if (!parent) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Tema pai não encontrado.' });
      }
    } else {
      if (!dto.topicId) {
        throw new BadRequestException({ statusCode: 400, code: 'TOPIC_REQUIRED', message: 'Selecione um tema.' });
      }
      const topic = await this.prisma.topic.findUnique({ where: { id: dto.topicId } });
      if (!topic) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Tema não encontrado.' });

      const existingVote = await this.prisma.topicSuggestion.findFirst({
        where: {
          questionId: dto.questionId,
          userId: actor.sub,
          action: dto.action,
          topicId: dto.topicId,
          status: { in: [SuggestionStatus.PENDING, SuggestionStatus.APPROVED, SuggestionStatus.AUTO_APPROVED] },
        },
      });
      if (existingVote) {
        throw new ConflictException({
          statusCode: 409,
          code: 'DUPLICATE_SUGGESTION',
          message: 'Você já enviou essa mesma sugestão para esta questão.',
        });
      }
    }

    const isAdmin = actor.roles.includes(KeycloakRole.QUIZ_ADMIN);
    const settings = await this.getSettings();

    const createdId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.topicSuggestion.create({
        data: {
          questionId: dto.questionId,
          userId: actor.sub,
          action: dto.action,
          topicId: dto.topicId ?? null,
          newTopicName: dto.newTopicName?.trim() || null,
          newTopicParentId: dto.newTopicParentId ?? null,
          status: SuggestionStatus.PENDING,
        },
      });

      if (isAdmin) {
        await this.applySuggestionTx(tx, created.id, actor.sub, SuggestionStatus.APPROVED);
      } else if (dto.action !== SuggestionAction.NEW_TOPIC && settings.suggestionMode === 'AUTOMATIC') {
        const votes = await tx.topicSuggestion.findMany({
          where: {
            questionId: dto.questionId,
            action: dto.action,
            topicId: dto.topicId ?? null,
            status: SuggestionStatus.PENDING,
          },
          select: { id: true, userId: true },
        });
        const distinctUsers = new Set(votes.map((v) => v.userId));
        if (distinctUsers.size >= settings.suggestionThreshold) {
          await this.applySuggestionTx(tx, created.id, 'system:auto', SuggestionStatus.AUTO_APPROVED);
          await tx.topicSuggestion.updateMany({
            where: { id: { in: votes.map((v) => v.id) } },
            data: { status: SuggestionStatus.AUTO_APPROVED, decidedById: 'system:auto', decidedAt: new Date() },
          });
        }
      }

      return created.id;
    });

    const list = await this.listSuggestions();
    const found = list.find((s) => s.id === createdId);
    if (!found) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Sugestão não encontrada.' });
    return found;
  }

  async listSuggestions(status?: SuggestionStatus): Promise<TopicSuggestionViewDto[]> {
    const rows = await this.prisma.topicSuggestion.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        question: { select: { statement: true } },
        topic: { select: { name: true } },
        newTopicParent: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      questionId: r.questionId,
      questionPreview: previewText(r.question.statement, 120),
      userId: r.userId,
      action: r.action,
      topicId: r.topicId,
      topicName: r.topic?.name ?? null,
      newTopicName: r.newTopicName,
      newTopicParentName: r.newTopicParent?.name ?? null,
      status: r.status,
      decidedById: r.decidedById,
      decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async approveSuggestion(id: string, actor: Actor): Promise<TopicSuggestionViewDto> {
    await this.prisma.$transaction((tx) => this.applySuggestionTx(tx, id, actor.sub, SuggestionStatus.APPROVED));
    const list = await this.listSuggestions();
    const found = list.find((s) => s.id === id);
    if (!found) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Sugestão não encontrada.' });
    return found;
  }

  async rejectSuggestion(id: string, actor: Actor): Promise<TopicSuggestionViewDto> {
    const row = await this.prisma.topicSuggestion.findUnique({ where: { id } });
    if (!row) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Sugestão não encontrada.' });
    await this.prisma.topicSuggestion.update({
      where: { id },
      data: { status: SuggestionStatus.REJECTED, decidedById: actor.sub, decidedAt: new Date() },
    });
    const list = await this.listSuggestions();
    return list.find((s) => s.id === id)!;
  }

  async undoSuggestion(id: string, actor: Actor): Promise<TopicSuggestionViewDto> {
    const row = await this.prisma.topicSuggestion.findUnique({ where: { id } });
    if (!row) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Sugestão não encontrada.' });
    if (row.status !== SuggestionStatus.AUTO_APPROVED && row.status !== SuggestionStatus.APPROVED) {
      throw new BadRequestException({ statusCode: 400, code: 'CANNOT_UNDO', message: 'Só é possível desfazer sugestões aplicadas.' });
    }

    await this.prisma.$transaction(async (tx) => {
      if (row.action === SuggestionAction.ADD && row.topicId) {
        const links = await tx.questionTopic.findMany({ where: { questionId: row.questionId } });
        if (links.length > 1) {
          const target = links.find((l) => l.topicId === row.topicId);
          if (target) {
            await tx.questionTopic.delete({
              where: { questionId_topicId: { questionId: row.questionId, topicId: row.topicId } },
            });
            if (target.isPrimary) {
              const fallback = links.find((l) => l.topicId !== row.topicId);
              if (fallback) {
                await tx.questionTopic.update({
                  where: { questionId_topicId: { questionId: row.questionId, topicId: fallback.topicId } },
                  data: { isPrimary: true },
                });
              }
            }
          }
        }
      } else if (row.action === SuggestionAction.REMOVE && row.topicId) {
        const exists = await tx.questionTopic.findUnique({
          where: { questionId_topicId: { questionId: row.questionId, topicId: row.topicId } },
        });
        if (!exists) {
          await tx.questionTopic.create({
            data: { questionId: row.questionId, topicId: row.topicId, isPrimary: false },
          });
        }
      }

      await tx.topicSuggestion.update({
        where: { id },
        data: { status: SuggestionStatus.UNDONE, decidedById: actor.sub, decidedAt: new Date() },
      });
    });

    const list = await this.listSuggestions();
    return list.find((s) => s.id === id)!;
  }

  async createReport(dto: CreateReportDto, actor: Actor): Promise<QuestionReportViewDto> {
    const question = await this.prisma.question.findUnique({ where: { id: dto.questionId } });
    if (!question) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Questão não encontrada.' });

    const settings = await this.getSettings();
    const created = await this.prisma.$transaction(async (tx) => {
      const report = await tx.questionReport.create({
        data: {
          questionId: dto.questionId,
          userId: actor.sub,
          category: dto.category,
          message: dto.message.trim(),
          status: ReportStatus.NEW,
        },
      });

      if (settings.reportAutoHide && question.status === QuestionStatus.APPROVED) {
        const openReports = await tx.questionReport.findMany({
          where: {
            questionId: dto.questionId,
            status: { in: [ReportStatus.NEW, ReportStatus.IN_REVIEW] },
          },
          select: { userId: true },
        });
        const distinctUsers = new Set(openReports.map((r) => r.userId));
        if (distinctUsers.size >= settings.reportAutoHideThreshold) {
          await tx.question.update({ where: { id: dto.questionId }, data: { status: QuestionStatus.HIDDEN } });
        }
      }

      return report;
    });

    const list = await this.listReports(undefined, actor.sub);
    return list.find((r) => r.id === created.id)!;
  }

  async listReports(status?: ReportStatus, userId?: string): Promise<QuestionReportViewDto[]> {
    const where: Prisma.QuestionReportWhereInput = {};
    if (status) where.status = status;
    if (userId) where.userId = userId;

    const rows = await this.prisma.questionReport.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { question: { select: { statement: true, status: true } } },
    });

    return rows.map((r) => ({
      id: r.id,
      questionId: r.questionId,
      questionPreview: previewText(r.question.statement, 120),
      questionStatus: r.question.status,
      userId: r.userId,
      category: r.category,
      message: r.message,
      status: r.status,
      internalNote: r.internalNote,
      resolvedById: r.resolvedById,
      resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async updateReport(id: string, dto: UpdateReportDto, actor: Actor): Promise<QuestionReportViewDto> {
    const existing = await this.prisma.questionReport.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Relato não encontrado.' });

    const isResolved = dto.status === ReportStatus.FIXED || dto.status === ReportStatus.DISMISSED;

    await this.prisma.$transaction(async (tx) => {
      await tx.questionReport.update({
        where: { id },
        data: {
          status: dto.status,
          internalNote: dto.internalNote?.trim() || null,
          resolvedById: isResolved ? actor.sub : null,
          resolvedAt: isResolved ? new Date() : null,
        },
      });
      if (dto.restoreQuestion) {
        await tx.question.updateMany({
          where: { id: existing.questionId, status: QuestionStatus.HIDDEN },
          data: { status: QuestionStatus.APPROVED },
        });
      }
    });

    const list = await this.listReports();
    return list.find((r) => r.id === id)!;
  }

  private async applySuggestionTx(
    tx: Prisma.TransactionClient,
    suggestionId: string,
    decidedById: string,
    targetStatus: SuggestionStatus,
  ): Promise<void> {
    const row = await tx.topicSuggestion.findUnique({ where: { id: suggestionId } });
    if (!row) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Sugestão não encontrada.' });

    if (row.action === SuggestionAction.ADD && row.topicId) {
      const exists = await tx.questionTopic.findUnique({
        where: { questionId_topicId: { questionId: row.questionId, topicId: row.topicId } },
      });
      if (!exists) {
        const count = await tx.questionTopic.count({ where: { questionId: row.questionId } });
        await tx.questionTopic.create({
          data: { questionId: row.questionId, topicId: row.topicId, isPrimary: count === 0 },
        });
      }
    } else if (row.action === SuggestionAction.REMOVE && row.topicId) {
      const links = await tx.questionTopic.findMany({ where: { questionId: row.questionId } });
      if (links.length <= 1) {
        throw new BadRequestException({
          statusCode: 400,
          code: 'LAST_TOPIC',
          message: 'A questão precisa manter pelo menos um tema.',
        });
      }
      const target = links.find((l) => l.topicId === row.topicId);
      if (target) {
        await tx.questionTopic.delete({
          where: { questionId_topicId: { questionId: row.questionId, topicId: row.topicId } },
        });
        if (target.isPrimary) {
          const fallback = links.find((l) => l.topicId !== row.topicId)!;
          await tx.questionTopic.update({
            where: { questionId_topicId: { questionId: row.questionId, topicId: fallback.topicId } },
            data: { isPrimary: true },
          });
        }
      }
    } else if (row.action === SuggestionAction.NEW_TOPIC && row.newTopicName) {
      const parent = row.newTopicParentId
        ? await tx.topic.findUnique({ where: { id: row.newTopicParentId } })
        : null;
      const slug = slugify(row.newTopicName);
      const path = childPath(parent?.path ?? null, slug);
      let topic = await tx.topic.findUnique({ where: { path } });
      if (!topic) {
        const order = await tx.topic.count({ where: { parentId: parent?.id ?? null } });
        topic = await tx.topic.create({
          data: {
            name: row.newTopicName,
            slug,
            path,
            parentId: parent?.id ?? null,
            depth: parent ? parent.depth + 1 : 0,
            order,
          },
        });
      }
      const exists = await tx.questionTopic.findUnique({
        where: { questionId_topicId: { questionId: row.questionId, topicId: topic.id } },
      });
      if (!exists) {
        await tx.questionTopic.create({
          data: { questionId: row.questionId, topicId: topic.id, isPrimary: false },
        });
      }
    }

    await tx.topicSuggestion.update({
      where: { id: suggestionId },
      data: { status: targetStatus, decidedById, decidedAt: new Date() },
    });
  }
}
