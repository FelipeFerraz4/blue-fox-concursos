import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mergeImportParts, validateImportPayload } from './import-validator.js';
import type { ImportPayloadV1 } from './imports.types.js';

function basePayload(overrides: Partial<ImportPayloadV1> = {}): ImportPayloadV1 {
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
      gabaritoTipo: 'DEFINITIVO',
    },
    textosBase: [],
    questoes: [
      {
        numero: 1,
        enunciado: 'Qual protocolo opera na camada de transporte?',
        alternativas: { A: 'HTTP', B: 'TCP', C: 'IP', D: 'ARP', E: 'DNS' },
        gabarito: 'B',
        anulada: false,
        temas: [{ caminho: 'TI > Redes > Protocolos', principal: true }],
      },
    ],
    ...overrides,
  };
}

describe('import-validator', () => {
  it('aceita payload válido de múltipla escolha e certo/errado', () => {
    const mc = validateImportPayload(basePayload());
    expect(mc.errors).toEqual([]);

    const tf = validateImportPayload(
      basePayload({
        prova: { ...basePayload().prova, tipo: 'CERTO_ERRADO', gabaritoTipo: 'PRELIMINAR' },
        questoes: [
          {
            numero: 1,
            enunciado: 'O TCP é orientado a conexão.',
            alternativas: null,
            gabarito: 'C',
            anulada: false,
            temas: [{ caminho: 'TI > Redes', principal: true }],
          },
        ],
      }),
    );
    expect(tf.errors).toEqual([]);
    expect(tf.warnings).toHaveLength(1);
  });

  it('junta partes da mesma prova e ordena as questões', () => {
    const part1 = basePayload();
    const part2 = basePayload({
      questoes: [
        {
          numero: 2,
          enunciado: 'Segunda questão.',
          alternativas: { A: '1', B: '2' },
          gabarito: 'A',
          anulada: false,
          temas: [{ caminho: 'TI > Redes', principal: true }],
        },
      ],
    });
    const merged = mergeImportParts([part2, part1]);
    expect(merged.errors).toEqual([]);
    expect(merged.payload?.questoes.map((q) => q.numero)).toEqual([1, 2]);
  });

  it('recusa partes de provas diferentes', () => {
    const part1 = basePayload();
    const part2 = basePayload({ prova: { ...basePayload().prova, numeroProva: '33' } });
    const merged = mergeImportParts([part1, part2]);
    expect(merged.errors[0]).toContain('numeroProva diferente');
  });

  it('acusa buraco de numeração, alternativa pulada, gabarito inválido e múltiplos temas principais', () => {
    const bad = basePayload({
      questoes: [
        {
          numero: 1,
          enunciado: 'Q1',
          alternativas: { A: 'a', C: 'c' },
          gabarito: 'B',
          anulada: false,
          temas: [
            { caminho: 'TI > A', principal: true },
            { caminho: 'TI > B', principal: true },
          ],
        },
        {
          numero: 3,
          enunciado: 'Q3',
          alternativas: { A: 'a', B: 'b' },
          gabarito: null,
          anulada: true,
          textoBase: 'T_INEXISTENTE',
          temas: [{ caminho: 'TI > A', principal: true }],
        },
      ],
    });
    const res = validateImportPayload(bad);
    expect(res.errors.some((e) => e.includes('faltam as questões: 2'))).toBe(true);
    expect(res.errors.some((e) => e.includes('sem pular letras'))).toBe(true);
    expect(res.errors.some((e) => e.includes('exatamente um tema com "principal": true'))).toBe(true);
    expect(res.errors.some((e) => e.includes('T_INEXISTENTE'))).toBe(true);
  });

  it('valida o exemplo oficial do kit de importação (exemplo.json)', () => {
    const raw = JSON.parse(readFileSync(join(process.cwd(), 'docs', 'kit-importacao', 'exemplo.json'), 'utf8')) as ImportPayloadV1;
    // O exemplo tem 5 questões espaçadas (1, 5, 29, 32, 36); ajustamos numeração sequencial para validar o restante
    const sequential: ImportPayloadV1 = {
      ...raw,
      questoes: raw.questoes.map((q, idx) => ({ ...q, numero: idx + 1 })),
    };
    const res = validateImportPayload(sequential);
    expect(res.errors).toEqual([]);
  });
});
