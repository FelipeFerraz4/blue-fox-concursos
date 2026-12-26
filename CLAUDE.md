# Blue Fox Concursos

Banco de questões e simulados para concursos (começando por TI), **de uso privado**: só entra quem tem conta criada pelo admin e um papel `ROLE_QUIZ_*` no SSO. O plano completo, em fases, está fora do repo, em `blue-fox/plano-concursos/` (README + `00-fundacao.md` … `08-futuro.md`, formato de importação e kit para os colegas).

## Stack e portas

| Parte | Stack | Dev | Produção |
| :--- | :--- | :--- | :--- |
| `frontend/` | Angular 22 (standalone, Signals, zoneless, **sem SSR**), keycloak-js, Vitest, angular-eslint | `ng serve` na **4300** (proxy `/api` → 3002) ou Docker na 4300 | nginx em `concursos.bluefoxglobalgroup.com` |
| `backend/` | NestJS 12 (**ESM**), Prisma 7 (`prisma.config.ts` + adapter `pg`), Postgres 16, Vitest, ESLint | **3002** (`/api`, Swagger em `/api/docs` com `SWAGGER_ENABLED=true`) | atrás do nginx do front, na mesma origem (`/api`) |
| banco | Postgres 16 | **5437** na máquina | só na rede privada `concursos-db` |

- **API na mesma origem:** o front chama sempre `/api` (`environment.apiUrl`). No `ng serve`, o `proxy.conf.json` repassa para a 3002; no Docker, o `nginx.conf` do front repassa para o container `blue-fox-concursos-api:3002`. Não há subdomínio `-api` nem CORS em produção.
- **Keycloak local na 8081** (`KC_PORT` do `blue-fox-iam/.env.dev` nesta máquina), não na 8080. O issuer do token tem de bater com `KEYCLOAK_ISSUER_URI`; no Docker dev o backend alcança o `localhost` da máquina por `extra_hosts: localhost:host-gateway`.

## Autenticação e papéis

- Realm `blue-fox-global-group`. Clients: `blue-fox-concursos-web` / `-web-local` (públicos, PKCE) e `blue-fox-concursos-backend` / `-backend-local` (confidenciais, service account com `manage-users` + `view-users`, usados na fase 1). Cadastro aberto desligado no realm.
- Papéis: `ROLE_QUIZ_ADMIN`, `ROLE_QUIZ_EDITOR`, `ROLE_QUIZ_USER`. Espelhados em `backend/src/modules/auth/roles.constants.ts` e `frontend/src/app/core/services/auth/roles.constants.ts` (`KeycloakRole`, `QUIZ_ACCESS_ROLES`, `QUIZ_IMPORT_ROLES`, `CATALOG_EDIT_ROLES`). **Nunca strings soltas** em `@Roles(...)` ou `data.roles`.
- Backend: `JwtAuthGuard` + `RolesGuard` globais (`APP_GUARD`), tudo fechado por padrão; `@Public()` só no `/api/health`. Controller de domínio leva `@Roles(...QUIZ_ACCESS_ROLES)` (ou mais restrito) **na classe**. `ROLE_ADMIN` global **não** dá acesso ao app de propósito.
- Front: `AuthService` (Signals `isAuthenticated`, `currentUser`, `hasAppAccess`), `authGuard` (sem sessão → login do SSO; sem papel → home com aviso), `authInterceptor` (Bearer + refresh).

## Backend (`backend/`)

