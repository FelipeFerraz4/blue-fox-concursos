import { createHash } from 'node:crypto';

/** Texto comparável: sem acento, minúsculo, sem pontuação/Markdown e com espaços simples. */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Impressão digital da questão: texto-base + enunciado + alternativas (pela letra), normalizados.
 * O texto-base entra porque "De acordo com o texto, …" se repete em provas diferentes.
 * Usada para achar duplicata no cadastro manual e na importação (fase 4).
 */
export function questionFingerprint(input: {
  statement: string;
  baseText?: string | null;
  alternatives: { letter: string; text: string }[];
}): string {
  const alternatives = [...input.alternatives]
    .sort((a, b) => a.letter.localeCompare(b.letter))
    .map((a) => `${a.letter}:${normalizeText(a.text)}`);
  const source = [normalizeText(input.baseText ?? ''), normalizeText(input.statement), ...alternatives].join('\n');
  return createHash('sha256').update(source).digest('hex');
}

/** Começo do enunciado em texto puro, para a lista. */
export function previewText(markdown: string, max = 180): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' [código] ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' [imagem] ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>|$]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}
