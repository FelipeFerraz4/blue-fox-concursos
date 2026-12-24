import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';

/** Tira espaços das pontas e repetidos no meio; texto vazio vira null (campos opcionais). */
export function clean(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const v = value.replace(/\s+/g, ' ').trim();
  return v.length ? v : null;
}

/** Versão para campos obrigatórios (o DTO já garante que não vem vazio). */
export function cleanRequired(value: string): string {
  return clean(value) ?? '';
}

/** 409 com code DUPLICATE: o front mostra "Já existe …". */
export function duplicate(what: string): ConflictException {
  return new ConflictException({ statusCode: 409, code: 'DUPLICATE', message: `${what} already exists.` });
}

/**
 * Exclusão só sem dependentes. Com dependentes: 409 com code HAS_DEPENDENTS e as contagens,
 * para o front explicar ("2 concursos usam esta banca") e oferecer arquivar.
 */
export function assertNoDependents(dependents: Record<string, number>): void {
  const used = Object.fromEntries(Object.entries(dependents).filter(([, n]) => n > 0));
  if (Object.keys(used).length) {
    throw new ConflictException({
      statusCode: 409,
      code: 'HAS_DEPENDENTS',
      message: 'This item is in use and cannot be deleted. Archive it instead.',
      dependents: used,
    });
  }
}

export function notFound(what: string): NotFoundException {
  return new NotFoundException(`${what} not found.`);
}

/** Não se cria nada novo debaixo de um item arquivado (ex.: concurso numa banca arquivada). */
export function assertActive(entity: { archivedAt: Date | null }, what: string): void {
  if (entity.archivedAt) {
    throw new BadRequestException({ statusCode: 400, code: 'PARENT_ARCHIVED', message: `${what} is archived.` });
  }
}

/** Datas @db.Date: o Prisma devolve meia-noite UTC; a API fala YYYY-MM-DD. */
export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
