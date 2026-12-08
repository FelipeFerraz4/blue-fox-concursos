/**
 * Seed opcional (fase 2): cria as bancas comuns que ainda não existem (pela sigla, sem diferenciar
 * maiúsculas). Não roda sozinho no deploy, para uma banca apagada não voltar a cada subida.
 *
 * Local:      npm run build && npm run seed
 * Container:  docker exec blue-fox-concursos-api node dist/seed/seed.js
 *
 * Fica em src/ (e não em prisma/seeds/) porque é compilado com a API e roda no container de
 * produção, que não tem tsx/ts-node.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { SEED_BOARDS } from './boards.seed.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL não definida');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
try {
  let created = 0;
  for (const board of SEED_BOARDS) {
    const exists = await prisma.examBoard.findFirst({ where: { acronym: { equals: board.acronym, mode: 'insensitive' } } });
    if (exists) continue;
    await prisma.examBoard.create({ data: board });
    created++;
  }
  console.log(`Bancas: ${created} criadas, ${SEED_BOARDS.length - created} já existiam.`);
} finally {
  await prisma.$disconnect();
}
