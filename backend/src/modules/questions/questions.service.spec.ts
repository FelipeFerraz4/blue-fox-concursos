import type { PrismaService } from '../../prisma/prisma.service.js';
import type { SaveQuestionDto } from './questions.dto.js';
import { normalizeText, previewText, questionFingerprint } from './question-fingerprint.js';
import { QuestionsService, topicLabel } from './questions.service.js';

const NOW = new Date('2026-12-08T10:00:00Z');
const ADMIN = { sub: 'admin', roles: ['ROLE_QUIZ_ADMIN'] };
const EDITOR = { sub: 'editor', roles: ['ROLE_QUIZ_EDITOR'] };

async function errorBody(promise: Promise<unknown>): Promise<Record<string, unknown>> {
  try {
    await promise;
  } catch (err) {
    return (err as { getResponse(): Record<string, unknown> }).getResponse();
  }
  throw new Error('era para falhar');
}

const mc = (overrides: Partial<SaveQuestionDto> = {}): SaveQuestionDto => ({
  type: 'MULTIPLE_CHOICE',
  statement: 'Qual comando SQL remove linhas?',
  alternatives: [
    { letter: 'A', text: 'DROP' },
    { letter: 'B', text: 'DELETE' },
    { letter: 'C', text: 'TRUNCATE COLUMN' },
  ],
  answer: 'B',
  annulled: false,
  topics: [{ topicId: 't1', isPrimary: true }, { topicId: 't2', isPrimary: false }],
  exams: [],
  ...overrides,
});

