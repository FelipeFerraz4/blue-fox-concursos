# Blue Fox Concursos

Banco de questões e simulados para concursos públicos, sem assinatura e de uso privado (contas criadas pelo admin). Faz parte do ecossistema Blue Fox e usa o SSO central (`blue-fox-iam`).

- **Produção:** https://concursos.bluefoxglobalgroup.com (fora dos buscadores)
- **Stack:** Angular 22 + NestJS 12 + Prisma 7 + Postgres 16 (Node 26), login pelo Keycloak

## Rodar localmente

Pré-requisitos: Docker, a rede `infra-net` (`docker network create infra-net`) e o `blue-fox-iam` rodando com os clients `blue-fox-concursos-web-local` / `blue-fox-concursos-backend-local` e os papéis `ROLE_QUIZ_*`.

```bash
cp .env.dev.example .env.dev
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev up -d --build
```

- App: http://localhost:4300
- API: http://localhost:3002/api (Swagger em `/api/docs`)

Para entrar, a conta precisa de um dos papéis `ROLE_QUIZ_ADMIN`, `ROLE_QUIZ_EDITOR` ou `ROLE_QUIZ_USER`.

Detalhes de arquitetura, convenções e deploy: [CLAUDE.md](./CLAUDE.md).
