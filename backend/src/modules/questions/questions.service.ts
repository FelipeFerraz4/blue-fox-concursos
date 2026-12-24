import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { QuestionStatus, QuestionType } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import { clean, duplicate, notFound, toDateOnly } from '../catalog/catalog.utils.js';
import { branchWhere } from '../topics/topic-path.js';
import { previewText, questionFingerprint } from './question-fingerprint.js';
import {
  LETTERS,
  TRUE_FALSE_ANSWERS,
  type ExamLinkView,
  type ListQuestionsQuery,
  type QuestionDto,
  type QuestionPageDto,
  type QuestionSummaryDto,
  type SaveQuestionDto,
} from './questions.dto.js';

/** Quem está salvando: o papel decide o status inicial e quem pode mudar o status. */
export interface Actor {
  sub: string;
  roles: string[];
}

const EXAM_LABEL_SELECT = {
  id: true,
  date: true,
  code: true,
  archivedAt: true,
  position: {
    select: {
      name: true,
      specialty: true,
      contest: { select: { name: true, year: true, agency: { select: { name: true, acronym: true } } } },
    },
  },
} satisfies Prisma.ExamSelect;

const QUESTION_INCLUDE = {
  baseText: { include: { _count: { select: { questions: true } } } },
  alternatives: { orderBy: { letter: 'asc' } },
  topics: true,
  exams: { orderBy: { number: 'asc' }, include: { exam: { select: EXAM_LABEL_SELECT } } },
} satisfies Prisma.QuestionInclude;

type QuestionRow = Prisma.QuestionGetPayload<{ include: typeof QUESTION_INCLUDE }>;
type ExamLabelRow = Prisma.ExamGetPayload<{ select: typeof EXAM_LABEL_SELECT }>;
type TopicNode = { id: string; name: string; parentId: string | null; archivedAt: Date | null };

/**
 * Banco de questões. Regras (todas aqui, não só no formulário):
 * - múltipla escolha: 2 a 5 alternativas a partir de A, sem pular letra; gabarito = uma das letras;
 * - certo/errado: sem alternativas; gabarito C ou E;
 * - gabarito vazio só em questão anulada;
 * - 1 a 5 temas, exatamente um principal; não se liga tema/prova arquivado novo;
 * - número da questão único em cada prova;
 * - questão igual (impressão digital) já cadastrada → 409 DUPLICATE_QUESTION com o id da existente;
 * - criada por admin entra APPROVED; por editor, PENDING. Só o admin muda o status.
 */
