import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  AnswerKeyStatus,
  EducationLevel,
  GovernmentSphere,
  ImportBatchStatus,
  QuestionStatus,
  QuestionType,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import { normalizeText, previewText, questionFingerprint } from '../questions/question-fingerprint.js';
import type { Actor } from '../questions/questions.service.js';
import { childPath, slugify } from '../topics/topic-path.js';
import { mergeImportParts, validateImportPayload } from './import-validator.js';
import type {
  AnswerKeyDiffDto,
  BatchQuestionViewDto,
  ExistingExamItemDto,
  ImportBatchDetailDto,
  ImportBatchSummaryDto,
  ImportPreviewDto,
  PreviewQuestionDto,
  PreviewTopicMatchDto,
} from './imports.dto.js';
import {
  applyExamOverrides,
  questionKey,
  questionLabel,
  questionVariant,
  splitNameAcronym,
  type ImportExamOverrides,
  type ImportPayloadV1,
  type ImportSphere,
} from './imports.types.js';
import { buildZip } from './zip-builder.js';

type TopicRow = { id: string; name: string; slug: string; path: string; parentId: string | null; depth: number; archivedAt: Date | null };

const PROMPT_PLACEHOLDER = '<cole aqui a árvore de temas, ou escreva "vazia">';

@Injectable()
export class ImportsService {
  private readonly kitDir = join(process.cwd(), 'docs', 'kit-importacao');

  constructor(private readonly prisma: PrismaService) {}

  async getPrompt(): Promise<{ prompt: string; topicCount: number }> {
    const [template, treeText, topicCount] = await Promise.all([
      readFile(join(this.kitDir, 'PROMPT.md'), 'utf8'),
      this.formatActiveTopicTree(),
      this.prisma.topic.count({ where: { archivedAt: null } }),
    ]);
    const prompt = template.includes(PROMPT_PLACEHOLDER)
      ? template.replace(PROMPT_PLACEHOLDER, treeText)
      : `${template.trimEnd()}\n\n${treeText}\n`;
    return { prompt, topicCount };
  }

  async getKitZip(): Promise<Buffer> {
    const [{ prompt }, files] = await Promise.all([this.getPrompt(), readdir(this.kitDir)]);
    const entries = await Promise.all(
      files.sort().map(async (name) => ({
        name: `kit-importacao/${name}`,
        content: name === 'PROMPT.md' ? prompt : await readFile(join(this.kitDir, name)),
      })),
    );
    return buildZip(entries);
  }

  async listExistingExams(): Promise<ExistingExamItemDto[]> {
    const exams = await this.prisma.exam.findMany({
      where: { archivedAt: null },
      orderBy: [{ position: { contest: { year: 'desc' } } }, { code: 'asc' }],
      include: {
        position: {
          include: {
            contest: { include: { board: true, agency: true } },
          },
        },
        _count: { select: { questions: true } },
        questions: { where: { variant: { not: '' } }, distinct: ['variant'], select: { variant: true } },
        importBatches: { where: { status: ImportBatchStatus.PENDING }, select: { id: true } },
      },
    });
    return exams.map((e) => ({
      id: e.id,
      board: e.position.contest.board.acronym,
      agency: e.position.contest.agency.acronym || e.position.contest.agency.name,
      contest: e.position.contest.name,
      year: e.position.contest.year,
      code: e.code,
      specialty: e.position.specialty,
      answerKeyStatus: e.answerKeyStatus,
      questionCount: e._count.questions,
      variants: e.questions.map((q) => q.variant).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      hasPendingBatch: e.importBatches.length > 0,
    }));
  }

  async preview(parts: unknown[], overrides?: ImportExamOverrides): Promise<ImportPreviewDto> {
    const analysis = await this.analyze(parts, overrides);
    return analysis.preview;
  }

