import { randomInt } from 'node:crypto';

// Sem caracteres que se confundem ao ditar ou copiar à mão (0/O, 1/l/I)
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%*-_?';
const ALL = UPPER + LOWER + DIGITS + SYMBOLS;

const pick = (chars: string) => chars[randomInt(chars.length)];

/**
 * Senha temporária forte (crypto.randomInt): ao menos uma maiúscula, minúscula, número e símbolo,
 * para passar em políticas comuns do Keycloak. A pessoa troca no primeiro login (UPDATE_PASSWORD).
 */
export function generateTemporaryPassword(length = 12): string {
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < length) chars.push(pick(ALL));
  // Fisher-Yates para os obrigatórios não ficarem sempre no começo
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
