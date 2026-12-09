# OnControl

Controle financeiro pessoal orientado a **origem**, **alocação** e **meio de
pagamento**. Registre receitas, despesas, transferências, benefícios, cartões de
crédito, recorrências e parcelamentos sem distorção econômica.

> Monorepo TypeScript com API (Fastify), web (TanStack Start + React) e worker,
> persistindo em PostgreSQL via Drizzle ORM.

---

## Stack

| Camada | Tecnologia |
|---|---|
| Monorepo | pnpm workspaces, TypeScript estrito |
| API | Fastify 5, Zod, JWT (cookie HttpOnly) |
| Web | TanStack Start + React 19, Vite 8, Tailwind CSS v4 |
| Worker | Node (tsx/tsup) — geração de recorrências |
| Banco | PostgreSQL 16, Drizzle ORM |
| Qualidade | Biome + ESLint, Vitest, Playwright |
| Infra | Docker Compose, GitHub Actions |

---

## Pré-requisitos

- **Docker** (com o plugin Compose) — para rodar a stack completa (`postgres`, `api`, `web`, `worker`).
- **Node.js 22** e **pnpm** — apenas para desenvolvimento no host (hot reload); use `nvm use` (ver `.nvmrc`) e a versão fixada em `packageManager`.

---

## Estrutura do monorepo

```text
apps/
  web/       # TanStack Start + React (porta 3001)
  api/       # Fastify — dona das regras financeiras (porta 3000)
  worker/    # materializa recorrências (job horário)

packages/
  db/            # schema Drizzle, cliente e repositórios
  contracts/     # schemas Zod compartilhados (boundaries)
  domain-types/  # primitivas puras: Money, datas, IDs, erros, enums
  config/        # variáveis de ambiente (Zod)
  test-fixtures/ # factories de teste

docs/       # SPEC, ARCHITECTURE, DESIGN, PLANNING, HISTORY, DECISIONS, DISCUSSIONS…
docker/     # Dockerfiles
e2e/        # testes Playwright
```

---

## Primeiros passos (Docker — stack completa)

```bash
# 1. Configuração de ambiente
cp .env.example .env
#    (edite JWT_SECRET, credenciais do Postgres etc. — o .env é ignorado pelo git)

# 2. Sobe postgres + migrate + api + worker + web
docker compose up --build
```

O `compose.yaml` sobe a stack na ordem correta, usando as variáveis do `.env`:

1. `postgres` — PostgreSQL 16 (volume nomeado `postgres_data`).
2. `migrate` — one-shot que aplica as migrations do Drizzle.
3. `api`, `worker` e `web` — sobem após a migration concluir.

Acessos:

- **Web:** http://localhost:3001
- **API:** http://localhost:3000 (health em `GET /health`, métricas em `GET /metrics`)

Para derrubar a stack: `docker compose down` (adicione `-v` para apagar também o
volume do banco).

---

## Desenvolvimento no host (opcional — hot reload)

Para iterar com hot reload (watch) durante o desenvolvimento, mantenha o banco no
Docker e rode a aplicação no host:

```bash
# 1. Versão do Node
nvm use

# 2. Dependências
pnpm install

# 3. Sobe apenas o PostgreSQL
docker compose up -d postgres

# 4. Aplica as migrations e (opcional) o seed
pnpm db:migrate
pnpm db:seed

# 5. Sobe API + web + worker em watch
pnpm dev
```

Os acessos são os mesmos do fluxo Docker (web em `:3001`, API em `:3000`).

---

## Scripts

| Comando | Descrição |
|---|---|
| `pnpm dev` | Sobe `web`, `api` e `worker` em watch |
| `pnpm build` | Build de produção de todos os workspaces |
| `pnpm typecheck` | Checagem de tipos (recursiva) |
| `pnpm lint` | Biome + ESLint |
| `pnpm format` | Formata com o Biome (formatador canônico) |
| `pnpm test` | Suíte completa (domínio + contratos + API) |
| `pnpm test:e2e` | Testes E2E (Playwright) |
| `pnpm db:generate` | Gera migration a partir do schema Drizzle |
| `pnpm db:migrate` | Aplica migrations no banco |
| `pnpm db:seed` | Aplica o seed idempotente |

> Os scripts `pnpm dev` e `pnpm db:*` pertencem ao fluxo de desenvolvimento no
> host. No Docker, a subida da stack e as migrations são feitas automaticamente
> pelo `docker compose up` (serviços `migrate`/`api`/`worker`/`web`).