@Injectable()
export class QuestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListQuestionsQuery): Promise<QuestionPageDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.QuestionWhereInput = {
      status: query.status,
      type: query.type,
      ...(query.search?.trim() ? { statement: { contains: query.search.trim(), mode: 'insensitive' } } : {}),
    };
    if (query.topicId) {
      const topic = await this.prisma.topic.findUnique({ where: { id: query.topicId } });
      if (!topic) throw notFound('Topic');
      where.topics = { some: { topic: branchWhere(topic.path) } };
    }

    let rows: QuestionRow[];
    let total: number;
    if (query.examId) {
      // Filtrando por prova, a ordem é a da prova (número da questão)
      const linkWhere: Prisma.ExamQuestionWhereInput = { examId: query.examId, question: where };
      [total, rows] = await Promise.all([
        this.prisma.examQuestion.count({ where: linkWhere }),
        this.prisma.examQuestion
          .findMany({
            where: linkWhere,
            orderBy: { number: 'asc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
            include: { question: { include: QUESTION_INCLUDE } },
          })
          .then((links) => links.map((l) => l.question)),
      ]);
    } else {
      [total, rows] = await Promise.all([
        this.prisma.question.count({ where }),
        this.prisma.question.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
          include: QUESTION_INCLUDE,
        }),
      ]);
    }
    const topics = await this.topicIndex();
    return { items: rows.map((r) => toSummary(r, topics)), total, page, pageSize };
  }

  async get(id: string): Promise<QuestionDto> {
    return toDto(await this.find(id), await this.topicIndex());
  }

  async create(dto: SaveQuestionDto, actor: Actor): Promise<QuestionDto> {
    const data = await this.validate(dto, null);
    const status = actor.roles.includes(KeycloakRole.QUIZ_ADMIN) ? QuestionStatus.APPROVED : QuestionStatus.PENDING;
    const id = await this.prisma.$transaction(async (tx) => {
      const baseText = data.baseText ? await tx.baseText.create({ data: data.baseText }) : null;
      const question = await tx.question.create({
        data: {
          type: dto.type,
          statement: data.statement,
          baseTextId: baseText?.id ?? null,
          answer: data.answer,
          annulled: dto.annulled,
          explanation: data.explanation,
          status,
          fingerprint: data.fingerprint,
          createdById: actor.sub,
          alternatives: { create: data.alternatives },
          topics: { create: data.topics },
          exams: { create: data.exams },
        },
      });
      return question.id;
    });
    return this.get(id);
  }

  async update(id: string, dto: SaveQuestionDto): Promise<QuestionDto> {
    const current = await this.find(id);
    const data = await this.validate(dto, current);
    await this.prisma.$transaction(async (tx) => {
      let baseTextId = current.baseTextId;
      if (data.baseText && current.baseTextId) {
        // Texto compartilhado: a edição vale para todas as questões que o usam
        await tx.baseText.update({ where: { id: current.baseTextId }, data: data.baseText });
      } else if (data.baseText) {
        baseTextId = (await tx.baseText.create({ data: data.baseText })).id;
      } else {
        baseTextId = null;
      }
      await tx.alternative.deleteMany({ where: { questionId: id } });
      await tx.questionTopic.deleteMany({ where: { questionId: id } });
      await tx.examQuestion.deleteMany({ where: { questionId: id } });
      await tx.question.update({
        where: { id },
        data: {
          type: dto.type,
          statement: data.statement,
          baseTextId,
          answer: data.answer,
          annulled: dto.annulled,
          explanation: data.explanation,
          fingerprint: data.fingerprint,
          alternatives: { create: data.alternatives },
          topics: { create: data.topics },
          exams: { create: data.exams },
        },
      });
      if (current.baseTextId && !baseTextId) await deleteOrphanBaseText(tx, current.baseTextId);
    });
    return this.get(id);
  }

  async setStatus(id: string, status: QuestionStatus): Promise<QuestionDto> {
    await this.find(id);
    await this.prisma.question.update({ where: { id }, data: { status } });
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    const current = await this.find(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.question.delete({ where: { id } });
      if (current.baseTextId) await deleteOrphanBaseText(tx, current.baseTextId);
    });
  }

  // ---------------------------------------------------------------------------

  private async find(id: string): Promise<QuestionRow> {
    const row = await this.prisma.question.findUnique({ where: { id }, include: QUESTION_INCLUDE });
    if (!row) throw notFound('Question');
    return row;
  }

  private async topicIndex(): Promise<Map<string, TopicNode>> {
    const topics = await this.prisma.topic.findMany({ select: { id: true, name: true, parentId: true, archivedAt: true } });
    return new Map(topics.map((t) => [t.id, t]));
  }

  /** Valida e normaliza o corpo; current = questão sendo editada (null ao criar). */
  private async validate(dto: SaveQuestionDto, current: QuestionRow | null) {
    const statement = dto.statement.trim();
    if (!statement) throw invalid('The statement is empty.');

    // Alternativas e gabarito
    const alternatives = dto.alternatives.map((a) => ({ letter: a.letter, text: a.text.trim() }));
    if (dto.type === QuestionType.MULTIPLE_CHOICE) {
      if (alternatives.length < 2) throw invalid('Multiple choice needs at least 2 alternatives.');
      alternatives.forEach((a, i) => {
        if (a.letter !== LETTERS[i]) throw invalid('Alternatives must be in order, starting at A, without gaps.');
        if (!a.text) throw invalid(`Alternative ${a.letter} is empty.`);
      });
    } else if (alternatives.length) {
      throw invalid('True/false questions have no alternatives.');
    }
    const answer = dto.answer ?? null;
    if (answer === null && !dto.annulled) throw invalid('Only annulled questions may have no answer.');
    if (answer !== null) {
      const valid: readonly string[] =
        dto.type === QuestionType.MULTIPLE_CHOICE ? alternatives.map((a) => a.letter) : TRUE_FALSE_ANSWERS;
      if (!valid.includes(answer)) throw invalid(`Answer must be one of: ${valid.join(', ')}.`);
    }

    // Temas
    const topicIds = dto.topics.map((t) => t.topicId);
    if (new Set(topicIds).size !== topicIds.length) throw invalid('A topic is repeated.');
    if (dto.topics.filter((t) => t.isPrimary).length !== 1) throw invalid('Exactly one topic must be primary.');
    const keptTopics = new Set(current?.topics.map((t) => t.topicId) ?? []);
    const topics = await this.prisma.topic.findMany({ where: { id: { in: topicIds } } });
    if (topics.length !== topicIds.length) throw notFound('Topic');
    if (topics.some((t) => t.archivedAt && !keptTopics.has(t.id))) throw parentArchived('Topic');

    // Provas
    const examIds = dto.exams.map((e) => e.examId);
    if (new Set(examIds).size !== examIds.length) throw invalid('An exam is repeated.');
    const keptExams = new Set(current?.exams.map((e) => e.examId) ?? []);
    const exams = await this.prisma.exam.findMany({ where: { id: { in: examIds } }, select: EXAM_LABEL_SELECT });
    if (exams.length !== examIds.length) throw notFound('Exam');
    if (exams.some((e) => e.archivedAt && !keptExams.has(e.id))) throw parentArchived('Exam');
    for (const link of dto.exams) {
      const variant = clean(link.variant) ?? '';
      const others = await this.prisma.examQuestion.findMany({
        where: { examId: link.examId, number: link.number, ...(current ? { questionId: { not: current.id } } : {}) },
        select: { variant: true },
      });
      const exam = exams.find((e) => e.id === link.examId);
      const where = exam ? examLabel(exam) : 'this exam';
      if (others.some((o) => o.variant === variant)) {
        throw duplicate(`Question number ${link.number}${variant ? ` (${variant})` : ''} in ${where}`);
      }
      // Um número é comum ou só tem versões: nunca os dois
      if (others.length > 0 && (variant === '') !== others.every((o) => o.variant === '')) {
        throw invalid(
          variant
            ? `Question ${link.number} is common to every version of ${where}; it cannot have a version.`
            : `Question ${link.number} has versions in ${where}; choose the version.`,
        );
      }
    }

    // Texto-base e duplicata
    const baseText = dto.baseText?.content.trim()
      ? { title: clean(dto.baseText.title), content: dto.baseText.content.trim(), source: clean(dto.baseText.source) }
      : null;
    const fingerprint = questionFingerprint({ statement, baseText: baseText?.content, alternatives });
    const same = await this.prisma.question.findFirst({
      where: { fingerprint, ...(current ? { id: { not: current.id } } : {}) },
      select: { id: true },
    });
    if (same) {
      throw new ConflictException({
        statusCode: 409,
        code: 'DUPLICATE_QUESTION',
        message: 'An identical question already exists.',
        existingId: same.id,
      });
    }

    return {
      statement,
      answer,
      explanation: dto.explanation?.trim() || null, // Markdown: mantém as quebras de linha
      baseText,
      fingerprint,
      alternatives,
      topics: dto.topics.map((t) => ({ topicId: t.topicId, isPrimary: t.isPrimary })),
      exams: dto.exams.map((e) => ({
        examId: e.examId,
        number: e.number,
        section: clean(e.section),
        variant: clean(e.variant) ?? '',
      })),
    };
  }
}

