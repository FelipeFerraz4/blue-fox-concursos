import { questionLabel, questionVariant, type ImportPayloadV1, type ImportQuestionV1 } from './imports.types.js';

const EXAM_TYPES = new Set(['MULTIPLA_ESCOLHA', 'CERTO_ERRADO']);
const ANSWER_KEY_TYPES = new Set(['PRELIMINAR', 'DEFINITIVO']);
const CONFIDENCE_LEVELS = new Set(['alta', 'media', 'baixa']);
const SPHERES = new Set(['FEDERAL', 'ESTADUAL', 'MUNICIPAL', 'ESTATAL']);
const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function variantListKey(value: unknown): string {
  return Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : '')).join('|') : '';
}

/**
 * Junta uma ou mais partes JSON da mesma prova em um único payload `blue-fox-concursos/v1`.
 * Aceita partes divididas (ex.: questões 1–35 e 36–70) desde que tenham o mesmo `numeroProva` e `tipo`.
 */
export function mergeImportParts(parts: unknown[]): { payload: ImportPayloadV1 | null; errors: string[]; deduced: string[] } {
  if (!Array.isArray(parts) || parts.length === 0) {
    return { payload: null, errors: ['Envie pelo menos um arquivo JSON de prova.'], deduced: [] };
  }

  const errors: string[] = [];
  let base: ImportPayloadV1 | null = null;
  const seenRefs = new Map<string, string>();

  for (let idx = 0; idx < parts.length; idx++) {
    const partLabel = parts.length > 1 ? `Parte ${idx + 1}: ` : '';
    const raw = parts[idx];
    if (!isRecord(raw)) {
      errors.push(`${partLabel}o conteúdo precisa ser um objeto JSON.`);
      continue;
    }

    if (raw['formato'] !== undefined && raw['formato'] !== null && raw['formato'] !== 'blue-fox-concursos/v1') {
      errors.push(`${partLabel}"formato" deve ser "blue-fox-concursos/v1".`);
    }

    const prova = raw['prova'];
    if (!isRecord(prova)) {
      errors.push(`${partLabel}falta o objeto "prova".`);
      continue;
    }

    const partCopy = structuredClone(raw) as unknown as ImportPayloadV1;
    partCopy.textosBase = Array.isArray(partCopy.textosBase) ? partCopy.textosBase : [];
    partCopy.questoes = Array.isArray(partCopy.questoes) ? partCopy.questoes : [];

    if (!base) {
      base = partCopy;
      for (const bt of base.textosBase ?? []) {
        if (bt?.ref) seenRefs.set(bt.ref, bt.conteudo ?? '');
      }
      continue;
    }

    const partExamCode = typeof prova['numeroProva'] === 'string' ? prova['numeroProva'] : '';
    if (partExamCode !== (base.prova?.numeroProva ?? '')) {
      errors.push(`${partLabel}é de outra prova (numeroProva diferente).`);
    }
    // "tipo" e "versoes" podem faltar (são deduzidos); só acusa quando as duas partes informam e divergem
    if (prova['tipo'] != null && base.prova?.tipo != null && prova['tipo'] !== base.prova.tipo) {
      errors.push(`${partLabel}tem "tipo" diferente da primeira parte.`);
    }
    if (
      prova['versoes'] != null &&
      base.prova?.versoes != null &&
      variantListKey(prova['versoes']) !== variantListKey(base.prova.versoes)
    ) {
      errors.push(`${partLabel}tem "versoes" diferente da primeira parte.`);
    }

    for (const bt of partCopy.textosBase) {
      if (!bt?.ref) {
        base.textosBase!.push(bt);
        continue;
      }
      const existingContent = seenRefs.get(bt.ref);
      if (existingContent === undefined) {
        seenRefs.set(bt.ref, bt.conteudo ?? '');
        base.textosBase!.push(bt);
      } else if (existingContent !== (bt.conteudo ?? '')) {
        errors.push(`${partLabel}textosBase com ref "${bt.ref}" repetida com conteúdo diferente.`);
      }
    }

    base.questoes.push(...partCopy.questoes);
  }

  let deduced: string[] = [];
  if (base) {
    deduced = normalizeImportPayload(base);
    // Mesmo número: as versões na ordem de prova.versoes (a comum, sem versão, não repete número)
    const order = Array.isArray(base.prova?.versoes) ? base.prova.versoes.map((v) => (typeof v === 'string' ? v.trim() : '')) : [];
    const rank = (q: ImportQuestionV1 | undefined): number => order.indexOf(questionVariant(q ?? {}));
    base.questoes.sort((a, b) => (a?.numero ?? 0) - (b?.numero ?? 0) || rank(a) - rank(b));
  }

  return { payload: base, errors, deduced };
}

