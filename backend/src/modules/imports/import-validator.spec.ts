import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mergeImportParts, normalizeImportPayload, validateImportPayload } from './import-validator.js';
import { applyExamOverrides, joinNameAcronym, splitNameAcronym, type ImportPayloadV1 } from './imports.types.js';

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

  describe('versões da prova (língua estrangeira)', () => {
    const q = (numero: number, versao?: string) => ({
      numero,
      ...(versao ? { versao } : {}),
      enunciado: `Q${numero} ${versao ?? ''}`,
      alternativas: { A: 'a', B: 'b' },
      gabarito: 'A',
      anulada: false,
      temas: [{ caminho: 'Línguas > X', principal: true }],
    });
    const prova = { ...basePayload().prova, versoes: ['Inglês', 'Espanhol'] };

    it('aceita o mesmo número uma vez por versão e números comuns', () => {
      const res = validateImportPayload(basePayload({ prova, questoes: [q(1), q(2, 'Inglês'), q(2, 'Espanhol'), q(3)] }));
      expect(res.errors).toEqual([]);
    });

    it('acusa versão faltando, versão desconhecida, comum misturado e repetição', () => {
      const res = validateImportPayload(
        basePayload({
          prova,
          questoes: [q(1), q(1, 'Inglês'), q(2, 'Inglês'), q(3, 'Inglês'), q(3, 'Espanhol'), q(3, 'Espanhol'), q(4, 'Francês')],
        }),
      );
      expect(res.errors).toContain('Questão 1: não pode ser comum e ter versões ao mesmo tempo.');
      expect(res.errors).toContain('Questão 2: falta a versão Espanhol.');
      expect(res.errors.some((e) => e.includes('Questões repetidas: 3 (Espanhol)'))).toBe(true);
      expect(res.errors.some((e) => e.includes('versão "Francês" não está em prova.versoes'))).toBe(true);
    });

    it('exige "versoes" na prova quando alguma questão tem "versao" e vice-versa', () => {
      const semLista = validateImportPayload(basePayload({ questoes: [q(1, 'Inglês')] }));
      expect(semLista.errors.some((e) => e.includes('a prova não declara "versoes"'))).toBe(true);

      const semUso = validateImportPayload(basePayload({ prova, questoes: [q(1)] }));
      expect(semUso.errors).toContain('prova: "versoes" foi declarado, mas nenhuma questão tem "versao".');
    });

    it('junta partes ordenando por número e versão e recusa listas de versões diferentes', () => {
      const merged = mergeImportParts([
        basePayload({ prova, questoes: [q(2, 'Inglês'), q(3)] }),
        basePayload({ prova, questoes: [q(1), q(2, 'Espanhol')] }),
      ]);
      expect(merged.errors).toEqual([]);
      expect(merged.payload?.questoes.map((x) => `${x.numero}${x.versao ?? ''}`)).toEqual(['1', '2Inglês', '2Espanhol', '3']);

      const other = mergeImportParts([basePayload({ prova }), basePayload({ prova: { ...prova, versoes: ['Inglês', 'Francês'] } })]);
      expect(other.errors[0]).toContain('"versoes" diferente');
    });
  });

  describe('campos deduzidos (arquivo enxuto)', () => {
    /** Arquivo só com o essencial: sem formato, tipo, ano, versoes, anulada nem principal */
    function lean(questoes: unknown[], prova: Record<string, unknown> = {}): unknown {
      return {
        prova: {
          banca: 'Instituto AOCP (AOCP)',
          orgao: 'Corpo de Bombeiros Militar de Pernambuco (CBMPE)',
          esfera: 'ESTADUAL',
          concurso: 'CBMPE 2023',
          data: '2023-10-15',
          numeroProva: '01',
          cargo: 'Oficial',
          gabaritoTipo: 'DEFINITIVO',
          ...prova,
        },
        questoes,
      };
    }
    const mc = (numero: number, extra: Record<string, unknown> = {}) => ({
      numero,
      enunciado: `Questão ${numero}`,
      alternativas: { A: 'a', B: 'b' },
      gabarito: 'A',
      temas: ['Língua Portuguesa > Semântica'],
      ...extra,
    });

    it('preenche formato, tipo, ano, anulada e tema principal', () => {
      const { payload, errors } = mergeImportParts([
        lean([mc(1), mc(2, { gabarito: null, anulada: true, temas: [{ caminho: 'A > B' }, { caminho: 'C' }] })]),
      ]);
      expect(errors).toEqual([]);
      expect(payload?.formato).toBe('blue-fox-concursos/v1');
      expect(payload?.prova.tipo).toBe('MULTIPLA_ESCOLHA');
      expect(payload?.prova.ano).toBe(2023);
      expect(payload?.questoes[0].anulada).toBe(false);
      expect(payload?.questoes[0].temas).toEqual([{ caminho: 'Língua Portuguesa > Semântica', principal: true }]);
      expect(payload?.questoes[1].temas.map((t) => t.principal)).toEqual([true, false]);
      expect(validateImportPayload(payload!).errors).toEqual([]);
    });

    it('deduz certo/errado quando nenhuma questão tem alternativas', () => {
      const ce = { numero: 1, enunciado: 'Afirmação.', gabarito: 'E', temas: ['TI > Redes'] };
      const { payload } = mergeImportParts([lean([ce])]);
      expect(payload?.prova.tipo).toBe('CERTO_ERRADO');
      expect(payload?.questoes[0].alternativas).toBeNull();
      expect(validateImportPayload(payload!).errors).toEqual([]);
    });

    it('deduz as versões na ordem em que aparecem e mantém o principal explícito', () => {
      const { payload } = mergeImportParts([
        lean([mc(1), mc(2, { versao: 'Inglês' }), mc(2, { versao: 'Espanhol' })]),
        lean([mc(3, { temas: [{ caminho: 'A' }, { caminho: 'B', principal: true }] })]),
      ]);
      expect(payload?.prova.versoes).toEqual(['Inglês', 'Espanhol']);
      expect(payload?.questoes[3].temas.map((t) => t.principal)).toEqual([false, true]);
      expect(validateImportPayload(payload!).errors).toEqual([]);
    });

    it('não muda o que veio informado e acusa esfera inválida', () => {
      const full = basePayload();
      normalizeImportPayload(full);
      expect(full).toEqual(basePayload());

      const bad = validateImportPayload(basePayload({ prova: { ...basePayload().prova, esfera: 'ESTADO' as never } }));
      expect(bad.errors.some((e) => e.includes('"esfera"'))).toBe(true);
    });

    it('separa "Nome (SIGLA)" de banca e órgão', () => {
      expect(splitNameAcronym('Corpo de Bombeiros Militar de Pernambuco (CBMPE)')).toEqual({
        name: 'Corpo de Bombeiros Militar de Pernambuco',
        acronym: 'CBMPE',
      });
      expect(splitNameAcronym(' Cesgranrio ')).toEqual({ name: 'Cesgranrio', acronym: 'Cesgranrio' });
    });
  });

  describe('correções da conferência (etapa 2)', () => {
    it('aplica só os campos enviados, por cima do arquivo', () => {
      const payload = basePayload();
      applyExamOverrides(payload, {
        boardId: '00000000-0000-0000-0000-000000000001',
        agencyName: 'Petrobras Transporte S.A.',
        agencySphere: 'STATE_COMPANY',
        date: null,
        specialty: '',
        questionType: 'TRUE_FALSE',
        answerKeyStatus: 'PRELIMINARY',
      });
      expect(payload.prova).toMatchObject({
        bancaId: '00000000-0000-0000-0000-000000000001',
        banca: 'Cesgranrio',
        orgao: 'Petrobras Transporte S.A. (Transpetro)',
        esfera: 'ESTATAL',
        data: null,
        enfase: null,
        tipo: 'CERTO_ERRADO',
        gabaritoTipo: 'PRELIMINAR',
        concurso: 'PSP 2026',
        cargo: 'Analista',
      });
    });

    it('junta nome e sigla sem repetir quando são iguais', () => {
      expect(joinNameAcronym('Instituto AOCP', 'AOCP')).toBe('Instituto AOCP (AOCP)');
      expect(joinNameAcronym('Cesgranrio', 'cesgranrio')).toBe('Cesgranrio');
      expect(splitNameAcronym(joinNameAcronym('Instituto AOCP', 'AOCP'))).toEqual({ name: 'Instituto AOCP', acronym: 'AOCP' });
    });

    it('informa os campos deduzidos', () => {
      const { deduced } = mergeImportParts([
        { prova: { ...basePayload().prova, tipo: undefined, ano: undefined }, questoes: basePayload().questoes },
      ]);
      expect(deduced).toEqual(['tipo', 'ano']);
    });
  });
});