async function deleteOrphanBaseText(tx: Prisma.TransactionClient, baseTextId: string): Promise<void> {
  const users = await tx.question.count({ where: { baseTextId } });
  if (!users) await tx.baseText.delete({ where: { id: baseTextId } });
}

function invalid(message: string): BadRequestException {
  return new BadRequestException({ statusCode: 400, code: 'INVALID_QUESTION', message });
}

function parentArchived(what: string): BadRequestException {
  return new BadRequestException({ statusCode: 400, code: 'PARENT_ARCHIVED', message: `${what} is archived.` });
}

/** "Tecnologia da Informação › Banco de Dados › SQL" */
export function topicLabel(id: string, index: Map<string, TopicNode>): string {
  const names: string[] = [];
  let node = index.get(id);
  while (node && names.length < 50) {
    names.unshift(node.name);
    node = node.parentId ? index.get(node.parentId) : undefined;
  }
  return names.join(' › ');
}

function examLabel(exam: ExamLabelRow): string {
  const { position } = exam;
  const { contest } = position;
  const [y, m, d] = toDateOnly(exam.date).split('-');
  const agency = contest.agency.acronym ?? contest.agency.name;
  const pos = position.specialty ? `${position.name} · ${position.specialty}` : position.name;
  return `${agency} · ${contest.name} (${contest.year}) · ${pos} · ${d}/${m}/${y}${exam.code ? ` · caderno ${exam.code}` : ''}`;
}

function examLinks(row: QuestionRow): ExamLinkView[] {
  return row.exams.map((l) => ({
    examId: l.examId,
    number: l.number,
    section: l.section,
    variant: l.variant || null,
    label: examLabel(l.exam),
  }));
}

function toSummary(row: QuestionRow, topics: Map<string, TopicNode>): QuestionSummaryDto {
  const primary = row.topics.find((t) => t.isPrimary);
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    annulled: row.annulled,
    answer: row.answer,
    preview: previewText(row.statement),
    primaryTopic: primary ? { id: primary.topicId, label: topicLabel(primary.topicId, topics) } : null,
    topicCount: row.topics.length,
    exams: examLinks(row),
    hasBaseText: !!row.baseTextId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDto(row: QuestionRow, topics: Map<string, TopicNode>): QuestionDto {
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    statement: row.statement,
    baseText: row.baseText
      ? {
          id: row.baseText.id,
          title: row.baseText.title,
          content: row.baseText.content,
          source: row.baseText.source,
          questionCount: row.baseText._count.questions,
        }
      : null,
    alternatives: row.alternatives.map((a) => ({ letter: a.letter, text: a.text })),
    answer: row.answer,
    annulled: row.annulled,
    explanation: row.explanation,
    topics: [...row.topics]
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
      .map((t) => ({
        topicId: t.topicId,
        isPrimary: t.isPrimary,
        label: topicLabel(t.topicId, topics),
        archived: !!topics.get(t.topicId)?.archivedAt,
      })),
    exams: examLinks(row),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

