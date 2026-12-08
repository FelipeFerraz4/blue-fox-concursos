import { Injectable } from '@nestjs/common';
import type { ExamBoard } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { BoardDto, CreateBoardDto, UpdateBoardDto } from './catalog.dto.js';
import { assertNoDependents, clean, cleanRequired, duplicate, notFound } from './catalog.utils.js';

type BoardRow = ExamBoard & { _count: { contests: number } };

/** Bancas (Cesgranrio, Cebraspe, FGV…). Sigla única sem diferenciar maiúsculas. */
@Injectable()
export class BoardsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<BoardDto[]> {
    const rows = await this.prisma.examBoard.findMany({
      orderBy: { acronym: 'asc' },
      include: { _count: { select: { contests: true } } },
    });
    return rows.map(toDto);
  }

  async create(dto: CreateBoardDto): Promise<BoardDto> {
    const acronym = cleanRequired(dto.acronym);
    await this.assertUniqueAcronym(acronym);
    const row = await this.prisma.examBoard.create({
      data: {
        name: cleanRequired(dto.name),
        acronym,
        website: clean(dto.website),
        defaultQuestionType: dto.defaultQuestionType,
      },
      include: { _count: { select: { contests: true } } },
    });
    return toDto(row);
  }

  async update(id: string, dto: UpdateBoardDto): Promise<BoardDto> {
    await this.find(id);
    const acronym = dto.acronym ? cleanRequired(dto.acronym) : undefined;
    if (acronym) await this.assertUniqueAcronym(acronym, id);
    const row = await this.prisma.examBoard.update({
      where: { id },
      data: {
        name: dto.name ? cleanRequired(dto.name) : undefined,
        acronym,
        website: dto.website === undefined ? undefined : clean(dto.website),
        defaultQuestionType: dto.defaultQuestionType,
      },
      include: { _count: { select: { contests: true } } },
    });
    return toDto(row);
  }

  async setArchived(id: string, archived: boolean): Promise<BoardDto> {
    await this.find(id);
    const row = await this.prisma.examBoard.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
      include: { _count: { select: { contests: true } } },
    });
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    const board = await this.find(id);
    assertNoDependents({ contests: board._count.contests });
    await this.prisma.examBoard.delete({ where: { id } });
  }

  private async find(id: string): Promise<BoardRow> {
    const row = await this.prisma.examBoard.findUnique({
      where: { id },
      include: { _count: { select: { contests: true } } },
    });
    if (!row) throw notFound('Exam board');
    return row;
  }

  private async assertUniqueAcronym(acronym: string, exceptId?: string): Promise<void> {
    const other = await this.prisma.examBoard.findFirst({
      where: { acronym: { equals: acronym, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    if (other) throw duplicate('An exam board with this acronym');
  }
}

function toDto(row: BoardRow): BoardDto {
  return {
    id: row.id,
    name: row.name,
    acronym: row.acronym,
    website: row.website,
    defaultQuestionType: row.defaultQuestionType,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    contestCount: row._count.contests,
  };
}
