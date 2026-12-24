# Node 26 (LTS "Lithium"), com npm 11: o mesmo npm do desenvolvimento, então o lockfile bate.
FROM node:26-alpine AS builder
WORKDIR /app
# openssl: o schema engine do Prisma (migrate) precisa dele no Alpine
RUN apk add --no-cache openssl libc6-compat

COPY package*.json prisma.config.ts ./
COPY prisma ./prisma/
# allowScripts no package.json libera só os scripts de instalação do Prisma
RUN npm ci

COPY tsconfig*.json nest-cli.json ./
COPY src ./src/
# O Prisma 7 gera o client em src/generated (TypeScript), compilado junto com a API
RUN npx prisma generate && npm run build

# Runtime
FROM node:26-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl libc6-compat
ENV NODE_ENV=production

COPY package*.json prisma.config.ts ./
# A CLI do Prisma é dependência de produção (migrate deploy na inicialização)
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY docs ./docs
COPY docker-entrypoint.sh ./docker-entrypoint.sh

EXPOSE 3002
CMD ["sh", "./docker-entrypoint.sh"]