/**
 * Preenche o que dá para deduzir, para o arquivo (e a IA) só trazer o essencial. Muda o próprio objeto.
 * - `formato` ausente → "blue-fox-concursos/v1";
 * - `prova.tipo` ausente → CERTO_ERRADO se nenhuma questão tem alternativas, senão MULTIPLA_ESCOLHA;
 * - `prova.ano` ausente → ano de `prova.data`;
 * - `prova.versoes` ausente → os `versao` das questões, na ordem em que aparecem;
 * - `anulada` ausente → false; `gabarito` ausente → null; em certo/errado, `alternativas` ausente → null;
 * - tema escrito só como texto vira `{ caminho }`; sem nenhum `principal: true`, o primeiro é o principal.
 * Devolve os campos da prova que foram deduzidos (`tipo`, `ano`, `versoes`), para a conferência mostrar.
 */
export function normalizeImportPayload(payload: ImportPayloadV1): string[] {
  const deduced: string[] = [];
  if (!isRecord(payload)) return deduced;
  if (payload.formato == null) payload.formato = 'blue-fox-concursos/v1';
  const prova = payload.prova;
  if (!isRecord(prova)) return deduced;
  const questoes: ImportQuestionV1[] = Array.isArray(payload.questoes) ? payload.questoes.filter(isRecord) : [];

  if (prova.tipo == null) {
    const withoutOptions = questoes.length > 0 && questoes.every((q) => q.alternativas == null);
    prova.tipo = withoutOptions ? 'CERTO_ERRADO' : 'MULTIPLA_ESCOLHA';
    deduced.push('tipo');
  }
  if (prova.ano == null && typeof prova.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(prova.data)) {
    prova.ano = Number(prova.data.slice(0, 4));
    deduced.push('ano');
  }
  if (prova.versoes == null) {
    const found: string[] = [];
    for (const q of questoes) {
      const variant = typeof q.versao === 'string' ? q.versao.trim() : '';
      if (variant && !found.includes(variant)) found.push(variant);
    }
    if (found.length > 0) {
      prova.versoes = found;
      deduced.push('versoes');
    }
  }

  for (const q of questoes) {
    if (q.anulada == null) q.anulada = false;
    if (q.gabarito === undefined) q.gabarito = null;
    if (q.alternativas === undefined && prova.tipo === 'CERTO_ERRADO') q.alternativas = null;
    if (Array.isArray(q.temas)) {
      q.temas = (q.temas as unknown[]).map((t) =>
        typeof t === 'string' ? { caminho: t, principal: false } : (t as ImportQuestionV1['temas'][number]),
      );
      const items = q.temas.filter(isRecord);
      for (const t of items) {
        if (t.principal == null) t.principal = false;
      }
      if (items.length > 0 && !items.some((t) => t.principal === true)) items[0].principal = true;
    }
  }
  return deduced;
}

/**
 * Valida o payload completo com mensagens em português (espelhando `v1.json` e `validar.py`).
 */