  async createImport(parts: unknown[], actor: Actor, overrides?: ImportExamOverrides): Promise<ImportBatchSummaryDto> {
    const analysis = await this.analyze(parts, overrides);
    if (!analysis.preview.valid || !analysis.payload) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'INVALID_IMPORT',
        message: 'O arquivo de importação contém erros.',
        errors: analysis.preview.errors,
      });
    }

    const payload = analysis.payload;
    const isAdmin = actor.roles.includes(KeycloakRole.QUIZ_ADMIN);
    const initialQuestionStatus = isAdmin ? QuestionStatus.APPROVED : QuestionStatus.PENDING;
    const initialBatchStatus = isAdmin ? ImportBatchStatus.APPROVED : ImportBatchStatus.PENDING;
    const targetAnswerKeyStatus =
      payload.prova.gabaritoTipo === 'DEFINITIVO' ? AnswerKeyStatus.FINAL : AnswerKeyStatus.PRELIMINARY;
    const examType =
      payload.prova.tipo === 'CERTO_ERRADO' ? QuestionType.TRUE_FALSE : QuestionType.MULTIPLE_CHOICE;

    const batchId = await this.prisma.$transaction(async (tx) => {
      const examId = await this.ensureExam(tx, payload);
      const topicMap = await this.ensureTopics(tx, payload);

      // Cria Textos-Base usados por questões novas
      const baseTextMap = new Map<string, string>();
      for (const bt of payload.textosBase ?? []) {
        const created = await tx.baseText.create({
          data: {
            title: bt.titulo?.trim() || null,
            content: bt.conteudo.trim(),
            needsImage: Boolean(bt.temImagem),
            pdfPage: bt.paginaPdf ?? null,
          },
        });
        baseTextMap.set(bt.ref, created.id);
      }

      let createdCount = 0;
      let linkedCount = 0;
      let updatedCount = 0;

      // Verifica se já existem questões ligadas a esta prova (para atualização de gabarito definitivo)
      const existingExamLinks = await tx.examQuestion.findMany({
        where: { examId },
        include: { question: true },
      });
      const existingByKey = new Map(existingExamLinks.map((l) => [questionKey(l.number, l.variant), l.question]));

      const batch = await tx.importBatch.create({
        data: {
          examId,
          submittedById: actor.sub,
          status: initialBatchStatus,
          answerKeyStatus: targetAnswerKeyStatus,
          totalQuestions: payload.questoes.length,
          createdCount: 0,
          linkedCount: 0,
          updatedCount: 0,
          approvedById: isAdmin ? actor.sub : null,
          approvedAt: isAdmin ? new Date() : null,
          rawPayload: payload as unknown as Prisma.InputJsonValue,
        },
      });

      const baseTextContentByRef = new Map((payload.textosBase ?? []).map((b) => [b.ref, b.conteudo]));

      for (const q of payload.questoes) {
        const variant = questionVariant(q);
        const existingOnExam = existingByKey.get(questionKey(q.numero, variant));
        if (existingOnExam) {
          // Atualização de gabarito (preliminar -> definitivo ou reenvio)
          const nextAnswer = q.anulada ? null : q.gabarito;
          if (existingOnExam.answer !== nextAnswer || existingOnExam.annulled !== q.anulada) {
            await tx.question.update({
              where: { id: existingOnExam.id },
              data: { answer: nextAnswer, annulled: q.anulada },
            });
            updatedCount++;
          }
          continue;
        }

        const alternatives = q.alternativas
          ? Object.entries(q.alternativas)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([letter, text]) => ({ letter, text: text.trim() }))
          : [];
        const baseTextContent = q.textoBase ? (baseTextContentByRef.get(q.textoBase) ?? null) : null;
        const fp = questionFingerprint({ statement: q.enunciado, baseText: baseTextContent, alternatives });

        const duplicate = await tx.question.findFirst({ where: { fingerprint: fp }, select: { id: true } });
        if (duplicate) {
          await tx.examQuestion.create({
            data: { examId, questionId: duplicate.id, number: q.numero, variant, section: q.secao?.trim() || null },
          });
          linkedCount++;
          continue;
        }

        const topicLinks = q.temas.map((t) => {
          const topicId = topicMap.get(normalizeTopicKey(t.caminho));
          if (!topicId) throw new Error(`Topic not resolved: ${t.caminho}`);
          return { topicId, isPrimary: t.principal };
        });

        await tx.question.create({
          data: {
            type: examType,
            statement: q.enunciado.trim(),
            baseTextId: q.textoBase ? (baseTextMap.get(q.textoBase) ?? null) : null,
            answer: q.anulada ? null : q.gabarito,
            annulled: q.anulada,
            status: initialQuestionStatus,
            fingerprint: fp,
            createdById: actor.sub,
            batchId: batch.id,
            needsImage: Boolean(q.temImagem),
            pdfPage: q.paginaPdf ?? null,
            importConfidence: q.confianca ?? 'alta',
            importNotes: q.observacoes?.trim() || null,
            alternatives: alternatives.length ? { create: alternatives } : undefined,
            topics: { create: topicLinks },
            exams: { create: { examId, number: q.numero, variant, section: q.secao?.trim() || null } },
          },
        });
        createdCount++;
      }

      await tx.importBatch.update({
        where: { id: batch.id },
        data: { createdCount, linkedCount, updatedCount },
      });

      if (targetAnswerKeyStatus === AnswerKeyStatus.FINAL) {
        await tx.exam.update({ where: { id: examId }, data: { answerKeyStatus: AnswerKeyStatus.FINAL } });
      }

      return batch.id;
    });

    const batches = await this.listBatches(actor, 'all');
    const created = batches.find((b) => b.id === batchId);
    if (!created) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Lote não encontrado.' });
    return created;
  }

  async listBatches(actor: Actor, scope: 'mine' | 'all'): Promise<ImportBatchSummaryDto[]> {
    const isAdmin = actor.roles.includes(KeycloakRole.QUIZ_ADMIN);
    const where: Prisma.ImportBatchWhereInput = scope === 'mine' || !isAdmin ? { submittedById: actor.sub } : {};

    const rows = await this.prisma.importBatch.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        exam: {
          include: {
            position: { include: { contest: { include: { agency: true, board: true } } } },
          },
        },
        questions: { where: { needsImage: true }, select: { id: true } },
      },
    });

    return rows.map((b) => ({
      id: b.id,
      status: b.status,
      answerKeyStatus: b.answerKeyStatus,
      totalQuestions: b.totalQuestions,
      createdCount: b.createdCount,
      linkedCount: b.linkedCount,
      updatedCount: b.updatedCount,
      pendingImagesCount: b.questions.length,
      submittedById: b.submittedById,
      approvedById: b.approvedById,
      approvedAt: b.approvedAt ? b.approvedAt.toISOString() : null,
      notes: b.notes,
      createdAt: b.createdAt.toISOString(),
      exam: {
        id: b.exam.id,
        code: b.exam.code,
        answerKeyStatus: b.exam.answerKeyStatus,
        label: formatExamLabel(b.exam),
      },
    }));
  }

  async getBatch(id: string, actor: Actor): Promise<ImportBatchDetailDto> {
    const isAdmin = actor.roles.includes(KeycloakRole.QUIZ_ADMIN);
    const batch = await this.prisma.importBatch.findUnique({
      where: { id },
      include: {
        exam: {
          include: {
            position: { include: { contest: { include: { agency: true, board: true } } } },
          },
        },
        questions: {
          orderBy: { createdAt: 'asc' },
          include: {
            baseText: true,
            alternatives: { orderBy: { letter: 'asc' } },
            topics: { include: { topic: true } },
            exams: { where: { examId: undefined } },
          },
        },
      },
    });
    if (!batch) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Lote não encontrado.' });
    }
    if (!isAdmin && batch.submittedById !== actor.sub) {
      throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Acesso negado a este lote.' });
    }

    const examLinks = await this.prisma.examQuestion.findMany({
      where: { examId: batch.examId, questionId: { in: batch.questions.map((q) => q.id) } },
    });
    const linkByQuestion = new Map(examLinks.map((l) => [l.questionId, l]));

    const allTopics = await this.prisma.topic.findMany({ select: { id: true, name: true, parentId: true } });
    const topicById = new Map(allTopics.map((t) => [t.id, t]));
    const topicLabel = (topicId: string): string => {
      const parts: string[] = [];
      let cur = topicById.get(topicId);
      while (cur) {
        parts.unshift(cur.name);
        cur = cur.parentId ? topicById.get(cur.parentId) : undefined;
      }
      return parts.join(' › ');
    };

    const questions: BatchQuestionViewDto[] = batch.questions
      .map((q) => {
        const link = linkByQuestion.get(q.id);
        return {
          id: q.id,
          number: link?.number ?? null,
          variant: link?.variant || null,
          section: link?.section ?? null,
          type: q.type,
          status: q.status,
          statement: q.statement,
          baseText: q.baseText
            ? {
                id: q.baseText.id,
                title: q.baseText.title,
                content: q.baseText.content,
                needsImage: q.baseText.needsImage,
                pdfPage: q.baseText.pdfPage,
              }
            : null,
          alternatives: q.alternatives.map((a) => ({ letter: a.letter, text: a.text })),
          answer: q.answer,
          annulled: q.annulled,
          needsImage: q.needsImage,
          pdfPage: q.pdfPage,
          importConfidence: q.importConfidence,
          importNotes: q.importNotes,
          topics: q.topics.map((t) => ({ id: t.topicId, label: topicLabel(t.topicId), isPrimary: t.isPrimary })),
        };
      })
      .sort((a, b) => (a.number ?? 9999) - (b.number ?? 9999) || (a.variant ?? '').localeCompare(b.variant ?? ''));

    return {
      id: batch.id,
      status: batch.status,
      answerKeyStatus: batch.answerKeyStatus,
      totalQuestions: batch.totalQuestions,
      createdCount: batch.createdCount,
      linkedCount: batch.linkedCount,
      updatedCount: batch.updatedCount,
      pendingImagesCount: questions.filter((q) => q.needsImage).length,
      submittedById: batch.submittedById,
      approvedById: batch.approvedById,
      approvedAt: batch.approvedAt ? batch.approvedAt.toISOString() : null,
      notes: batch.notes,
      createdAt: batch.createdAt.toISOString(),
      exam: {
        id: batch.exam.id,
        code: batch.exam.code,
        answerKeyStatus: batch.exam.answerKeyStatus,
        label: formatExamLabel(batch.exam),
      },
      questions,
    };
  }

  async attachQuestionImage(
    questionId: string,
    mediaId: string,
    target: 'statement' | 'baseText',
    caption?: string,
  ): Promise<{ ok: true }> {
    const question = await this.prisma.question.findUnique({
      where: { id: questionId },
      include: { baseText: true },
    });
    if (!question) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Questão não encontrada.' });
    }
    const markdownImg = `\n\n![${(caption || 'Figura').replace(/[[\]]/g, '')}](/api/media/${mediaId})`;

    if (target === 'baseText') {
      if (!question.baseText) {
        throw new BadRequestException({ statusCode: 400, code: 'NO_BASE_TEXT', message: 'Esta questão não possui texto-base.' });
      }
      await this.prisma.baseText.update({
        where: { id: question.baseText.id },
        data: { content: `${question.baseText.content}${markdownImg}`, needsImage: false },
      });
    } else {
      await this.prisma.question.update({
        where: { id: questionId },
        data: { statement: `${question.statement}${markdownImg}`, needsImage: false },
      });
    }
    return { ok: true };
  }

  async approveBatch(id: string, actor: Actor): Promise<ImportBatchDetailDto> {
    const batch = await this.prisma.importBatch.findUnique({ where: { id } });
    if (!batch) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Lote não encontrado.' });

    await this.prisma.$transaction([
      this.prisma.question.updateMany({
        where: { batchId: id, status: QuestionStatus.PENDING },
        data: { status: QuestionStatus.APPROVED },
      }),
      this.prisma.importBatch.update({
        where: { id },
        data: { status: ImportBatchStatus.APPROVED, approvedById: actor.sub, approvedAt: new Date() },
      }),
    ]);
    return this.getBatch(id, actor);
  }

  async rejectBatch(id: string, actor: Actor, notes?: string): Promise<ImportBatchDetailDto> {
    const batch = await this.prisma.importBatch.findUnique({ where: { id } });
    if (!batch) throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Lote não encontrado.' });

    await this.prisma.$transaction([
      this.prisma.question.updateMany({
        where: { batchId: id, status: QuestionStatus.PENDING },
        data: { status: QuestionStatus.ARCHIVED },
      }),
      this.prisma.importBatch.update({
        where: { id },
        data: {
          status: ImportBatchStatus.REJECTED,
          approvedById: actor.sub,
          approvedAt: new Date(),
          notes: notes?.trim() || null,
        },
      }),
    ]);
    return this.getBatch(id, actor);
  }

  async reviewQuestion(
    batchId: string,
    questionId: string,
    decision: 'APPROVED' | 'REJECTED',
    actor: Actor,
  ): Promise<ImportBatchDetailDto> {
    const question = await this.prisma.question.findFirst({ where: { id: questionId, batchId } });
    if (!question) {
      throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: 'Questão não encontrada neste lote.' });
    }
    const nextStatus = decision === 'APPROVED' ? QuestionStatus.APPROVED : QuestionStatus.ARCHIVED;
    await this.prisma.question.update({ where: { id: questionId }, data: { status: nextStatus } });

    const siblings = await this.prisma.question.findMany({ where: { batchId }, select: { status: true } });
    const allApproved = siblings.length > 0 && siblings.every((s) => s.status === QuestionStatus.APPROVED);
    const allRejected = siblings.length > 0 && siblings.every((s) => s.status === QuestionStatus.ARCHIVED);
    const anyPending = siblings.some((s) => s.status === QuestionStatus.PENDING);

    const batchStatus = allApproved
      ? ImportBatchStatus.APPROVED
      : allRejected
        ? ImportBatchStatus.REJECTED
        : anyPending
          ? ImportBatchStatus.PENDING
          : ImportBatchStatus.PARTIAL;

    await this.prisma.importBatch.update({
      where: { id: batchId },
      data: {
        status: batchStatus,
        approvedById: allApproved || allRejected ? actor.sub : null,
        approvedAt: allApproved || allRejected ? new Date() : null,
      },
    });
    return this.getBatch(batchId, actor);
  }

  private async analyze(
    parts: unknown[],
    overrides?: ImportExamOverrides,
  ): Promise<{ payload: ImportPayloadV1 | null; preview: ImportPreviewDto }> {
    const merged = mergeImportParts(parts);
    const errors = [...merged.errors];
    let warnings: string[] = [];

    if (merged.payload) {
      applyExamOverrides(merged.payload, overrides);
      const validation = validateImportPayload(merged.payload);
      errors.push(...validation.errors);
      warnings = validation.warnings;
    }

    if (!merged.payload || errors.length > 0) {
      return { payload: merged.payload, preview: { ...emptyPreview(merged.payload), errors, warnings } };
    }

    const payload = merged.payload;
    const p = payload.prova;
    const examType = p.tipo === 'CERTO_ERRADO' ? QuestionType.TRUE_FALSE : QuestionType.MULTIPLE_CHOICE;
    const answerKeyStatus = p.gabaritoTipo === 'DEFINITIVO' ? AnswerKeyStatus.FINAL : AnswerKeyStatus.PRELIMINARY;

    // Casamento com cadastros existentes
    const board = await findBoard(this.prisma, p);
    const agency = await findAgency(this.prisma, p);
    const missing = [
      p.bancaId && !board ? 'A banca escolhida não existe mais; escolha outra.' : null,
      p.orgaoId && !agency ? 'O órgão escolhido não existe mais; escolha outro.' : null,
    ].filter((e): e is string => e !== null);
    if (missing.length > 0) {
      return { payload, preview: { ...emptyPreview(payload), errors: missing, warnings } };
    }
    if (!board) {
      const b = splitNameAcronym(p.banca);
      warnings.push(`Banca nova será cadastrada: ${b.acronym}${b.name !== b.acronym ? ` (${b.name})` : ''}.`);
    }
    if (!agency) {
      const a = splitNameAcronym(p.orgao);
      warnings.push(
        `Órgão novo será cadastrado: ${a.acronym}${a.name !== a.acronym ? ` (${a.name})` : ''}, esfera ${SPHERE_LABELS[toSphere(p.esfera)]}` +
          (p.esfera ? '.' : ' (padrão).'),
      );
    }
    const contest =
      board && agency
        ? await this.prisma.contest.findFirst({
            where: {
              boardId: board.id,
              agencyId: agency.id,
              year: p.ano,
              name: { equals: p.concurso.trim(), mode: 'insensitive' },
            },
          })
        : null;
    const position = contest
      ? await this.prisma.position.findFirst({
          where: {
            contestId: contest.id,
            name: { equals: p.cargo.trim(), mode: 'insensitive' },
            specialty: p.enfase?.trim() ? { equals: p.enfase.trim(), mode: 'insensitive' } : null,
          },
        })
      : null;
    const exam = position
      ? await this.prisma.exam.findFirst({
          where: { positionId: position.id, code: { equals: p.numeroProva.trim(), mode: 'insensitive' } },
        })
      : null;

    // Casamento de temas
    const existingTopics = await this.prisma.topic.findMany({
      select: { id: true, name: true, slug: true, path: true, parentId: true, depth: true, archivedAt: true },
    });
    const existingTopicByNormPath = buildTopicPathLookup(existingTopics);
    const uniquePaths = new Set<string>();
    for (const q of payload.questoes) {
      for (const t of q.temas) uniquePaths.add(t.caminho.trim());
    }
    const topics: PreviewTopicMatchDto[] = [...uniquePaths].sort().map((path) => {
      const matched = existingTopicByNormPath.get(normalizeTopicKey(path)) ?? null;
      return { path, matchedTopicId: matched?.id ?? null, isNew: !matched };
    });

    // Questões já existentes na prova (para detectar atualização de gabarito definitivo)
    const existingExamLinks = exam
      ? await this.prisma.examQuestion.findMany({
          where: { examId: exam.id },
          include: { question: { select: { id: true, answer: true, annulled: true } } },
        })
      : [];
    const existingByKey = new Map(existingExamLinks.map((l) => [questionKey(l.number, l.variant), l.question]));

    // A regra "comum ou em todas as versões" vale também contra o que já está na prova
    const conflicts = findVariantConflicts(existingExamLinks, payload);
    if (conflicts.length > 0) {
      return { payload, preview: { ...emptyPreview(payload), errors: conflicts, warnings } };
    }

    // Fingerprints para detectar duplicatas em outras provas
    const baseTextByRef = new Map((payload.textosBase ?? []).map((b) => [b.ref, b.conteudo]));
    const fpByKey = new Map<string, string>();
    for (const q of payload.questoes) {
      const alts = q.alternativas
        ? Object.entries(q.alternativas).map(([letter, text]) => ({ letter, text }))
        : [];
      const fp = questionFingerprint({
        statement: q.enunciado,
        baseText: q.textoBase ? (baseTextByRef.get(q.textoBase) ?? null) : null,
        alternatives: alts,
      });
      fpByKey.set(questionKey(q.numero, questionVariant(q)), fp);
    }

    const dupRows = await this.prisma.question.findMany({
      where: { fingerprint: { in: [...fpByKey.values()] } },
      select: { id: true, fingerprint: true },
    });
    const dupByFp = new Map(dupRows.map((d) => [d.fingerprint, d.id]));

    const answerKeyDiffs: AnswerKeyDiffDto[] = [];
    const questions: PreviewQuestionDto[] = [];
    let newCount = 0;
    let linkedCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;
    let needsImageCount = 0;
    let lowConfidenceCount = 0;

    for (const q of payload.questoes) {
      const nextAnswer = q.anulada ? null : q.gabarito;
      const variant = questionVariant(q);
      const key = questionKey(q.numero, variant);
      const existingOnExam = existingByKey.get(key);
      const dupId = dupByFp.get(fpByKey.get(key)!) ?? null;

      let action: PreviewQuestionDto['action'] = 'create';
      if (existingOnExam) {
        if (existingOnExam.answer !== nextAnswer || existingOnExam.annulled !== q.anulada) {
          action = 'update';
          updatedCount++;
          answerKeyDiffs.push({
            questionId: existingOnExam.id,
            number: q.numero,
            variant: variant || null,
            previousAnswer: existingOnExam.answer,
            newAnswer: nextAnswer,
            previousAnnulled: existingOnExam.annulled,
            newAnnulled: q.anulada,
          });
        } else {
          action = 'unchanged';
          unchangedCount++;
        }
      } else if (dupId) {
        action = 'link';
        linkedCount++;
      } else {
        action = 'create';
        newCount++;
      }

      if (q.temImagem) needsImageCount++;
      if (q.confianca === 'baixa') lowConfidenceCount++;

      questions.push({
        number: q.numero,
        variant: variant || null,
        statementPreview: previewText(q.enunciado, 140),
        type: examType,
        answer: nextAnswer,
        annulled: q.anulada,
        needsImage: Boolean(q.temImagem),
        pdfPage: q.paginaPdf ?? null,
        confidence: q.confianca ?? 'alta',
        notes: q.observacoes ?? null,
        duplicateQuestionId: dupId,
        action,
      });
    }

    const isAnswerKeyUpdate = existingExamLinks.length > 0 && answerKeyStatus === AnswerKeyStatus.FINAL;

    return {
      payload,
      preview: {
        valid: true,
        errors: [],
        warnings,
        exam: {
          matchedExamId: exam?.id ?? null,
          boardName: board?.acronym ?? splitNameAcronym(p.banca).acronym,
          agencyName: agency?.acronym || agency?.name || splitNameAcronym(p.orgao).acronym,
          contestName: contest?.name ?? p.concurso.trim(),
          year: p.ano,
          positionName: position?.name ?? p.cargo.trim(),
          specialty: p.enfase?.trim() || null,
          code: p.numeroProva.trim(),
          date: p.data ?? null,
          questionType: examType,
          answerKeyStatus,
          variants: (p.versoes ?? []).map((v) => v.trim()),
          board: board
            ? { id: board.id, name: board.name, acronym: board.acronym }
            : { id: null, ...splitNameAcronym(p.banca) },
          agency: agency
            ? { id: agency.id, name: agency.name, acronym: agency.acronym ?? agency.name, sphere: agency.sphere }
            : { id: null, ...splitNameAcronym(p.orgao), sphere: toSphere(p.esfera) },
          sphereInformed: agency ? true : Boolean(p.esfera),
          durationMin: p.duracaoMin ?? null,
          deduced: merged.deduced,
          willCreate: {
            board: !board,
            agency: !agency,
            contest: !contest,
            position: !position,
            exam: !exam,
          },
        },
        isAnswerKeyUpdate,
        answerKeyDiffs,
        topics,
        questions,
        summary: {
          total: payload.questoes.length,
          newCount,
          linkedCount,
          updatedCount,
          unchangedCount,
          needsImageCount,
          lowConfidenceCount,
          newTopicsCount: topics.filter((t) => t.isNew).length,
        },
      },
    };
  }

  private async ensureExam(tx: Prisma.TransactionClient, payload: ImportPayloadV1): Promise<string> {
    const p = payload.prova;
    const examType = p.tipo === 'CERTO_ERRADO' ? QuestionType.TRUE_FALSE : QuestionType.MULTIPLE_CHOICE;

    let board = await findBoard(tx, p);
    if (!board) {
      board = await tx.examBoard.create({
        data: { ...splitNameAcronym(p.banca), defaultQuestionType: examType },
      });
    }

    let agency = await findAgency(tx, p);
    if (!agency) {
      agency = await tx.agency.create({
        data: { ...splitNameAcronym(p.orgao), sphere: toSphere(p.esfera) },
      });
    }

    let contest = await tx.contest.findFirst({
      where: {
        boardId: board.id,
        agencyId: agency.id,
        year: p.ano,
        name: { equals: p.concurso.trim(), mode: 'insensitive' },
      },
    });
    if (!contest) {
      contest = await tx.contest.create({
        data: { boardId: board.id, agencyId: agency.id, year: p.ano, name: p.concurso.trim() },
      });
    }

    let position = await tx.position.findFirst({
      where: {
        contestId: contest.id,
        name: { equals: p.cargo.trim(), mode: 'insensitive' },
        specialty: p.enfase?.trim() ? { equals: p.enfase.trim(), mode: 'insensitive' } : null,
      },
    });
    if (!position) {
      position = await tx.position.create({
        data: {
          contestId: contest.id,
          name: p.cargo.trim(),
          specialty: p.enfase?.trim() || null,
          level: EducationLevel.HIGHER,
        },
      });
    }

    let exam = await tx.exam.findFirst({
      where: { positionId: position.id, code: { equals: p.numeroProva.trim(), mode: 'insensitive' } },
    });
    if (!exam) {
      exam = await tx.exam.create({
        data: {
          positionId: position.id,
          code: p.numeroProva.trim(),
          date: new Date(`${p.data ?? `${p.ano}-01-01`}T00:00:00.000Z`),
          questionType: examType,
          durationMin: p.duracaoMin ?? null,
          // O candidato responde uma versão só: conta os números, não as linhas do arquivo
          totalQuestions: new Set(payload.questoes.map((q) => q.numero)).size,
          answerKeyStatus: p.gabaritoTipo === 'DEFINITIVO' ? AnswerKeyStatus.FINAL : AnswerKeyStatus.PRELIMINARY,
        },
      });
    }
    return exam.id;
  }

  private async ensureTopics(tx: Prisma.TransactionClient, payload: ImportPayloadV1): Promise<Map<string, string>> {
    const existing = await tx.topic.findMany({
      select: { id: true, name: true, slug: true, path: true, parentId: true, depth: true, archivedAt: true },
    });
    const byNormPath = buildTopicPathLookup(existing);
    const result = new Map<string, string>();
    for (const [k, v] of byNormPath) result.set(k, v.id);

    for (const q of payload.questoes) {
      for (const t of q.temas) {
        const segments = t.caminho
          .split('>')
          .map((s) => s.trim())
          .filter(Boolean);
        let parent: TopicRow | null = null;
        const accSegments: string[] = [];

        for (const seg of segments) {
          accSegments.push(seg);
          const normKey = normalizeTopicKey(accSegments.join(' > '));
          const foundId = result.get(normKey);
          if (foundId) {
            const row = existing.find((e) => e.id === foundId);
            if (row) parent = row;
            continue;
          }

          const slug = slugify(seg);
          const path = childPath(parent?.path ?? null, slug);
          // Caso já exista o mesmo slug sob o mesmo pai (outra grafia)
          const bySlug = await tx.topic.findUnique({ where: { path } });
          if (bySlug) {
            result.set(normKey, bySlug.id);
            existing.push(bySlug);
            parent = bySlug;
            continue;
          }

          const order = await tx.topic.count({ where: { parentId: parent?.id ?? null } });
          const created = await tx.topic.create({
            data: {
              name: seg,
              slug,
              path,
              parentId: parent?.id ?? null,
              depth: parent ? parent.depth + 1 : 0,
              order,
            },
          });
          result.set(normKey, created.id);
          existing.push(created);
          parent = created;
        }
      }
    }

    return result;
  }

  private async formatActiveTopicTree(): Promise<string> {
    const rows = await this.prisma.topic.findMany({
      where: { archivedAt: null },
      orderBy: [{ depth: 'asc' }, { order: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, parentId: true },
    });
    if (rows.length === 0) return 'vazia';
    const byId = new Map(rows.map((r) => [r.id, r]));
    const fullPath = (id: string): string => {
      const parts: string[] = [];
      let cur = byId.get(id);
      while (cur) {
        parts.unshift(cur.name);
        cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      }
      return parts.join(' > ');
    };
    return rows
      .map((r) => fullPath(r.id))
      .sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .join('\n');
  }
}

