import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  ContestDto,
  CreateContestDto,
  CreatePositionDto,
  PositionDto,
  UpdateContestDto,
  UpdatePositionDto,
} from './catalog.dto.js';
import { assertActive, assertNoDependents, clean, cleanRequired, duplicate, notFound } from './catalog.utils.js';

const CONTEST_INCLUDE = {
  agency: { select: { id: true, name: true, acronym: true } },
  board: { select: { id: true, acronym: true } },
  positions: {
    orderBy: [{ name: 'asc' }, { specialty: 'asc' }],
    include: { _count: { select: { exams: true } } },
  },
} satisfies Prisma.ContestInclude;

type ContestRow = Prisma.ContestGetPayload<{ include: typeof CONTEST_INCLUDE }>;
type PositionRow = ContestRow['positions'][number];

/**
 * Concursos (órgão + banca + ano) e os cargos de cada um. O cargo é editado dentro do concurso
 * (não tem tela própria). Unicidade sem diferenciar maiúsculas: concurso por (órgão, ano, nome),
 * cargo por (concurso, nome, ênfase).
 */
@Injectable()
export class ContestsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<ContestDto[]> {
    const rows = await this.prisma.contest.findMany({
      orderBy: [{ year: 'desc' }, { name: 'asc' }],
      include: CONTEST_INCLUDE,
    });
    return rows.map(toContestDto);
  }

  async create(dto: CreateContestDto): Promise<ContestDto> {
    await this.assertParents(dto.agencyId, dto.boardId);
    const name = cleanRequired(dto.name);
    await this.assertUniqueContest(dto.agencyId, dto.year, name);
    const row = await this.prisma.contest.create({
      data: { agencyId: dto.agencyId, boardId: dto.boardId, year: dto.year, name, noticeUrl: clean(dto.noticeUrl) },
      include: CONTEST_INCLUDE,
    });
    return toContestDto(row);
  }

  async update(id: string, dto: UpdateContestDto): Promise<ContestDto> {
    const current = await this.findContest(id);
    // Trocar órgão/banca só para itens ativos; manter o atual vale mesmo se ele foi arquivado depois
    if (dto.agencyId && dto.agencyId !== current.agencyId) await this.assertParents(dto.agencyId, undefined);
    if (dto.boardId && dto.boardId !== current.boardId) await this.assertParents(undefined, dto.boardId);
    const name = dto.name ? cleanRequired(dto.name) : current.name;
    await this.assertUniqueContest(dto.agencyId ?? current.agencyId, dto.year ?? current.year, name, id);
    const row = await this.prisma.contest.update({
      where: { id },
      data: {
        agencyId: dto.agencyId,
        boardId: dto.boardId,
        year: dto.year,
        name,
        noticeUrl: dto.noticeUrl === undefined ? undefined : clean(dto.noticeUrl),
      },
      include: CONTEST_INCLUDE,
    });
    return toContestDto(row);
  }

  async setArchived(id: string, archived: boolean): Promise<ContestDto> {
    await this.findContest(id);
    const row = await this.prisma.contest.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
      include: CONTEST_INCLUDE,
    });
    return toContestDto(row);
  }

  async remove(id: string): Promise<void> {
    const contest = await this.findContest(id);
    assertNoDependents({ positions: contest.positions.length });
    await this.prisma.contest.delete({ where: { id } });
  }

  // ---------------------------------------------------------------------------
  // Cargos
  // ---------------------------------------------------------------------------

  async addPosition(contestId: string, dto: CreatePositionDto): Promise<PositionDto> {
    const contest = await this.findContest(contestId);
    assertActive(contest, 'Contest');
    const name = cleanRequired(dto.name);
    const specialty = clean(dto.specialty);
    await this.assertUniquePosition(contestId, name, specialty);
    const row = await this.prisma.position.create({
      data: { contestId, name, specialty, level: dto.level, area: clean(dto.area) },
      include: { _count: { select: { exams: true } } },
    });
    return toPositionDto(row);
  }

  async updatePosition(id: string, dto: UpdatePositionDto): Promise<PositionDto> {
    const current = await this.findPosition(id);
    const name = dto.name ? cleanRequired(dto.name) : current.name;
    const specialty = dto.specialty === undefined ? current.specialty : clean(dto.specialty);
    await this.assertUniquePosition(current.contestId, name, specialty, id);
    const row = await this.prisma.position.update({
      where: { id },
      data: { name, specialty, level: dto.level, area: dto.area === undefined ? undefined : clean(dto.area) },
      include: { _count: { select: { exams: true } } },
    });
    return toPositionDto(row);
  }

  async setPositionArchived(id: string, archived: boolean): Promise<PositionDto> {
    await this.findPosition(id);
    const row = await this.prisma.position.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
      include: { _count: { select: { exams: true } } },
    });
    return toPositionDto(row);
  }

  async removePosition(id: string): Promise<void> {
    const position = await this.findPosition(id);
    assertNoDependents({ exams: position._count.exams });
    await this.prisma.position.delete({ where: { id } });
  }

  // ---------------------------------------------------------------------------

  private async findContest(id: string): Promise<ContestRow> {
    const row = await this.prisma.contest.findUnique({ where: { id }, include: CONTEST_INCLUDE });
    if (!row) throw notFound('Contest');
    return row;
  }

  private async findPosition(id: string): Promise<PositionRow> {
    const row = await this.prisma.position.findUnique({ where: { id }, include: { _count: { select: { exams: true } } } });
    if (!row) throw notFound('Position');
    return row;
  }

  private async assertParents(agencyId: string | undefined, boardId: string | undefined): Promise<void> {
    if (agencyId) {
      const agency = await this.prisma.agency.findUnique({ where: { id: agencyId } });
      if (!agency) throw notFound('Agency');
      assertActive(agency, 'Agency');
    }
    if (boardId) {
      const board = await this.prisma.examBoard.findUnique({ where: { id: boardId } });
      if (!board) throw notFound('Exam board');
      assertActive(board, 'Exam board');
    }
  }

  private async assertUniqueContest(agencyId: string, year: number, name: string, exceptId?: string): Promise<void> {
    const other = await this.prisma.contest.findFirst({
      where: {
        agencyId,
        year,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (other) throw duplicate('A contest with this name, agency and year');
  }

  private async assertUniquePosition(
    contestId: string,
    name: string,
    specialty: string | null,
    exceptId?: string,
  ): Promise<void> {
    const other = await this.prisma.position.findFirst({
      where: {
        contestId,
        name: { equals: name, mode: 'insensitive' },
        specialty: specialty === null ? null : { equals: specialty, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (other) throw duplicate('A position with this name and specialty in this contest');
  }
}

function toPositionDto(row: PositionRow): PositionDto {
  return {
    id: row.id,
    contestId: row.contestId,
    name: row.name,
    specialty: row.specialty,
    level: row.level,
    area: row.area,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    examCount: row._count.exams,
  };
}

function toContestDto(row: ContestRow): ContestDto {
  return {
    id: row.id,
    agencyId: row.agencyId,
    boardId: row.boardId,
    agency: { id: row.agency.id, label: row.agency.acronym ?? row.agency.name },
    board: { id: row.board.id, label: row.board.acronym },
    year: row.year,
    name: row.name,
    noticeUrl: row.noticeUrl,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    positions: row.positions.map(toPositionDto),
    examCount: row.positions.reduce((sum, p) => sum + p._count.exams, 0),
  };
}
