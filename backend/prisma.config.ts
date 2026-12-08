// Configuração da CLI do Prisma 7. O .env não é carregado sozinho, por isso o dotenv
// (no container as variáveis já vêm do compose). A URL do banco mora aqui, não no schema.
import 'dotenv/config';
import path from 'node:path';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  // Schema dividido em vários arquivos dentro de prisma/schema
  schema: path.join('prisma', 'schema'),
  migrations: {
    path: path.join('prisma', 'migrations'),
  },
  // process.env em vez de env(): o `prisma generate` do build do Docker roda sem banco.
  // migrate/diff precisam da variável e falham com erro claro se ela faltar.
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
