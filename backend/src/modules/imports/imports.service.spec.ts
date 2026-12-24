import type { PrismaService } from '../../prisma/prisma.service.js';
import { AnswerKeyStatus, ImportBatchStatus, QuestionStatus, QuestionType } from '../../generated/prisma/enums.js';
import { KeycloakRole } from '../auth/roles.constants.js';
import { questionFingerprint } from '../questions/question-fingerprint.js';
import { findVariantConflicts, ImportsService } from './imports.service.js';
import type { ImportPayloadV1 } from './imports.types.js';

const ADMIN = { sub: 'admin-1', roles: [KeycloakRole.QUIZ_ADMIN] };
const EDITOR = { sub: 'editor-1', roles: [KeycloakRole.QUIZ_EDITOR] };

function samplePayload(overrides: Partial<ImportPayloadV1> = {}): ImportPayloadV1 {
  return {
    formato: 'blue-fox-concursos/v1',
    prova: {
      banca: 'Cesgranrio',
      orgao: 'Transpetro',
      concurso: 'PSP 2026',
      ano: 2026,
      data: '2026-08-11',
      numeroProva: '32',
      cargo: 'Analista',
      enfase: 'Infraestrutura',
      tipo: 'MULTIPLA_ESCOLHA',
      duracaoMin: 270,
      gabaritoTipo: 'PRELIMINAR',
    },
    textosBase: [],
    questoes: [
      {
        numero: 1,
        enunciado: 'Questão nova 1',
        alternativas: { A: 'Op A', B: 'Op B' },
        gabarito: 'A',
        anulada: false,
        temImagem: true,
        paginaPdf: 4,
        temas: [{ caminho: 'TI > Redes', principal: true }],
        confianca: 'baixa',
        observacoes: 'Conferir figura',
      },
    ],
    ...overrides,
  };
}