- `src/modules/auth/` copiado do Blue Fox Finance (JWKS RS256, normalização de `ROLE_`).
- `src/modules/health/`: `GET /api/health` público; 503 se o banco cair (healthcheck do compose e do deploy).
- `src/modules/me/`: `GET /api/me` devolve dados do token, o **código do usuário** (`BF-0001`) e só os papéis deste app. O perfil local (`UserProfile`) é criado no primeiro acesso; o número vem de uma sequência do Postgres (`codeNumber`, autoincrement): nunca muda nem é reaproveitado.
- `src/modules/users/` (fase 1): painel `/api/admin/users`, só `ROLE_QUIZ_ADMIN`. `KeycloakAdminService` fala com a Admin REST API pela service account (`KEYCLOAK_ADMIN_CLIENT_ID/SECRET`); `UsersService` tem as **travas**, que não podem ser afrouxadas sem pensar: age só sobre quem tem perfil no app (exceto "dar acesso" a uma conta existente pelo e-mail); só atribui/remove `ROLE_QUIZ_USER` e `ROLE_QUIZ_EDITOR` (um por vez); nunca altera conta com `ROLE_QUIZ_ADMIN` ou `ROLE_ADMIN`; bloquear/senha/nome/remover exigem acesso ao app. Senha temporária gerada no backend (`temporary-password.ts`), devolvida uma vez. Bloquear desativa a conta no SSO inteiro.
- `src/modules/catalog/` (fase 2): cadastros `/api/catalog/{boards,agencies,contests,positions,exams}` (`ExamBoard`, `Agency`, `Contest`, `Position` dentro do concurso, `Exam`). Ler: qualquer papel do app (os filtros dos simulados usam); criar/editar: `CATALOG_EDIT_ROLES` (admin e editor); arquivar (`PATCH :id/archive`) e excluir: só `QUIZ_ADMIN` (o `@Roles` do método substitui o da classe). Regras nos services: duplicata sem diferenciar maiúsculas → 409 `DUPLICATE`; excluir com dependentes → 409 `HAS_DEPENDENTS` com as contagens (a tela oferece arquivar); nada novo debaixo de item arquivado → 400 `PARENT_ARCHIVED`; datas da prova em `YYYY-MM-DD` (`@db.Date`). Relações com `onDelete: Restrict`. Na fase 3, a exclusão de prova passa a contar as questões (`ExamsService.remove`).
- `src/modules/topics/` (fase 3): árvore `/api/topics` (lista plana; o front monta a árvore). `path` materializado de slugs (`topic-path.ts`: `slugify` só `[a-z0-9-]`, `branchWhere` = `path = X` ou `startsWith X/`). **Renomear, mover e mesclar recalculam o path e a profundidade do ramo inteiro numa transação** (`relocateBranch`, SQL cru com `::int` nos parâmetros). Mover/mesclar para dentro do próprio ramo → 400 `INVALID_MOVE`/`INVALID_MERGE`. Contagem por ramo (`branchQuestionCount`) = questões distintas não arquivadas, numa query só. Criar/renomear/mover: editor e admin; mesclar/arquivar/excluir: admin.
- `src/modules/questions/` (fase 3): `/api/questions` (só editor e admin; quem só estuda recebe questões pelos simulados, fase 5). PUT salva a questão inteira (alternativas, temas e provas são trocados). Regras no `QuestionsService` (front repete para a mensagem sair em português): alternativas A.. sem pular, gabarito válido, vazio só se anulada, 1–5 temas com exatamente um principal, número único por prova; duplicata pela `fingerprint` (`question-fingerprint.ts`) → 409 `DUPLICATE_QUESTION` com `existingId`. Admin cria `APPROVED`, editor `PENDING`; só o admin muda status e exclui. Prova com questões não é excluída (`ExamsService.remove`).
- **Versões da prova (língua estrangeira à escolha):** `ExamQuestion.variant` (`''` = comum; ex.: `"Inglês"`), único por `examId + number + variant`. Regra: um número é comum **ou** existe em todas as versões (validador da importação, `findVariantConflicts` contra o que já está no banco e `QuestionsService`). Na importação, `prova.versoes` + `versao` por questão (chave interna `questionKey(numero, versao)`; `Exam.totalQuestions` conta números, não linhas). Simulado de prova original de prova com versões exige `examVariant` (400 `VARIANT_REQUIRED`), monta comuns + a versão escolhida e guarda a escolha em `PracticeExam.examVariant`.
- **Arquivo de importação enxuto:** `normalizeImportPayload` (chamado no fim do `mergeImportParts`, espelhado no `completar` do `validar.py`) deduz `formato`, `prova.tipo` (nenhuma questão com alternativas = certo/errado), `ano` (da `data`), `versoes` (dos `versao`, na ordem), `anulada: false` e o tema principal (o primeiro; tema pode ser só o texto do caminho). Banca e órgão vêm como "Nome (SIGLA)" (`splitNameAcronym`): casam pelo texto inteiro, nome ou sigla, e o órgão novo usa `prova.esfera` (padrão federal, com aviso na prévia). Regra nova no formato = mudar validador, `validar.py`, schema, `PROMPT.md` e `modelo.json` juntos.
- **Seed das bancas é manual** (`src/seed/`, idempotente pela sigla): `npm run seed` depois do build, ou `docker exec blue-fox-concursos-api node dist/seed/seed.js`. Não roda no deploy.
- **Nunca `upsert` em `UserProfile`:** o Prisma faz `INSERT … ON CONFLICT`, que consome um número da sequência do código a cada chamada (os `BF-xxxx` pulariam a cada login). Use `findUnique` e só então `create` (com retry no `P2002`, como no `MeService`).
- Prisma: schema dividido em `prisma/schema/*.prisma` (`base.prisma` + um arquivo por agregado). **Toda mudança de schema exige migration** (`npm run prisma:migrate:dev -- --name <nome>`); o container roda `prisma migrate deploy` ao subir (`docker-entrypoint.sh`). Nunca `db push`.
- **Node 26 (LTS) e ESM:** `"type": "module"`, `module: nodenext` e `strict`. Import relativo **sempre com `.js`** (`from './me.service.js'`); tipo usado só em assinatura decorada vai com `import type`. Testes em Vitest (`vi.fn`, globals), specs ao lado do código.
- **Prisma 7:** generator `prisma-client` gera o client em `src/generated/prisma` (fora do git; rode `npx prisma generate` depois do `npm install`) e é importado de `../generated/prisma/client.js`. A URL do banco fica no `prisma.config.ts`, não no schema; o `PrismaService` conecta pelo `PrismaPg` (`@prisma/adapter-pg`).
- Swagger, mensagens de API e commits em inglês; comentários e docs em PT-BR.
- **Dependências sem alerta `high`:** o CI roda `npm audit --audit-level=high`. O `package.json` tem `overrides` de `effect` (^3.22.6: o `@prisma/config` 7.10.1 ainda traz a 3.20) e de `mysql2` (^3.27.0: o `prisma` 7.10.1 fixa a 3.24.4, com injeção de SQL; o app usa Postgres, mas o audit barra), ambos com alerta alto; remova quando o Prisma atualizar (a 8 é mudança de versão principal). O npm 11 bloqueia scripts de instalação: `allowScripts` libera só `prisma` e `@prisma/engines` (baixa o schema engine).
- ESLint com checagem de tipos (`eslint.config.mjs`): sem `any`, sem promise solta. Tipar o que vem de fora (ex.: `KeycloakTokenPayload` no `jwt.strategy.ts`) em vez de desligar regra.