function normalizeTopicKey(path: string): string {
  return path
    .split('>')
    .map((s) => normalizeText(s))
    .filter(Boolean)
    .join('>');
}

function buildTopicPathLookup(rows: TopicRow[]): Map<string, TopicRow> {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const map = new Map<string, TopicRow>();
  for (const row of rows) {
    const parts: string[] = [];
    let cur: TopicRow | undefined = row;
    while (cur) {
      parts.unshift(cur.name);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    map.set(normalizeTopicKey(parts.join(' > ')), row);
  }
  return map;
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

type CatalogClient = Pick<Prisma.TransactionClient, 'examBoard' | 'agency'>;

/** Banca escolhida na conferência (id) ou casada pelo texto do arquivo */
function findBoard(client: CatalogClient, p: ImportPayloadV1['prova']) {
  return p.bancaId
    ? client.examBoard.findUnique({ where: { id: p.bancaId } })
    : client.examBoard.findFirst({ where: { OR: catalogNameMatch(p.banca) } });
}

/** Órgão escolhido na conferência (id) ou casado pelo texto do arquivo */
function findAgency(client: CatalogClient, p: ImportPayloadV1['prova']) {
  return p.orgaoId
    ? client.agency.findUnique({ where: { id: p.orgaoId } })
    : client.agency.findFirst({ where: { OR: catalogNameMatch(p.orgao) } });
}

/** Casa banca/órgão pelo texto inteiro ou pelas partes de "Nome (SIGLA)", sem diferenciar maiúsculas */
function catalogNameMatch(text: string): { acronym?: { equals: string; mode: 'insensitive' }; name?: { equals: string; mode: 'insensitive' } }[] {
  const full = text.trim();
  const { name, acronym } = splitNameAcronym(full);
  const values = [...new Set([full, name, acronym])];
  return values.flatMap((value) => [
    { acronym: { equals: value, mode: 'insensitive' as const } },
    { name: { equals: value, mode: 'insensitive' as const } },
  ]);
}

const SPHERE_BY_IMPORT: Record<ImportSphere, GovernmentSphere> = {
  FEDERAL: GovernmentSphere.FEDERAL,
  ESTADUAL: GovernmentSphere.STATE,
  MUNICIPAL: GovernmentSphere.MUNICIPAL,
  ESTATAL: GovernmentSphere.STATE_COMPANY,
};

const SPHERE_LABELS: Record<GovernmentSphere, string> = {
  FEDERAL: 'federal',
  STATE: 'estadual',
  MUNICIPAL: 'municipal',
  STATE_COMPANY: 'estatal',
};

function toSphere(value: ImportSphere | null | undefined): GovernmentSphere {
  return (value && SPHERE_BY_IMPORT[value]) || GovernmentSphere.FEDERAL;
}

function emptyPreview(payload: ImportPayloadV1 | null): ImportPreviewDto {
  return {
    valid: false,
    errors: [],
    warnings: [],
    exam: null,
    isAnswerKeyUpdate: false,
    answerKeyDiffs: [],
    topics: [],
    questions: [],
    summary: {
      total: payload?.questoes?.length ?? 0,
      newCount: 0,
      linkedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      needsImageCount: 0,
      lowConfidenceCount: 0,
      newTopicsCount: 0,
    },
  };
}

/**
 * Compara as versões do arquivo com as que a prova já tem no banco: um número que já é comum
 * não pode ganhar versão (e vice-versa), e a prova não pode trocar de lista de versões.
 */
export function findVariantConflicts(
  existing: { number: number; variant: string }[],
  payload: ImportPayloadV1,
): string[] {
  if (existing.length === 0) return [];
  const errors: string[] = [];
  const existingVariants = new Set(existing.map((l) => l.variant).filter(Boolean));
  const fileVariants = new Set((payload.prova.versoes ?? []).map((v) => v.trim()));
  const fileUsesVariants = payload.questoes.some((q) => questionVariant(q) !== '');
  if (existingVariants.size > 0 && fileUsesVariants) {
    const same = existingVariants.size === fileVariants.size && [...existingVariants].every((v) => fileVariants.has(v));
    if (!same) {
      errors.push(
        `A prova já tem as versões ${[...existingVariants].join(', ')}; o arquivo declara ${[...fileVariants].join(', ') || 'nenhuma'}.`,
      );
    }
  }
  const existingKind = new Map<number, 'common' | 'variant'>();
  for (const l of existing) existingKind.set(l.number, l.variant ? 'variant' : 'common');
  const reported = new Set<number>();
  for (const q of payload.questoes) {
    const kind = existingKind.get(q.numero);
    const fileKind = questionVariant(q) ? 'variant' : 'common';
    if (kind && kind !== fileKind && !reported.has(q.numero)) {
      reported.add(q.numero);
      errors.push(
        kind === 'common'
          ? `Questão ${questionLabel(q)}: na prova ela é comum a todas as versões; edite-a no banco antes de importar versões.`
          : `Questão ${q.numero}: na prova ela tem versões; informe "versao" no arquivo.`,
      );
    }
  }
  return errors;
}