describe('ImportsService', () => {
  it('gera o prompt com a árvore de temas atual', async () => {
    const prisma = {
      topic: {
        findMany: vi.fn().mockResolvedValue([
          { id: 't1', name: 'TI', parentId: null },
          { id: 't2', name: 'Redes', parentId: 't1' },
        ]),
        count: vi.fn().mockResolvedValue(2),
      },
    } as unknown as PrismaService;

    const service = new ImportsService(prisma);
    const res = await service.getPrompt();
    expect(res.topicCount).toBe(2);
    expect(res.prompt).toContain('TI > Redes');
  });

  it('detecta duplicata por fingerprint e diferença de gabarito definitivo no preview', async () => {
    const fp = questionFingerprint({
      statement: 'Questão nova 1',
      baseText: null,
      alternatives: [
        { letter: 'A', text: 'Op A' },
        { letter: 'B', text: 'Op B' },
      ],
    });

    const prisma = {
      examBoard: { findFirst: vi.fn().mockResolvedValue({ id: 'b1', acronym: 'Cesgranrio' }) },
      agency: { findFirst: vi.fn().mockResolvedValue({ id: 'a1', acronym: 'Transpetro', name: 'Transpetro' }) },
      contest: { findFirst: vi.fn().mockResolvedValue({ id: 'c1', name: 'PSP 2026' }) },
      position: { findFirst: vi.fn().mockResolvedValue({ id: 'p1', name: 'Analista' }) },
      exam: { findFirst: vi.fn().mockResolvedValue({ id: 'e1' }) },
      topic: {
        findMany: vi.fn().mockResolvedValue([
          { id: 't1', name: 'TI', slug: 'ti', path: 'ti', parentId: null, depth: 0, archivedAt: null },
        ]),
      },
      examQuestion: {
        findMany: vi.fn().mockResolvedValue([
          { number: 1, variant: '', question: { id: 'q-existing', answer: 'A', annulled: false } },
        ]),
      },
      question: {
        findMany: vi.fn().mockResolvedValue([{ id: 'q-existing', fingerprint: fp }]),
      },
    } as unknown as PrismaService;

    const service = new ImportsService(prisma);
    const preview = await service.preview([
      samplePayload({
        prova: { ...samplePayload().prova, gabaritoTipo: 'DEFINITIVO' },
        questoes: [
          {
            ...samplePayload().questoes[0],
            gabarito: 'B',
          },
        ],
      }),
    ]);

    expect(preview.valid).toBe(true);
    expect(preview.isAnswerKeyUpdate).toBe(true);
    expect(preview.answerKeyDiffs).toEqual([
      {
        questionId: 'q-existing',
        number: 1,
        variant: null,
        previousAnswer: 'A',
        newAnswer: 'B',
        previousAnnulled: false,
        newAnnulled: false,
      },
    ]);
    expect(preview.topics.find((t) => t.path === 'TI > Redes')?.isNew).toBe(true);
  });

  it('aprova lote como admin e atualiza questões pendentes para APPROVED', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const updateBatch = vi.fn().mockResolvedValue({});
    const prisma = {
      importBatch: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'batch-1',
          examId: 'exam-1',
          submittedById: EDITOR.sub,
          status: ImportBatchStatus.PENDING,
          answerKeyStatus: AnswerKeyStatus.PRELIMINARY,
          totalQuestions: 1,
          createdCount: 1,
          linkedCount: 0,
          updatedCount: 0,
          approvedById: null,
          approvedAt: null,
          notes: null,
          createdAt: new Date('2026-12-13T10:00:00Z'),
          exam: {
            id: 'exam-1',
            code: '32',
            answerKeyStatus: AnswerKeyStatus.PRELIMINARY,
            position: {
              specialty: 'Infra',
              contest: { year: 2026, agency: { acronym: 'Transpetro', name: 'Transpetro' }, board: { acronym: 'Cesgranrio' } },
            },
          },
          questions: [
            {
              id: 'q1',
              type: QuestionType.MULTIPLE_CHOICE,
              status: QuestionStatus.APPROVED,
              statement: 'Q1',
              baseText: null,
              alternatives: [],
              answer: 'A',
              annulled: false,
              needsImage: false,
              pdfPage: null,
              importConfidence: 'alta',
              importNotes: null,
              topics: [],
            },
          ],
        }),
        update: updateBatch,
      },
      question: { updateMany },
      examQuestion: { findMany: vi.fn().mockResolvedValue([{ questionId: 'q1', number: 1, variant: '', section: null }]) },
      topic: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn().mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;

    const service = new ImportsService(prisma);
    const detail = await service.approveBatch('batch-1', ADMIN);
    expect(updateMany).toHaveBeenCalledWith({
      where: { batchId: 'batch-1', status: QuestionStatus.PENDING },
      data: { status: QuestionStatus.APPROVED },
    });
    expect(detail.questions).toHaveLength(1);
  });

  describe('versões da prova contra o que já está no banco', () => {
    const q = (numero: number, versao?: string) => ({ ...samplePayload().questoes[0], numero, ...(versao ? { versao } : {}) });
    const prova = { ...samplePayload().prova, versoes: ['Inglês', 'Espanhol'] };

    it('aceita reenvio com as mesmas versões e prova sem nada no banco', () => {
      const payload = samplePayload({ prova, questoes: [q(1), q(2, 'Inglês'), q(2, 'Espanhol')] });
      expect(findVariantConflicts([], payload)).toEqual([]);
      expect(
        findVariantConflicts(
          [
            { number: 1, variant: '' },
            { number: 2, variant: 'Inglês' },
            { number: 2, variant: 'Espanhol' },
          ],
          payload,
        ),
      ).toEqual([]);
    });

    it('recusa versão em número que já é comum e lista de versões diferente', () => {
      const payload = samplePayload({ prova, questoes: [q(1, 'Inglês'), q(1, 'Espanhol')] });
      const errors = findVariantConflicts(
        [
          { number: 1, variant: '' },
          { number: 2, variant: 'Inglês' },
          { number: 2, variant: 'Francês' },
        ],
        payload,
      );
      expect(errors.some((e) => e.includes('já tem as versões'))).toBe(true);
      expect(errors.some((e) => e.includes('Questão 1 (Inglês): na prova ela é comum'))).toBe(true);
    });
  });
});