function setup(opts: { duplicateId?: string; numberTaken?: boolean; numberVersioned?: boolean; topicArchived?: boolean } = {}) {
  const created = { id: 'q1' };
  const row = {
    id: 'q1', type: 'MULTIPLE_CHOICE', status: 'APPROVED', statement: 'x', baseTextId: null, baseText: null, answer: 'B', annulled: false,
    explanation: null, fingerprint: 'f', createdById: 'admin', batchId: null, createdAt: NOW, updatedAt: NOW,
    alternatives: [], topics: [{ questionId: 'q1', topicId: 't1', isPrimary: true }], exams: [],
  };
  const tx = {
    baseText: { create: vi.fn().mockResolvedValue({ id: 'bt1' }), update: vi.fn(), delete: vi.fn() },
    question: { create: vi.fn().mockResolvedValue(created), update: vi.fn(), delete: vi.fn(), count: vi.fn().mockResolvedValue(0) },
    alternative: { deleteMany: vi.fn() },
    questionTopic: { deleteMany: vi.fn() },
    examQuestion: { deleteMany: vi.fn() },
  };
  const prisma = {
    topic: {
      findMany: vi.fn().mockImplementation(({ where }: { where?: { id?: { in: string[] } } } = {}) =>
        Promise.resolve(
          (where?.id?.in ?? ['t1', 't2']).map((id) => ({ id, name: id.toUpperCase(), parentId: null, archivedAt: opts.topicArchived ? NOW : null })),
        ),
      ),
    },
    exam: {
      findMany: vi.fn().mockImplementation(({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(
          where.id.in.map((id) => ({
            id, date: new Date('2025-03-15T00:00:00Z'), code: null, archivedAt: null,
            position: { name: 'Analista', specialty: null, contest: { name: 'PSP', year: 2025, agency: { name: 'Petrobras', acronym: 'Transpetro' } } },
          })),
        ),
      ),
    },
    examQuestion: {
      findMany: vi.fn().mockResolvedValue(
        opts.numberTaken ? [{ variant: '' }] : opts.numberVersioned ? [{ variant: 'Inglês' }, { variant: 'Espanhol' }] : [],
      ),
    },
    question: {
      findFirst: vi.fn().mockResolvedValue(opts.duplicateId ? { id: opts.duplicateId } : null),
      findUnique: vi.fn().mockResolvedValue(row),
    },
    $transaction: vi.fn().mockImplementation((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { prisma, tx, service: new QuestionsService(prisma as unknown as PrismaService) };
}

describe('question-fingerprint', () => {
  it('ignora acento, caixa, pontuação e Markdown', () => {
    expect(normalizeText('  **Qual** é o   comando?')).toBe('qual e o comando');
    const a = questionFingerprint({ statement: 'Qual é o comando?', alternatives: [{ letter: 'A', text: 'DELETE' }] });
    const b = questionFingerprint({ statement: 'qual e o COMANDO', alternatives: [{ letter: 'A', text: 'delete.' }] });
    expect(a).toBe(b);
  });

  it('texto-base diferente = questão diferente', () => {
    const base = { statement: 'De acordo com o texto, é correto afirmar:', alternatives: [] };
    expect(questionFingerprint({ ...base, baseText: 'Texto I' })).not.toBe(questionFingerprint({ ...base, baseText: 'Texto II' }));
  });

  it('prévia em texto puro, cortada', () => {
    expect(previewText('Veja:\n\n```sql\nSELECT 1\n```\n**Qual** a saída?')).toBe('Veja: [código] Qual a saída?');
    expect(previewText('a'.repeat(300)).length).toBe(180);
  });
});

describe('QuestionsService', () => {
  it('admin cria já aprovada; editor cria pendente', async () => {
    const { service, tx } = setup();
    await service.create(mc(), ADMIN);
    expect(tx.question.create.mock.calls[0][0]).toMatchObject({ data: { status: 'APPROVED', createdById: 'admin' } });
    await service.create(mc(), EDITOR);
    expect(tx.question.create.mock.calls[1][0]).toMatchObject({ data: { status: 'PENDING' } });
  });

  it('múltipla escolha: alternativas a partir de A sem pular, gabarito entre as letras', async () => {
    const { service } = setup();
    const gap = mc({ alternatives: [{ letter: 'A', text: 'x' }, { letter: 'C', text: 'y' }] });
    expect(await errorBody(service.create(gap, ADMIN))).toMatchObject({ code: 'INVALID_QUESTION' });
    expect(await errorBody(service.create(mc({ answer: 'E' }), ADMIN))).toMatchObject({ code: 'INVALID_QUESTION' });
    expect(await errorBody(service.create(mc({ alternatives: [{ letter: 'A', text: 'só uma' }], answer: 'A' }), ADMIN))).toMatchObject({
      code: 'INVALID_QUESTION',
    });
  });

  it('certo/errado: sem alternativas, gabarito C ou E', async () => {
    const { service } = setup();
    const tf = mc({ type: 'TRUE_FALSE', alternatives: [], answer: 'C' });
    await expect(service.create(tf, ADMIN)).resolves.toBeDefined();
    expect(await errorBody(service.create({ ...tf, answer: 'A' }, ADMIN))).toMatchObject({ code: 'INVALID_QUESTION' });
    expect(await errorBody(service.create({ ...tf, alternatives: [{ letter: 'A', text: 'x' }] }, ADMIN))).toMatchObject({
      code: 'INVALID_QUESTION',
    });
  });

  it('gabarito vazio só se anulada', async () => {
    const { service } = setup();
    expect(await errorBody(service.create(mc({ answer: null }), ADMIN))).toMatchObject({ code: 'INVALID_QUESTION' });
    await expect(service.create(mc({ answer: null, annulled: true }), ADMIN)).resolves.toBeDefined();
  });

  it('exatamente um tema principal, sem repetir', async () => {
    const { service } = setup();
    const none = mc({ topics: [{ topicId: 't1', isPrimary: false }] });
    const two = mc({ topics: [{ topicId: 't1', isPrimary: true }, { topicId: 't2', isPrimary: true }] });
    const repeated = mc({ topics: [{ topicId: 't1', isPrimary: true }, { topicId: 't1', isPrimary: false }] });
    for (const dto of [none, two, repeated]) {
      expect(await errorBody(service.create(dto, ADMIN))).toMatchObject({ code: 'INVALID_QUESTION' });
    }
  });

  it('não liga tema arquivado novo', async () => {
    const { service } = setup({ topicArchived: true });
    expect(await errorBody(service.create(mc(), ADMIN))).toMatchObject({ code: 'PARENT_ARCHIVED' });
  });

  it('questão igual já cadastrada devolve o id dela', async () => {
    const { service } = setup({ duplicateId: 'q-old' });
    expect(await errorBody(service.create(mc(), ADMIN))).toMatchObject({ code: 'DUPLICATE_QUESTION', existingId: 'q-old' });
  });

  it('número já usado na prova', async () => {
    const { service } = setup({ numberTaken: true });
    const body = await errorBody(service.create(mc({ exams: [{ examId: 'e1', number: 21 }] }), ADMIN));
    expect(body).toMatchObject({ code: 'DUPLICATE' });
    expect(String(body.message)).toContain('Question number 21 in Transpetro · PSP (2025) · Analista · 15/03/2025');
  });

  it('versões da prova: mesmo número em versão nova passa; comum em número com versões, não', async () => {
    const ok = setup({ numberVersioned: true });
    await ok.service.create(mc({ exams: [{ examId: 'e1', number: 6, variant: 'Francês' }] }), ADMIN);

    const repeated = setup({ numberVersioned: true });
    const dup = await errorBody(repeated.service.create(mc({ exams: [{ examId: 'e1', number: 6, variant: 'Inglês' }] }), ADMIN));
    expect(dup).toMatchObject({ code: 'DUPLICATE' });
    expect(String(dup.message)).toContain('Question number 6 (Inglês)');

    const common = setup({ numberVersioned: true });
    const mixed = await errorBody(common.service.create(mc({ exams: [{ examId: 'e1', number: 6 }] }), ADMIN));
    expect(mixed).toMatchObject({ code: 'INVALID_QUESTION' });

    const taken = setup({ numberTaken: true });
    const withVariant = await errorBody(taken.service.create(mc({ exams: [{ examId: 'e1', number: 21, variant: 'Inglês' }] }), ADMIN));
    expect(withVariant).toMatchObject({ code: 'INVALID_QUESTION' });
  });

  it('cria o texto-base junto e grava o vínculo', async () => {
    const { service, tx } = setup();
    await service.create(mc({ baseText: { title: 'Texto I', content: ' Era uma vez… ' } }), ADMIN);
    expect(tx.baseText.create).toHaveBeenCalledWith({ data: { title: 'Texto I', content: 'Era uma vez…', source: null } });
    expect(tx.question.create.mock.calls[0][0]).toMatchObject({ data: { baseTextId: 'bt1' } });
  });

  it('rótulo do tema com o caminho completo', () => {
    const index = new Map([
      ['a', { id: 'a', name: 'TI', parentId: null, archivedAt: null }],
      ['b', { id: 'b', name: 'SQL', parentId: 'a', archivedAt: null }],
    ]);
    expect(topicLabel('b', index)).toBe('TI › SQL');
  });
});
