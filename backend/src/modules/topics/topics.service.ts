import { BadRequestException, Injectable } from '@nestjs/common';
import type { Prisma, Topic } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { assertActive, assertNoDependents, cleanRequired, duplicate, notFound } from '../catalog/catalog.utils.js';
import type { CreateTopicDto, MergeTopicDto, MoveTopicDto, RenameTopicDto, TopicDto } from './topics.dto.js';
import { childPath, inBranch, slugify } from './topic-path.js';

type Tx = Prisma.TransactionClient;
type TopicRow = Topic & { _count: { questions: number; children: number } };

const COUNTS = { _count: { select: { questions: true, children: true } } } as const;

/**
 * Árvore de temas. Unicidade = path (irmãos não podem ter o mesmo slug, sem diferenciar acento e
 * maiúsculas). Renomear/mover recalcula o path e a profundidade de todo o ramo numa transação.
 */
@Injectable()
export class TopicsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<TopicDto[]> {
    const [rows, branch] = await Promise.all([
      this.prisma.topic.findMany({ orderBy: [{ depth: 'asc' }, { order: 'asc' }, { name: 'asc' }], include: COUNTS }),
      // Questões distintas (não arquivadas) em cada ramo: o tema e todos os descendentes
      this.prisma.$queryRaw<{ id: string; n: number }[]>`
        SELECT a.id, COUNT(DISTINCT qt."questionId")::int AS n
        FROM topics a
        JOIN topics d ON d.path = a.path OR d.path LIKE a.path || '/%'
        JOIN question_topics qt ON qt."topicId" = d.id
        JOIN questions q ON q.id = qt."questionId" AND q.status <> 'ARCHIVED'
        GROUP BY a.id`,
    ]);
    const counts = new Map(branch.map((b) => [b.id, b.n]));
    return rows.map((r) => toDto(r, counts.get(r.id) ?? 0));
  }

  async create(dto: CreateTopicDto): Promise<TopicDto> {
    const name = cleanRequired(dto.name);
    const parent = dto.parentId ? await this.find(dto.parentId) : null;
    if (parent) assertActive(parent, 'Parent topic');
    const slug = slugify(name);
    const path = childPath(parent?.path ?? null, slug);
    await this.assertFreePath(path);
    const order = await this.prisma.topic.count({ where: { parentId: parent?.id ?? null } });
    const row = await this.prisma.topic.create({
      data: { name, slug, path, parentId: parent?.id ?? null, depth: parent ? parent.depth + 1 : 0, order },
      include: COUNTS,
    });
    return toDto(row, 0);
  }

  async rename(id: string, dto: RenameTopicDto): Promise<TopicDto> {
    const topic = await this.find(id);
    const name = cleanRequired(dto.name);
    const slug = slugify(name);
    if (slug !== topic.slug) {
      const parentPath = topic.path.slice(0, topic.path.length - topic.slug.length - 1) || null;
      const path = childPath(parentPath, slug);
      await this.assertFreePath(path);
      await this.prisma.$transaction(async (tx) => {
        await relocateBranch(tx, topic, path, topic.depth);
        await tx.topic.update({ where: { id }, data: { name, slug } });
      });
    } else {
      await this.prisma.topic.update({ where: { id }, data: { name } });
    }
    return this.findDto(id);
  }

  async move(id: string, dto: MoveTopicDto): Promise<TopicDto> {
    const topic = await this.find(id);
    if (dto.parentId === topic.parentId) return this.findDto(id);
    const parent = dto.parentId ? await this.find(dto.parentId) : null;
    if (parent && inBranch(topic.path, parent.path)) {
      throw new BadRequestException({ statusCode: 400, code: 'INVALID_MOVE', message: 'A topic cannot be moved into its own branch.' });
    }
    if (parent) assertActive(parent, 'Parent topic');
    const path = childPath(parent?.path ?? null, topic.slug);
    await this.assertFreePath(path);
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.topic.count({ where: { parentId: parent?.id ?? null } });
      await relocateBranch(tx, topic, path, parent ? parent.depth + 1 : 0);
      await tx.topic.update({ where: { id }, data: { parentId: parent?.id ?? null, order } });
    });
    return this.findDto(id);
  }

  /**
   * Mescla a origem no destino: as questões passam para o destino (sem duplicar o vínculo; se a
   * origem era o tema principal, o destino vira principal), os filhos passam a ser filhos do destino
   * e a origem é excluída.
   */
  async merge(id: string, dto: MergeTopicDto): Promise<TopicDto> {
    const source = await this.find(id);
    const target = await this.find(dto.targetId);
    if (source.id === target.id || inBranch(source.path, target.path)) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'INVALID_MERGE',
        message: 'A topic cannot be merged into itself or into its own branch.',
      });
    }
    const children = await this.prisma.topic.findMany({ where: { parentId: source.id } });
    for (const child of children) await this.assertFreePath(childPath(target.path, child.slug));

    await this.prisma.$transaction(async (tx) => {
      let order = await tx.topic.count({ where: { parentId: target.id } });
      for (const child of children) {
        await relocateBranch(tx, child, childPath(target.path, child.slug), target.depth + 1);
        await tx.topic.update({ where: { id: child.id }, data: { parentId: target.id, order: order++ } });
      }
      const links = await tx.questionTopic.findMany({ where: { topicId: source.id } });
      const already = new Set(
        (await tx.questionTopic.findMany({
          where: { topicId: target.id, questionId: { in: links.map((l) => l.questionId) } },
          select: { questionId: true },
        })).map((l) => l.questionId),
      );
      for (const link of links) {
        if (already.has(link.questionId)) {
          if (link.isPrimary) {
            await tx.questionTopic.update({
              where: { questionId_topicId: { questionId: link.questionId, topicId: target.id } },
              data: { isPrimary: true },
            });
          }
          await tx.questionTopic.delete({ where: { questionId_topicId: { questionId: link.questionId, topicId: source.id } } });
        } else {
          await tx.questionTopic.update({
            where: { questionId_topicId: { questionId: link.questionId, topicId: source.id } },
            data: { topicId: target.id },
          });
        }
      }
      await tx.topic.delete({ where: { id: source.id } });
    });
    return this.findDto(target.id);
  }

  async setArchived(id: string, archived: boolean): Promise<TopicDto> {
    await this.find(id);
    await this.prisma.topic.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
    return this.findDto(id);
  }

  async remove(id: string): Promise<void> {
    const topic = await this.find(id);
    assertNoDependents({ topics: topic._count.children, questions: topic._count.questions });
    await this.prisma.topic.delete({ where: { id } });
  }

  private async find(id: string): Promise<TopicRow> {
    const row = await this.prisma.topic.findUnique({ where: { id }, include: COUNTS });
    if (!row) throw notFound('Topic');
    return row;
  }

  private async findDto(id: string): Promise<TopicDto> {
    const all = await this.list();
    const dto = all.find((t) => t.id === id);
    if (!dto) throw notFound('Topic');
    return dto;
  }

  private async assertFreePath(path: string): Promise<void> {
    const other = await this.prisma.topic.findUnique({ where: { path } });
    if (other) throw duplicate(`A topic named "${other.name}" in this place`);
  }
}

/**
 * Troca o prefixo do path do tema e de todos os descendentes (e ajusta a profundidade).
 * O path dos descendentes é "<path antigo>/..." → "<path novo>/...".
 */
async function relocateBranch(tx: Tx, topic: Pick<Topic, 'id' | 'path' | 'depth'>, newPath: string, newDepth: number): Promise<void> {
  const delta = newDepth - topic.depth;
  await tx.$executeRaw`
    UPDATE topics
    SET path = ${newPath} || substring(path from ${topic.path.length + 1}::int),
        depth = depth + ${delta}::int,
        "updatedAt" = now()
    WHERE path LIKE ${`${topic.path}/%`}`;
  await tx.topic.update({ where: { id: topic.id }, data: { path: newPath, depth: newDepth } });
}

function toDto(row: TopicRow, branchQuestionCount: number): TopicDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentId: row.parentId,
    path: row.path,
    depth: row.depth,
    order: row.order,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    childCount: row._count.children,
    questionCount: row._count.questions,
    branchQuestionCount,
  };
}