export function validateImportPayload(payload: ImportPayloadV1): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (payload.formato !== 'blue-fox-concursos/v1') {
    errors.push('"formato" deve ser "blue-fox-concursos/v1".');
  }

  const prova = payload.prova;
  if (!isRecord(prova)) {
    errors.push('Falta o objeto "prova".');
    return { errors, warnings };
  }

  const requiredExamFields = ['banca', 'orgao', 'concurso', 'numeroProva', 'cargo'] as const;
  for (const field of requiredExamFields) {
    if (!asNonEmptyString(prova[field])) {
      errors.push(`prova: falta "${field}".`);
    }
  }

  if (prova.esfera != null && !SPHERES.has(prova.esfera)) {
    errors.push('prova: "esfera" deve ser FEDERAL, ESTADUAL, MUNICIPAL, ESTATAL ou null.');
  }

  if (typeof prova.ano !== 'number' || !Number.isInteger(prova.ano) || prova.ano < 1950 || prova.ano > 2100) {
    errors.push('prova: "ano" deve ser um inteiro entre 1950 e 2100.');
  }

  if (prova.data !== undefined && prova.data !== null) {
    if (typeof prova.data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(prova.data)) {
      errors.push('prova: "data" deve estar no formato YYYY-MM-DD ou null.');
    }
  }

  if (!EXAM_TYPES.has(prova.tipo)) {
    errors.push('prova: "tipo" deve ser MULTIPLA_ESCOLHA ou CERTO_ERRADO.');
  }

  if (!ANSWER_KEY_TYPES.has(prova.gabaritoTipo)) {
    errors.push('prova: "gabaritoTipo" deve ser PRELIMINAR ou DEFINITIVO.');
  } else if (prova.gabaritoTipo === 'PRELIMINAR') {
    warnings.push('Gabarito PRELIMINAR: lembre de atualizar quando sair o definitivo.');
  }

  if (prova.duracaoMin !== undefined && prova.duracaoMin !== null) {
    if (typeof prova.duracaoMin !== 'number' || !Number.isInteger(prova.duracaoMin) || prova.duracaoMin < 1) {
      errors.push('prova: "duracaoMin" deve ser um inteiro positivo ou null.');
    }
  }

  const baseTextRefs = new Set<string>();
  const baseTexts = payload.textosBase ?? [];
  for (const bt of baseTexts) {
    if (!isRecord(bt)) {
      errors.push('textosBase: cada item deve ser um objeto.');
      continue;
    }
    const ref = asNonEmptyString(bt.ref);
    if (!ref) {
      errors.push('textosBase: item sem "ref".');
      continue;
    }
    if (baseTextRefs.has(ref)) {
      errors.push(`textosBase: ref "${ref}" repetida.`);
    }
    baseTextRefs.add(ref);
    if (!asNonEmptyString(bt.conteudo)) {
      errors.push(`textosBase "${ref}": "conteudo" vazio.`);
    }
  }

  const questoes = payload.questoes ?? [];
  if (!Array.isArray(questoes) || questoes.length === 0) {
    errors.push('Nenhuma questão encontrada em "questoes".');
    return { errors, warnings };
  }

  // Versões da prova (língua estrangeira): ["Inglês", "Espanhol"]
  const variants: string[] = [];
  if (prova.versoes !== undefined && prova.versoes !== null) {
    if (!Array.isArray(prova.versoes) || prova.versoes.length < 2) {
      errors.push('prova: "versoes" deve ser uma lista com pelo menos 2 nomes (ex.: ["Inglês", "Espanhol"]) ou null.');
    } else {
      for (const v of prova.versoes) {
        const name = asNonEmptyString(v);
        if (!name) {
          errors.push('prova: "versoes" tem um nome vazio.');
        } else if (variants.some((x) => x.toLowerCase() === name.toLowerCase())) {
          errors.push(`prova: versão "${name}" repetida em "versoes".`);
        } else {
          variants.push(name);
        }
      }
    }
  }

  // Número + versão: cada número é comum (sem "versao") ou existe uma vez em cada versão
  const byNumber = new Map<number, string[]>();
  for (const q of questoes) {
    if (typeof q?.numero !== 'number' || !Number.isInteger(q.numero) || q.numero < 1) {
      errors.push('Existe questão com "numero" inválido (deve ser inteiro >= 1).');
      continue;
    }
    if (q.versao !== undefined && q.versao !== null && typeof q.versao !== 'string') {
      errors.push(`Questão ${q.numero}: "versao" deve ser texto ou null.`);
      continue;
    }
    const variant = questionVariant(q);
    if (variant && variants.length === 0) {
      errors.push(`Questão ${questionLabel(q)}: tem "versao", mas a prova não declara "versoes".`);
    } else if (variant && !variants.includes(variant)) {
      errors.push(`Questão ${questionLabel(q)}: versão "${variant}" não está em prova.versoes (${variants.join(', ')}).`);
    }
    const list = byNumber.get(q.numero) ?? [];
    list.push(variant);
    byNumber.set(q.numero, list);
  }

  const duplicateLabels: string[] = [];
  let usesVariants = false;
  for (const [numero, list] of [...byNumber].sort(([a], [b]) => a - b)) {
    const seen = new Set<string>();
    for (const variant of list) {
      if (seen.has(variant)) duplicateLabels.push(questionLabel({ numero, versao: variant }));
      seen.add(variant);
    }
    const versioned = list.filter((v) => v !== '');
    if (versioned.length === 0) continue;
    usesVariants = true;
    if (list.includes('')) {
      errors.push(`Questão ${numero}: não pode ser comum e ter versões ao mesmo tempo.`);
      continue;
    }
    const missing = variants.filter((v) => !seen.has(v));
    if (missing.length > 0) {
      errors.push(`Questão ${numero}: falta a versão ${missing.join(', ')}.`);
    }
  }

  if (duplicateLabels.length > 0) {
    errors.push(`Questões repetidas: ${[...new Set(duplicateLabels)].join(', ')}.`);
  }
  if (variants.length > 0 && !usesVariants) {
    errors.push('prova: "versoes" foi declarado, mas nenhuma questão tem "versao".');
  }

  if (byNumber.size > 0) {
    const sorted = [...byNumber.keys()].sort((a, b) => a - b);
    const missing: number[] = [];
    for (let n = sorted[0]; n <= sorted[sorted.length - 1]; n++) {
      if (!byNumber.has(n)) missing.push(n);
    }
    if (missing.length > 0) {
      errors.push(`Numeração com buracos — faltam as questões: ${missing.join(', ')}.`);
    }
  }

  for (const q of questoes) {
    validateQuestion(q, prova.tipo, baseTextRefs, errors, warnings);
  }

  return { errors, warnings };
}