---

## Configuração (`.env`)

Consulte `.env.example` para a lista completa. Os campos principais:

| Variável | Descrição |
|---|---|
| `POSTGRES_USER/PASSWORD/DB/PORT` | Credenciais do Postgres (Docker) |
| `DATABASE_URL` | URL do Postgres para API/worker no host |
| `JWT_SECRET` | Segredo de assinatura do JWT (mín. 16 caracteres) |
| `JWT_EXPIRES_IN` | Validade do token (ex.: `15m`) |
| `WEB_ORIGIN` | Origem permitida no CORS (endereço do web) |
| `VITE_API_URL` | URL da API usada pelo navegador |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_TIME_WINDOW` | Rate limiting global |
| `LOG_LEVEL` | Nível de log do Fastify |

> O `.env` é consumido de duas formas: o Docker Compose o lê para substituir
> `${...}` no `compose.yaml`, e a API/worker (`packages/config`) + web (Vite,
> `envDir` na raiz) o leem no desenvolvimento no host. Nunca versione o `.env`.

---

## Testes

```bash
pnpm test          # domínio + contratos + API (Vitest, PostgreSQL real oncontrol_test)
pnpm test:e2e      # Playwright (sobe api + web contra o banco oncontrol_e2e)
```

- **Integração/contrato:** `apps/api/tests` rodam via `app.inject` contra um
  PostgreSQL real (`oncontrol_test`), com migrations aplicadas pelo
  `globalSetup`. Exige o Postgres de pé.
- **Suíte `financial-invariants`:** `apps/api/tests/contract/financial-invariants.test.ts`
  consolida os 5 invariantes financeiros canônicos (gate de não-regressão).
- **E2E:** `pnpm exec playwright install chromium` antes da primeira execução.
  Ver `docs/e2e.md` para o mapeamento dos cenários.

---

## Arquitetura (resumo)

- **Domínio puro:** `packages/domain-types` não depende de Fastify/Drizzle/Postgres.
  `Money` é um value object com precisão decimal exata (`BigInt`, escala 4 →
  `NUMERIC(19,4)` no banco).
- **Regras financeiras na API:** `packages/db` é infraestrutura (sem regra de
  negócio); a API orquestra domínio + persistência.
- **Autorização owner-based:** toda tabela é escopada por `userId`; o
  `requireAuth` lê o `sub` do JWT e os repositórios usam `findByIdForUser`
  (recurso de outro usuário → 404).
- **Read models derivados:** dashboard/relatórios/alertas são calculados sobre o
  ledger transacional (sem materialized views no MVP), com visões `competence`
  (econômica) e `cash`.

Invariantes centrais (nunca violar):

- Cartão de crédito não é categoria de despesa.
- Pagamento de fatura não cria nova despesa.
- Transferência entre contas próprias não é receita nem despesa.
- Crédito de benefício é receita; uso do benefício é despesa.
- Aporte/investimento não é despesa de consumo.

Consulte `docs/ARCHITECTURE.md`, `docs/SPEC.md` e `docs/DECISIONS.md` para o
detalhamento completo.

---

## Documentação

| Arquivo | Conteúdo |
|---|---|
| `docs/SPEC.md` | Requisitos, regras de negócio e critérios de aceite |
| `docs/ARCHITECTURE.md` | Arquitetura e caminhos chave |
| `docs/DESIGN.md` | Design system |
| `docs/PLANNING.md` | Planejamento de implementação (Etapas 0–10) |
| `docs/HISTORY.md` | Histórico cronológico de implementação |
| `docs/DECISIONS.md` | Decisões e memórias de implementação |
| `docs/DISCUSSIONS.md` | Dilemas de design e resoluções |
| `docs/e2e.md` | Cobertura de testes E2E |
| `docs/BACKUP.md` | Procedimentos de backup/restore |

---

## CI/CD

`.github/workflows/ci.yml` roda em cada push/PR para `main`:
`lint` → `typecheck` → `test` → `build` → `npm audit` → Playwright E2E, com um
PostgreSQL local provisionado no próprio runner (nenhum segredo de produção é
necessário).

---

## Backup

Ver `docs/BACKUP.md`: `pg_dump` periódico, retenção, cópia fora do host,
criptografia e procedimento de restore testado.