## Frontend (`frontend/`)

- Core-Feature-Shared: `core/` (serviços singleton: `auth`, `me`, `theme`, `accessibility`; `guards/`; `interceptors/`; `utils/`), `features/pages/` (`home`, `inicio`, `admin/usuarios`, `admin/cadastros`, `admin/temas`, `admin/questoes` + `editor/`), `shared/components/` (`general/a11y-toolbar`, `confirm-dialog`, `form-dialog`, `markdown`, `topic-picker`; `layout/app-shell`) e `shared/model/types/`. Componentes em `.ts/.html/.css`.
- **Mobile first:** CSS base para ~360px e media queries com `min-width` (640px, 960px). Alvos de toque ≥ 44px (`--touch`). A área logada (`AppShell`) tem barra superior navy, **navegação inferior no celular e lateral a partir de 960px**. O menu tem **no máximo 5 itens** (`NAV_ITEMS` em `shared/components/layout/app-shell/nav-items.ts`), para caber na barra inferior; as telas de administração ficam como cards na página **Gestão** (`/gestao`, `MANAGE_GROUPS` no mesmo arquivo, com os `roles` da rota e uma linha de descrição), e o item Gestão acende nelas (`activeFor`). Tela de admin nova = card em `MANAGE_GROUPS`, não item de menu. Ícones em `shared/components/layout/nav-icon/`.
- **Home (`/`)**: só logo, nome e **Entrar**; logado com acesso vai direto para `/inicio`; logado no SSO sem papel do app vê o aviso para pedir acesso. Rota interna nova = filha da rota do `AppShell` em `app.routes.ts` (herda o `authGuard`).
- **Componentes globais em `styles.css`** (reaproveite nas próximas telas): `.btn` (`-primary`, `-ghost`, `-danger`, `-sm`), `.field`/`.input`/`.choices` (formulário), `.badge-*`, `.alert-*`, `dialog.dialog` (nativo com `showModal()`: folha embaixo no celular, centralizado no computador; `.dialog-full` = tela cheia no celular, para formulário longo) e `.form-stack`/`.grid-2`/`.select-row` (formulário em diálogo; `.select-row` = select + botão "+ Novo"). Rota só de admin = filha do `AppShell` com `canActivate: [authGuard]` e `data.roles` próprio.
- **Cadastros (`/admin/cadastros`, editor e admin):** estado em `core/services/catalog/catalog.store.ts` (Signals; toda alteração recarrega as quatro listas para as contagens ficarem certas). Formulários em `features/pages/admin/cadastros/dialogs/`, todos herdando `FormDialogBase`: `open(...)` devolve `Promise<item | null>`, o que permite abrir um diálogo de dentro de outro ("criar na hora") e já selecionar o item criado. **Ids dos campos com o prefixo `uid` da instância** (o mesmo formulário existe na página e dentro de outros diálogos; id repetido quebra os `<label for>`). Aba ativa na URL (`?aba=provas`). Arquivar/excluir só aparecem para o admin.
- **Formulários em `<dialog>`** herdam `shared/components/general/form-dialog/form-dialog-base.ts` (`open(...)`: `Promise<item | null>`; ids com o `uid` da instância).
- **Temas e questões (fase 3):** `core/services/topics/topics.store.ts` (Signals: `children`, `labels` "A › B › C", `selectable` = sem arquivado no caminho, `branchIds`). **`app-topic-picker`** é o seletor de tema reutilizável (combobox ARIA, busca sem acento em qualquer parte do caminho): use-o em todo lugar que escolhe tema (questão, filtros, mover/mesclar, importação). `/admin/temas`: tocar no nome seleciona e mostra as ações; arrastar e soltar no computador (a faixa "soltar na raiz" fica **abaixo** da árvore para as linhas não pularem durante o arrasto); depois de qualquer ação o caminho até o tema é aberto. `/admin/questoes`: filtros guardados no `QuestionsService` (e `flash` para o aviso da próxima tela); editor em tela própria (`/admin/questoes/nova` e `/:id`, id pela rota com `withComponentInputBinding`, lido no `ngOnInit`).
- **Markdown das questões só por `app-markdown`** (`marked` com HTML cru escapado + sanitizador do `[innerHTML]`); nunca `innerHTML` direto com texto de questão.
- **Site fora dos buscadores:** `<meta name="robots" content="noindex, nofollow">`, `robots.txt` com `Disallow: /`, `X-Robots-Tag` em todas as respostas do nginx, sem sitemap.
- **Tema e acessibilidade** (skills `bluefox-theming` e `bluefox-accessibility`, implementação copiada do Finance): tokens em `styles.css` (`--bg-page`, `--surface*`, `--text*`, `--link`, `--border*`, status). **Fundo, texto e borda só com tokens.** A home e a barra superior são navy nos dois temas (cores fixas de propósito). Layout em `rem` (A-/A+). A barra flutuante sobe acima da navegação inferior (`html.has-bottom-nav`).