function validateQuestion(
  q: ImportQuestionV1,
  examType: string,
  baseTextRefs: Set<string>,
  errors: string[],
  warnings: string[],
): void {
  const n = questionLabel(q ?? {});

  if (!asNonEmptyString(q?.enunciado)) {
    errors.push(`Questão ${n}: enunciado vazio.`);
  } else if (/\s\(?(A)\)\s+\S/.test(q.enunciado) && examType === 'MULTIPLA_ESCOLHA') {
    warnings.push(`Questão ${n}: enunciado parece terminar com alternativa "(A)" colada — confira.`);
  }

  let validOptions = new Set<string>();
  if (examType === 'CERTO_ERRADO') {
    if (q.alternativas !== null && q.alternativas !== undefined) {
      errors.push(`Questão ${n}: em CERTO_ERRADO, "alternativas" deve ser null.`);
    }
    validOptions = new Set(['C', 'E']);
  } else {
    const alt = q.alternativas;
    if (!isRecord(alt) || Object.keys(alt).length < 2) {
      errors.push(`Questão ${n}: alternativas ausentes ou incompletas (mínimo 2).`);
    } else {
      const keys = Object.keys(alt);
      const invalidKeys = keys.filter((k) => !LETTERS.includes(k as (typeof LETTERS)[number]));
      if (invalidKeys.length > 0) {
        errors.push(`Questão ${n}: letras de alternativa inválidas (${invalidKeys.join(', ')}).`);
      }
      // Garante A.. sem pular letra
      for (let i = 0; i < keys.length; i++) {
        if (!Object.prototype.hasOwnProperty.call(alt, LETTERS[i])) {
          errors.push(`Questão ${n}: alternativas devem seguir A, B, C... sem pular letras.`);
          break;
        }
      }
      for (const [k, v] of Object.entries(alt)) {
        if (!asNonEmptyString(v)) {
          errors.push(`Questão ${n}: alternativa ${k} está vazia.`);
        }
      }
      validOptions = new Set(keys);
    }
  }

  if (typeof q.anulada !== 'boolean') {
    errors.push(`Questão ${n}: "anulada" deve ser true ou false.`);
  } else if (!q.anulada) {
    if (!q.gabarito || !validOptions.has(q.gabarito)) {
      errors.push(`Questão ${n}: gabarito ${JSON.stringify(q.gabarito)} não está entre as opções válidas.`);
    }
  }

  if (q.textoBase && !baseTextRefs.has(q.textoBase)) {
    errors.push(`Questão ${n}: textoBase "${q.textoBase}" não existe em textosBase.`);
  }

  const temas = q.temas;
  if (!Array.isArray(temas) || temas.length < 1 || temas.length > 3) {
    errors.push(`Questão ${n}: deve ter de 1 a 3 temas.`);
  } else {
    const principalCount = temas.filter((t) => t?.principal === true).length;
    if (principalCount !== 1) {
      errors.push(`Questão ${n}: deve ter exatamente um tema com "principal": true.`);
    }
    for (const t of temas) {
      const path = String(t?.caminho ?? '');
      const segments = path.split('>').map((s) => s.trim());
      if (!path.trim() || segments.some((s) => s.length === 0)) {
        errors.push(`Questão ${n}: caminho de tema inválido (${JSON.stringify(t?.caminho)}).`);
      }
    }
  }

  const confidence = q.confianca ?? 'alta';
  if (!CONFIDENCE_LEVELS.has(confidence)) {
    errors.push(`Questão ${n}: "confianca" deve ser alta, media ou baixa.`);
  }

  if (q.temImagem) {
    warnings.push(`Questão ${n}: tem imagem (página ${q.paginaPdf ?? '?'}); anexar na revisão.`);
  }
  if (confidence === 'media' || confidence === 'baixa') {
    warnings.push(`Questão ${n}: confiança ${confidence} — ${q.observacoes || 'revisar'}.`);
  }
}
