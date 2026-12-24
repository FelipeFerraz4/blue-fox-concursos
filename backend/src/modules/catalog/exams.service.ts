import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CreateExamDto, ExamDto, UpdateExamDto } from './catalog.dto.js';
import {
  assertActive,
  assertNoDependents,
  clean,
  duplicate,
  fromDateOnly,
  notFound,
  toDateOnly,
} from './catalog.utils.js';

const EXAM_INCLUDE = {
  _count: { select: { questions: true } },
  position: {
    select: {
      id: true,
      name: true,
      specialty: true,
      archivedAt: true,
      contest: {
        select: {
          id: true,
          name: true,
          year: true,
          archivedAt: true,
          board: { select: { acronym: true, defaultQuestionType: true } },
          agency: { select: { name: true, acronym: true } },
        },
      },
    },
  },
} satisfies Prisma.ExamInclude;

type ExamRow = Prisma.ExamGetPayload<{ include: typeof EXAM_INCLUDE }>;

/**
 * Provas: uma por cargo/data/caderno. O tipo de questão herda o padrão da banca quando não vem.
 * Duplicata = mesmo cargo, mesma data e mesmo caderno (código), inclusive ambos sem código.
 * Prova com questões ligadas não é excluída (arquive).
 */
@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<ExamDto[]> {
    const rows = await this.prisma.exam.findMany({ orderBy: [{ date: 'desc' }, { code: 'asc' }], include: EXAM_INCLUDE });
    return rows.map(toDto);
  }

  async create(dto: CreateExamDto): Promise<ExamDto> {
    const position = await this.activePosition(dto.positionId);
    const code = clean(dto.code);
    const date = fromDateOnly(dto.date);
    await this.assertUnique(dto.positionId, date, code);
    const row = await this.prisma.exam.create({
      data: {
        positionId: dto.positionId,
        code,
        date,
        questionType: dto.questionType ?? position.contest.board.defaultQuestionType,
        durationMin: dto.durationMin ?? null,
        totalQuestions: dto.totalQuestions ?? null,
        answerKeyStatus: dto.answerKeyStatus,
        notes: clean(dto.notes),
      },
      include: EXAM_INCLUDE,
    });
    return toDto(row);
  }

  async update(id: string, dto: UpdateExamDto): Promise<ExamDto> {
    const current = await this.find(id);
    if (dto.positionId && dto.positionId !== current.positionId) await this.activePosition(dto.positionId);
    const positionId = dto.positionId ?? current.positionId;
    const code = dto.code === undefined ? current.code : clean(dto.code);
    const date = dto.date ? fromDateOnly(dto.date) : current.date;
    await this.assertUnique(positionId, date, code, id);
    const row = await this.prisma.exam.update({
      where: { id },
      data: {
        positionId,
        code,
        date,
        questionType: dto.questionType,
        durationMin: dto.durationMin === undefined ? undefined : dto.durationMin,
        totalQuestions: dto.totalQuestions === undefined ? undefined : dto.totalQuestions,
        answerKeyStatus: dto.answerKeyStatus,
        notes: dto.notes === undefined ? undefined : clean(dto.notes),
      },
      include: EXAM_INCLUDE,
    });
    return toDto(row);
  }

  async setArchived(id: string, archived: boolean): Promise<ExamDto> {
    await this.find(id);
    const row = await this.prisma.exam.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
      include: EXAM_INCLUDE,
    });
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    const exam = await this.find(id);
    assertNoDependents({ questions: exam._count.questions });
    await this.prisma.exam.delete({ where: { id } });
  }

  private async find(id: string): Promise<ExamRow> {
    const row = await this.prisma.exam.findUnique({ where: { id }, include: EXAM_INCLUDE });
    if (!row) throw notFound('Exam');
    return row;
  }

  private async activePosition(positionId: string) {
    const position = await this.prisma.position.findUnique({
      where: { id: positionId },
      include: { contest: { include: { board: true } } },
    });
    if (!position) throw notFound('Position');
    assertActive(position, 'Position');
    assertActive(position.contest, 'Contest');
    return position;
  }

  private async assertUnique(positionId: string, date: Date, code: string | null, exceptId?: string): Promise<void> {
    const other = await this.prisma.exam.findFirst({
      where: {
        positionId,
        date,
        code: code === null ? null : { equals: code, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (other) throw duplicate('An exam for this position, date and booklet');
  }
}

function toDto(row: ExamRow): ExamDto {
  const { position } = row;
  const { contest } = position;
  return {
    id: row.id,
    positionId: row.positionId,
    contestId: contest.id,
    code: row.code,
    date: toDateOnly(row.date),
    questionType: row.questionType,
    durationMin: row.durationMin,
    totalQuestions: row.totalQuestions,
    answerKeyStatus: row.answerKeyStatus,
    notes: row.notes,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    positionLabel: position.specialty ? `${position.name} · ${position.specialty}` : position.name,
    contestLabel: `${contest.name} (${contest.year})`,
    boardLabel: contest.board.acronym,
    agencyLabel: contest.agency.acronym ?? contest.agency.name,
    questionCount: row._count.questions,
  };
}