## Comandos

```bash
# Tudo no Docker (front 4300, API 3002, banco 5437)
cp .env.dev.example .env.dev
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev up -d --build

# Ou só o banco no Docker e os apps com npm
docker compose -f docker-compose.yml -f docker-compose.dev.yml --env-file .env.dev up -d postgres
cd backend && cp .env.example .env && npm install && npx prisma migrate deploy && npm run start:dev
cd frontend && npm install && npm start

# Lint, testes e build (o mesmo que o CI roda)
cd backend && npm run lint && npm run typecheck && npm test && npm run build
cd frontend && npm run lint && npm test && npm run build
```

## Deploy (GitHub Actions)

- `.github/workflows/quality-gate.yml`, mesmo padrão do Finance: o **Quality Gate** roda no PR para a `main` (e em cada commit novo com o PR aberto) e no push na `main`; push na `develop` sem PR não roda CI (npm ci, `npm audit --audit-level=high`, Prisma generate + migrate deploy num Postgres de serviço + `migrate diff --exit-code`, lint, typecheck, testes e build dos dois lados, `docker build` das duas imagens) → merge na `main` faz o **deploy via SSH** em `~/apps/blue-fox/blue-fox-concursos`: gera as imagens antes de trocar os containers (sem `down`, o site só cai no instante da troca) e espera os dois ficarem `healthy`. Deploy na `main` nunca é cancelado por push novo.
- **Deploy ligado só com a variável do repo `DEPLOY_ENABLED=true`** (Actions → Variables). Sem ela, o push na `main` roda o Quality Gate e pula o deploy.
- Secrets do repo: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY` (opcionais `VPS_PORT`, `VPS_APP_PATH`). O `.env.prod` real fica só na VPS.
- Node do CI = Node dos Dockerfiles: **26 (LTS), com npm 11**, o mesmo npm do desenvolvimento; o lockfile sai do `npm install` normal (diferente dos outros repos do ecossistema, que ainda usam Node 22 / npm 10).
- Proxy da VPS: `infra-vps/nginx/conf.d/concursos.bluefoxglobalgroup.com.conf` → `blue-fox-concursos:80` (o front já repassa `/api`).
