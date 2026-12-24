import { Injectable } from '@nestjs/common';
import type { Agency } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AgencyDto, CreateAgencyDto, UpdateAgencyDto } from './catalog.dto.js';
import { assertNoDependents, clean, cleanRequired, duplicate, notFound } from './catalog.utils.js';

type AgencyRow = Agency & { _count: { contests: number } };

/** Órgãos (Transpetro, Banco do Brasil, TRT…). Nome único sem diferenciar maiúsculas. */
@Injectable()
export class AgenciesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<AgencyDto[]> {
    const rows = await this.prisma.agency.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { contests: true } } },
    });
    return rows.map(toDto);
  }

  async create(dto: CreateAgencyDto): Promise<AgencyDto> {
    const name = cleanRequired(dto.name);
    await this.assertUniqueName(name);
    const row = await this.prisma.agency.create({
      data: { name, acronym: clean(dto.acronym), sphere: dto.sphere },
      include: { _count: { select: { contests: true } } },
    });
    return toDto(row);
  }

  async update(id: string, dto: UpdateAgencyDto): Promise<AgencyDto> {
    await this.find(id);
    const name = dto.name ? cleanRequired(dto.name) : undefined;
    if (name) await this.assertUniqueName(name, id);
    const row = await this.prisma.agency.update({
      where: { id },
      data: {
        name,
        acronym: dto.acronym === undefined ? undefined : clean(dto.acronym),
        sphere: dto.sphere,
      },
      include: { _count: { select: { contests: true } } },
    });
    return toDto(row);
  }

  async setArchived(id: string, archived: boolean): Promise<AgencyDto> {
    await this.find(id);
    const row = await this.prisma.agency.update({
      where: { id },
      data: { archivedAt: archived ? new Date() : null },
      include: { _count: { select: { contests: true } } },
    });
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    const agency = await this.find(id);
    assertNoDependents({ contests: agency._count.contests });
    await this.prisma.agency.delete({ where: { id } });
  }

  private async find(id: string): Promise<AgencyRow> {
    const row = await this.prisma.agency.findUnique({
      where: { id },
      include: { _count: { select: { contests: true } } },
    });
    if (!row) throw notFound('Agency');
    return row;
  }

  private async assertUniqueName(name: string, exceptId?: string): Promise<void> {
    const other = await this.prisma.agency.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    if (other) throw duplicate('An agency with this name');
  }
}

function toDto(row: AgencyRow): AgencyDto {
  return {
    id: row.id,
    name: row.name,
    acronym: row.acronym,
    sphere: row.sphere,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    contestCount: row._count.contests,
  };
}
