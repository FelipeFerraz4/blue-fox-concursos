import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { QuestionComment } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { KeycloakUser } from '../auth/jwt.strategy.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import type { CreateCommentDto, QuestionCommentDto, UpdateCommentDto } from './comments.dto.js';

@Injectable()
export class CommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(questionId: string): Promise<QuestionCommentDto[]> {
    const rows = await this.prisma.questionComment.findMany({
      where: { questionId },
      orderBy: [{ isOfficialExplanation: 'desc' }, { createdAt: 'asc' }],
    });
    return rows.map(toDto);
  }

  async create(questionId: string, dto: CreateCommentDto, user: KeycloakUser): Promise<QuestionCommentDto> {
    const question = await this.prisma.question.findUnique({ where: { id: questionId }, select: { id: true } });
    if (!question) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Questão não encontrada.' });
    }

    const isAdmin = user.roles.includes(KeycloakRole.QUIZ_ADMIN);
    const profile = await this.prisma.userProfile.findUnique({
      where: { keycloakId: user.sub },
      select: { codeNumber: true },
    });
    const authorCode = profile ? `BF-${String(profile.codeNumber).padStart(4, '0')}` : 'BF-0000';
    const authorName = user.name || user.preferred_username || authorCode;

    const row = await this.prisma.questionComment.create({
      data: {
        questionId,
        userId: user.sub,
        authorCode,
        authorName,
        body: dto.body.trim(),
        isOfficialExplanation: isAdmin ? Boolean(dto.isOfficialExplanation) : false,
      },
    });
    return toDto(row);
  }

  async update(id: string, dto: UpdateCommentDto, user: KeycloakUser): Promise<QuestionCommentDto> {
    const existing = await this.prisma.questionComment.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Comentário não encontrado.' });
    }
    const isAdmin = user.roles.includes(KeycloakRole.QUIZ_ADMIN);
    if (!isAdmin && existing.userId !== user.sub) {
      throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Você só pode editar o próprio comentário.' });
    }
    if (!isAdmin && dto.isOfficialExplanation !== undefined) {
      throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Só o admin pode marcar explicação oficial.' });
    }

    const updated = await this.prisma.questionComment.update({
      where: { id },
      data: {
        body: dto.body !== undefined ? dto.body.trim() : existing.body,
        isOfficialExplanation:
          dto.isOfficialExplanation !== undefined && isAdmin
            ? dto.isOfficialExplanation
            : existing.isOfficialExplanation,
      },
    });
    return toDto(updated);
  }

  async remove(id: string, user: KeycloakUser): Promise<{ ok: true }> {
    const existing = await this.prisma.questionComment.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Comentário não encontrado.' });
    }
    const isAdmin = user.roles.includes(KeycloakRole.QUIZ_ADMIN);
    if (!isAdmin && existing.userId !== user.sub) {
      throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Você só pode excluir o próprio comentário.' });
    }
    await this.prisma.questionComment.delete({ where: { id } });
    return { ok: true };
  }
}

function toDto(row: QuestionComment): QuestionCommentDto {
  return {
    id: row.id,
    questionId: row.questionId,
    userId: row.userId,
    authorCode: row.authorCode,
    authorName: row.authorName,
    body: row.body,
    isOfficialExplanation: row.isOfficialExplanation,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
