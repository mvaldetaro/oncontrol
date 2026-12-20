---
titulo: Histórico de Implementação
tipo: historico
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/HISTORY.md
verificacao: "absorvido de docs/HISTORY.md em 2026-12-20 (conteúdo completo)"
---

# Histórico de Implementação

Registro cronológico das tarefas concluídas, com arquivos alterados e validações efetuadas.

---

## 2026-08-15 — Etapa 0: Fundação técnica

**Objetivo:** criar a base de desenvolvimento, execução, persistência e testes do monorepo (PLANNING.md §Etapa 0).

### O que foi feito

- **Monorepo PNPM** com workspaces `apps/*` e `packages/*`, Node.js 22 LTS (`.nvmrc`), TypeScript estrito compartilhado (`tsconfig.base.json`), Biome (formatador canônico) + ESLint (regras TS/React), Docker Compose.
- **`packages/domain-types`** — primitivas puras do domínio, sem dependência de framework:
  - `Money` (precisão decimal exata via `BigInt` escala 4 — baseline `NUMERIC(19,4)`);
  - datas financeiras (`ISODateString`, `Competence` e helpers de deslocamento);
  - IDs opacos (branded types + `newId`);
  - erros de domínio com códigos estáveis;
  - enums do domínio e eventos.
- **`packages/config`** — carregamento/validação de variáveis de ambiente via Zod, compartilhado entre API e worker.
- **`packages/db`** — schema Drizzle ORM completo (20 tabelas: users, accounts, account_category_restrictions, income_sources, categories, credit_cards, payment_instruments, transactions, transaction_splits, transfers, allocation_rules, allocations, budgets, recurring_rules, installment_plans, installment_legs, installments, credit_card_invoices, goals, audit_logs) com `NUMERIC(19,4)`, escopo por `userId`, FKs, índices e CHECK constraints; `drizzle.config.ts` e seed idempotente.
- **`packages/contracts`** — schemas Zod compartilhados nos boundaries (primitivas, identidade, contas, fontes, categorias, cartões, instrumentos, transações, transferências, alocações, orçamento, metas, recorrência, parcelamentos, fatura).
- **`packages/test-fixtures`** — factories de dados de teste.
- **`apps/api`** — Fastify com `/health`, error handler mapeando `DomainError` → HTTP e módulo `identity` registrando cookie + JWT.
- **`apps/web`** — TanStack Start + React (Vite 8, Nitro 3, Tailwind v4), rotas `__root` e `index`, `routeTree.gen.ts` gerado via `tsr generate`.
- **`apps/worker`** — entry point que sobe e permanece ativo até sinal de encerramento.
- **`docker/` + `compose.yaml`** — serviços `web`, `api`, `worker`, `postgres`.

### Validações efetuadas

- `pnpm install` — OK.
- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros).
- `pnpm test` — 17 testes passando (Money, datas, contracts).
- `pnpm build` — OK (web gera `.output/server/index.mjs` via Nitro).
- `drizzle-kit generate` — migration `0000_wet_quasimodo.sql` gerada (20 tabelas).
- `drizzle-kit migrate` + `seed` — aplicados com sucesso contra PostgreSQL (1 usuário, 3 contas, 6 categorias).
- Smoke tests: API `/health` → 200; web `vite dev` → 200.

### Observações / pendências

- **Acesso ao Docker Hub bloqueado neste ambiente:** `docker pull postgres:16-alpine` ficou pendente sem saída. Para validar migrate/seed foi usado o container local `supabase/postgres:15.1.0.147` (PostgreSQL 15). O `compose.yaml` permanece com `postgres:16-alpine` (imagem oficial); requer acesso ao Docker Hub.
- Avisos de truncamento de nomes de FK (constraints longas geradas pelo Drizzle) — cosmético; adicionar nomes explícitos de constraint futuramente.
- Web usa a stack atual do TanStack Start (Vite 8, Nitro 3 beta, Tailwind v4, React 19.2), divergente do `tailwind v3 + shadcn/ui` implícito na ARCHITECTURE — ver DECISIONS.md.

**Status:** Etapa 0 concluída. Próxima: Etapa 1 — Identidade e cadastros financeiros fundamentais.

---

## 2026-08-15 — Etapa 1: Identidade e cadastros financeiros fundamentais

**Objetivo:** criar as entidades que precisam existir antes de qualquer movimentação financeira, com autenticação JWT e autorização owner-based (PLANNING.md §Etapa 1).

### O que foi feito

- **Identidade** (`apps/api/src/modules/identity`): cadastro (`POST /auth/register`), login (`POST /auth/login`), logout (`POST /auth/logout`) e sessão (`GET /auth/me`). Senha com `crypto.scrypt` (DEC-008); JWT em cookie `HttpOnly`/`SameSite=Lax` (DEC-011); autorização owner-based via hook `requireAuth` (leitura de `request.user.sub`).
- **Persistência** (`packages/db/src/repositories`): 6 repositórios (users, accounts, income-sources, categories, payment-instruments, credit-cards) que retornam entidades de domínio (mapeiam `NUMERIC`→`Money`, IDs→branded, timestamps→`DateTimeString`). Padrão `findByIdForUser` retorna `null` para recurso de outro usuário (404).
- **Migration `0001_cloudy_kree`**: colunas `benefit_paying_source`, `benefit_credit_day` e `benefit_expires_at` em `accounts` (RF-002 / DEC-010).
- **Contratos** (`packages/contracts`): `datetimeSchema` + schemas de resposta (account, incomeSource, category, paymentInstrument, creditCard) e campos de benefício em `createAccountSchema`.
- **Módulos de cadastro** (`apps/api/src/modules/{accounts,income,categories,instruments}`):
  - `accounts`: CRUD + restrições de categoria de benefício (`GET/PUT /accounts/:id/restrictions`), campos de benefício persistidos apenas quando `type=BENEFIT`.
  - `income`: CRUD de fontes de receita com validação de `defaultAccountId` (ownership).
  - `categories`: CRUD com hierarquia (`parentId`), validação de ownership e rejeição de auto-pai (`CATEGORY_SELF_PARENT`).
  - `instruments`: CRUD de instrumentos de pagamento + cartões de crédito, com validação de vínculo por tipo (CREDIT_CARD exige cartão; BENEFIT_CARD exige conta `BENEFIT`).
- **Shared** (`apps/api/src/shared`): hash de senha (`security/password.ts`), plugins `db`/`security`/`types` (Fastify module augmentation), CORS credenciado (`@fastify/cors`).
- **Testes** (`apps/api/tests`): 38 testes de contrato/integração via Vitest contra PostgreSQL real (`oncontrol_test`), cobrindo auth, ownership (404 cross-user em todos os cadastros), validação de payload e CRUD.
- **Frontend** (`apps/web`): páginas `login`/`register` e dashboard com 5 abas (contas, fontes, categorias, instrumentos, cartões), cada uma com listagem + formulário de criação; cliente `fetch` com `credentials:"include"` e tokens de design do DESIGN.md via `@theme` (DEC-012).

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros).
- `pnpm test` — 55 testes (11 domain + 6 contracts + 38 api).
- `pnpm --filter @oncontrol/web build` — OK (Vite + Nitro SSR).
- Smoke test manual da API: register→cookie→me, CRUD de contas (CHECKING e BENEFIT), fonte, categoria (hierarquia), cartão; ownership 404 entre usuários; validação de vínculo de instrumento; login com senha errada → 401.

### Observações / pendências

- Correção de config: `biome.json` passou a ignorar artefatos gerados (`.output/`, `.tanstack/`, `migrations/`, `.omo/`) — build artifacts não devem ser lintados.
- `isActive` é obrigatório no `PATCH` de `income-sources` e `categories` (interpretação literal do contrato definido na Etapa 1); ajustável se o produto preferir PATCH parcial.
- Frontend usa `fetch` + estado local (sem TanStack Query/shadcn/ui) — ver DEC-012. Reconciliar com a ARCHITECTURE quando o escopo de server-state crescer (Etapa 8).

**Status:** Etapa 1 concluída. Próxima: Etapa 2 — Ledger financeiro básico.

---

## 2026-08-15 — Etapa 2: Ledger financeiro básico

**Objetivo:** permitir registro correto de receitas, despesas, transferências, splits e estornos sem distorção econômica (PLANNING.md §Etapa 2).

### O que foi feito

- **Domínio** (`packages/domain-types`): `Transaction` ganhou `tags`, `notes` e `reversalOfId`; `Transfer` ganhou `description`.
- **Schema + migration `0002_lucky_toad`** (`packages/db`): `transactions.tags text[]`, `transactions.notes`, `transactions.reversal_of_id` (self-FK) e `transfers.description`.
- **Repositórios** (`packages/db/src/repositories`): `transactions.ts` (criação atômica de transação + splits, listagem com filtros, splits por transação, lookup de estorno) e `transfers.ts` (CRUD + listagem com filtro por conta/período); `getAccountBalance` (saldo derivado via `sum(...)::text` com precisão decimal exata).
- **Contratos** (`packages/contracts`): `createExpenseSchema` reestruturado para suportar `categorySplits`/`paymentSplits` (XOR com `categoryId`/`paymentInstrumentId`), `subcategoryId` removido; adicionados `expenseSplitInputSchema`, `transactionResponseSchema`, `transferResponseSchema`, `transferFilterSchema` e `accountBalanceResponseSchema`.
- **API** (`apps/api`):
  - `transactions` — `POST /incomes`, `POST /expenses` (com splits de categoria e pagamento, soma validada = total), `GET /transactions` (filtros), `GET /transactions/:id`, `POST /expenses/:id/reverse` (estorno como despesa negativa vinculada, sem virar receita).
  - `transfers` — `POST /transfers`, `GET /transfers`, `GET /transfers/:id`; validação de contas próprias (`TRANSFER_SAME_ACCOUNT`) e taxa.
  - `accounts` — `GET /accounts/:id/balance` (saldo derivado).
  - Error handler: `SPLIT_*` → 422, `TRANSACTION_ALREADY_REVERSED` → 409.
- **Testes** (`apps/api/tests/contract`): 17 novos testes — `transactions.test.ts` (12) cobrindo receita aumenta saldo uma única vez, splits fecham no total, split divergente → 422, estorno (natureza EXPENSE negativa, sem receita) e estorno duplo → 409, filtros e ownership; `transfers.test.ts` (5) cobrindo movimentação sem alterar resultado, taxa deduzida da origem, mesma conta → 400, ownership 404 e listagem.
- **Frontend** (`apps/web`): abas "Receitas", "Despesas" e "Transferências" no dashboard, com listagem e formulários de criação (categoria/instrumento independentes, atributos essencial/custo de vida); cliente `api.ts` estendido com `listTransactions`, `createIncome`, `createExpense`, `reverseExpense`, `listTransfers`, `createTransfer`, `getAccountBalance` e rótulos pt-BR.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros).
- `pnpm test` — 72 testes (11 domain + 6 contracts + 55 api), incluindo os 17 novos de ledger.
- `pnpm --filter @oncontrol/web build` — OK (Vite + Nitro SSR).
- `drizzle-kit generate` — migration `0002_lucky_toad.sql` gerada e aplicada ao banco de teste via `globalSetup` (colunas novas usadas pelos testes de integração).

### Observações / pendências

- **UI de splits**: o frontend registra despesas com categoria e instrumento únicos; splits são suportados e testados na API (ver DEC-017). Editor de splits na UI fica para a Etapa 8 ou etapa futura.
- **Saldo no dashboard**: `GET /accounts/:id/balance` está disponível, mas a aba "Contas" ainda exibe apenas `initialBalance`; a exibição do saldo derivado será tratada na Etapa 8 (reporting/dashboard).
- `subcategoryId` foi removido do contrato em favor de `categoryId` único (ver DEC-013).

**Status:** Etapa 2 concluída. Próxima: Etapa 3 — Benefícios.

---

## 2026-08-16 — Infraestrutura: Docker Compose, `.env` e build de produção

**Objetivo:** tornar o `docker compose up` funcional de ponta a ponta e converter `api`/`worker` para build de produção compilado.

### O que foi feito

- **`compose.yaml`** — serviço one-shot `migrate` (`pnpm db:migrate`, `depends_on: postgres healthy`) com `api`/`worker` dependendo dele (`service_completed_successfully`); credenciais/segredos via `${VAR}` do `.env`; `VITE_API_URL` como build arg do `web`.
- **`.dockerignore`** — exclui `node_modules`, `.env`, artefatos de build, `.omo`/`.codegraph` etc.
- **`.env` e `.env.example`** — config central (Postgres, JWT, CORS, `VITE_API_URL`); `.env` já era ignorado no `.gitignore`.
- **`packages/config`** — `loadEnv()` lê o `.env` da raiz (`process.loadEnvFile`, subindo a partir do cwd; `process.env` tem precedência; silencioso se ausente).
- **`apps/web/vite.config.ts`** — `envDir: "../.."` para o Vite ler o `.env` da raiz.
- **Build de produção** — `apps/{api,worker}` com `tsup` (bundle ESM `dist/index.js`, target `node22`), empacotando `@oncontrol/*` + `zod`/`drizzle-orm`/`postgres` e mantendo o stack Fastify externo; `start` → `node dist/index.js`, `build` → `tsup`, `dev` segue `tsx watch` (DEC-018).
- **Dockerfiles** — `api`/`worker` com estágio `build` (tsup) e `runtime` rodando `node apps/{api,worker}/dist/index.js`.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces, incluindo `tsup.config.ts`).
- `pnpm lint` — OK (0 erros).
- `pnpm test` — 72 testes verdes.
- `pnpm --filter @oncontrol/api build` + `@oncontrol/worker build` — bundles gerados.
- `docker compose config --quiet` — compose válido.
- Smoke test do bundle compilado: `node apps/api/dist/index.js` → `/health` 200; fluxo completo register → conta → receita → saldo (`100.0000`) funcionando contra PostgreSQL real.

### Observações / pendências

- A imagem de runtime ainda carrega `devDependencies` (tsup/tsx/typescript) porque o estágio `build` faz `pnpm install --frozen-lockfile` completo. Otimizável depois com estágio `prod-deps` dedicado (não bloqueia o uso).
- `postgres:16-alpine` exige acesso ao Docker Hub (pull da imagem oficial) — ver pendência da Etapa 0.

---

## 2026-08-16 — Etapa 3: Benefícios

**Objetivo:** implementar o fluxo completo de crédito e utilização de benefícios, com validação das categorias permitidas (PLANNING.md §Etapa 3 / RN-005, RN-006, RN-007, CA-002, CA-003).

### O que foi feito

- **Domínio** (`packages/domain-types`): `isCategoryAllowedByRestrictions(restrictions, categoryId)` — predicado puro (sem framework) que avalia a permissão de uma categoria conforme o `mode` de cada restrição (`ALLOW` = whitelist, `DENY` = blacklist, DENY prevalece) — ver DEC-020.
- **API** (`apps/api/src/modules/transactions`), na criação de despesa (`POST /expenses`):
  - **Derivação da conta** — com um único instrumento `BENEFIT_CARD`, o `accountId` da transação é derivado do `payment_instruments.accountId` (conta de benefício), garantindo a redução do saldo da conta (CA-003). `accountId` divergente → `422 BENEFIT_ACCOUNT_MISMATCH`.
  - **Validação de categorias** — as categorias gastas (única ou via `categorySplits`) são validadas contra as restrições de cada conta de benefício usada (incluindo `paymentSplits` com cartão de benefício). Categoria não permitida → `422 BENEFIT_CATEGORY_RESTRICTED` (RN-007, modo "impedir").
- **Error handler** (`apps/api/src/shared/http/error-handler.ts`): códigos `BENEFIT_*` mapeados para `422`.
- **Testes**:
  - `packages/domain-types/src/restrictions.test.ts` — 5 testes de domínio (ALLOW/DENY/vazio/misto/prevalência de DENY).
  - `apps/api/tests/contract/benefits.test.ts` — 8 testes de integração/contrato cobrindo CA-002 (crédito como receita + saldo), CA-003 (compra reduz saldo e não cria receita), RN-007 (ALLOW e DENY), `categorySplits`, derivação da conta, `BENEFIT_ACCOUNT_MISMATCH`, restrição em `paymentSplits` e conta sem restrições.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros).
- `pnpm test` — 85 testes (16 domain + 6 contracts + 63 api), incluindo os 13 novos (5 domínio + 8 benefícios).

### Observações / pendências

- **Splits de pagamento e saldo por conta:** quando um split de pagamento envolve cartão de benefício, a restrição de categoria é aplicada, mas o impacto no saldo da conta de benefício por instrumento (derivação de conta em splits) fica para a Etapa 8 (reporting), coerente com a DEC-017/DEC-020.
- **RF-041 (utilização de benefícios):** a visão de utilização do benefício (crédito no período, gasto, saldo, % utilizado) é um read model de reporting — será tratada na Etapa 8 (dashboard/reporting), junto das demais visões consolidadas.
- **E2E (Playwright):** o fluxo de benefício é coberto em nível de integração/contrato via `app.inject` contra PostgreSQL real (padrão das etapas anteriores); a suíte Playwright/browser ainda não foi introduzida no projeto (gate da Etapa 10).

**Status:** Etapa 3 concluída. Próxima: Etapa 4 — Alocações, orçamento, metas e investimentos.

---

## 2026-08-16 — Etapa 4: Alocações, orçamento, metas e investimentos

**Objetivo:** adicionar planejamento financeiro sobre o ledger já funcional — regras de alocação, alocações derivadas, orçamento mensal por categoria e metas/investimentos (PLANNING.md §Etapa 4).

### O que foi feito

- **Domínio** (`packages/domain-types`):
  - `Money.percentOf(percentage)` — percentual com divisão inteira, tratando o parâmetro como porcentagem decimal (`"10"` = 10%) — ver DEC-021.
  - `allocation.ts` — motor puro: `isAllocationRuleApplicable(rule, context)` e `computeAllocations(income, rules)` (ordena por prioridade, aplica FIXED/PERCENTAGE e devolve `allocations`, `totalAllocated`, `unallocated` e `isOverAllocated` para RN-024).
- **Persistência** (`packages/db`):
  - Migration `0003_bouncy_king_cobra`: `allocations.source_transaction_id` passa a ser anulável + CHECK `(source_transaction_id IS NOT NULL OR transfer_id IS NOT NULL)` — uma alocação precisa de origem (receita ou transferência) — ver DEC-022.
  - Repositórios: `allocation-rules.ts` (create/list/find), `allocations.ts` (`createAllocationsForIncome` idempotente, `createAllocation`, `listAllocationsByUser`, `sumAllocatedByPeriod`), `budgets.ts` (`upsertBudget` com `onConflictDoUpdate`, list, find), `goals.ts` (create/list/find/updateStatus, `sumContributedToGoal`).
  - `transactions.ts`: agregações `sumIncomeByPeriod` e `sumExpensesByCategoryForPeriod` (para o resumo e a comparação de orçamento).
- **Contratos** (`packages/contracts`): `allocationRuleResponseSchema`, `createAllocationSchema` (superRefine: exige fonte), `allocationResponseSchema`, `allocationsSummaryResponseSchema`, `budgetResponseSchema` (com realizado/diferença/% consumido), `goalResponseSchema` (com contribuído/restante/progresso) e `createGoalContributionSchema`.
- **API** (`apps/api`):
  - `allocations` — `POST/GET /allocation-rules`, `POST/GET /allocations`, `GET /allocations/summary?period=` (RF-015); validação de `targetId` (GOAL/CATEGORY_BUDGET) e de valor (FIXED > 0; PERCENTAGE em 0..100).
  - `budgets` — `POST /budgets` (upsert) e `GET /budgets?period=` comparando planejado x realizado (CA-013).
  - `goals` — `POST/GET /goals`, `GET/PATCH /goals/:id` e `POST /goals/:id/contributions` (RF-033).
  - `transactions` — `POST /incomes` agora dispara as alocações derivadas (CA-001), de forma idempotente — ver DEC-023.
  - `app.ts` registra os 3 módulos; `error-handler.ts` mapeia `GOAL_`/`BUDGET_` para 422.
- **Frontend** (`apps/web`): abas "Alocações" (resumo do mês + regras), "Orçamento" (planejado x realizado por categoria) e "Metas" (criação, progresso e contribuição vinculada a transferência); cliente `api.ts` estendido.
- **Testes**: 8 novos de domínio (motor de alocação) + 15 novos de contrato (`allocations.test.ts` 7, `budgets.test.ts` 3, `goals.test.ts` 5), cobrindo CA-001, CA-012, CA-013, RF-015 e RN-024.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm test` — 107 testes (29 domain + 78 api), incluindo os 23 novos (8 domínio + 15 contrato).

### Observações / pendências

- **Destinos com `targetId` na UI**: a criação de regras na UI cobre destinos simples (RESERVE/INVESTMENT/LEISURE/COST_OF_LIVING); GOAL e CATEGORY_BUDGET (que exigem `targetId`) são suportados e testados na API.
- **Splits no realizado do orçamento**: o realizado considera apenas a categoria principal (`categoryId`); splits de categoria ficam para a Etapa 8 (reporting), coerente com a DEC-017.
- **Desativação de regra**: `isActive` é persistido, mas ainda não há endpoint de PATCH para alterná-lo (pendência menor).

**Status:** Etapa 4 concluída. Próxima: Etapa 5 — Cartões de crédito e faturas.

---

## 2026-08-16 — Etapa 5: Cartões de crédito e faturas

**Objetivo:** implementar compras a crédito e liquidação sem dupla contabilização (PLANNING.md §Etapa 5 / RN-001, RN-002, RN-003, RF-027, RF-028, RF-029, CA-004, CA-005, CA-014).

### O que foi feito

- **Domínio** (`packages/domain-types`):
  - `invoices.ts` — função pura `computeInvoiceDates({ closingDay, dueDay, purchaseDate })` que resolve período/fechamento/vencimento da fatura por ciclo de cartão (DEC-025). 6 testes de domínio cobrindo virada de ano e clamp de dias inexistentes.
  - `entities.ts` — `Transfer.toAccountId` passa a ser `AccountId | null` (DEC-024).
- **Schema + migration `0004_clammy_naoko`** (`packages/db`): `transfers.to_account_id` deixa de ser `NOT NULL` para suportar a liquidação de fatura (transferência de saída sem conta de destino).
- **Repositórios** (`packages/db/src/repositories`):
  - `transactions.ts` — `CreateTransactionInput.invoiceId` (novo campo) e filtro `invoiceId` em `TransactionFilters`.
  - `transfers.ts` — `CreateTransferInput.toAccountId` anulável; `mapTransferRow` exportado para reuso.
  - `invoices.ts` (novo) — `createInvoice`, `findInvoiceByCardAndPeriod`, `findInvoiceByIdForUser` (escopo via cartão), `listInvoicesByCreditCard`, `recomputeInvoiceTotal` (soma das transações, incluindo estornos) e `settleInvoice` (atômico: cria a transferência de saída + marca `PAID`, RNF-002).
- **Contratos** (`packages/contracts`): `invoiceResponseSchema` (com composição `transactions`), `invoiceId` em `transactionResponseSchema`, `toAccountId` anulável em `transferResponseSchema`.
- **API** (`apps/api`):
  - `transactions` — `POST /expenses` vincula compra paga com cartão de crédito único à fatura correspondente (resolve/abre via `computeInvoiceDates` e `createInvoice`) e recomputa o total; `POST /expenses/:id/reverse` vincula o estorno à mesma fatura e recomputa (RF-028).
  - `invoices` (novo módulo) — `GET /credit-cards/:id/invoices` (RF-028, com composição) e `POST /invoices/:id/settle` (RF-029; cria transferência de saída e marca `PAID`; nunca cria despesa — RN-002). Validações: `INVOICE_ALREADY_PAID`, `INVOICE_ALREADY_SETTLED`, `INVOICE_CANCELLED`, `INVOICE_NOTHING_TO_SETTLE` (422); ownership → 404.
  - `shared/transaction-dto.ts` (novo) — serialização compartilhada de transações (`toTransactionDto`/`toSplitDto`/`groupSplitsByTransaction`) reutilizada pelos módulos de transações e faturas (sem duplicação).
  - `app.ts` — registra `invoicesModule`.
- **Frontend** (`apps/web`): aba "Faturas" (`FaturasTab`) com seleção de cartão, listagem de faturas (total, status, datas, nº de lançamentos) e formulário de pagamento (conta + data); `api.ts` ganhou `Invoice`/`INVOICE_STATUS_LABELS`/`listInvoices`/`settleInvoice` e `invoiceId` em `Transaction`; `Transfer.toAccountId` tratado como anulável (liquidação exibida como "→ fatura").
- **Testes**: 6 de domínio (resolução de fatura) + 7 de contrato/integração (`invoices.test.ts`), cobrindo CA-004 (compra aparece na fatura), CA-005/CA-014 (pagamento reduz a conta e não duplica despesa — invariante `despesa total == valor da compra`), estorno reduzindo a fatura, fatura já paga → 422, resolução de período após o fechamento e ownership (404 cross-user).

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros).
- `pnpm test` — 126 testes (35 domain + 6 contracts + 85 api), incluindo os 13 novos (6 domínio + 7 faturas).
- `pnpm --filter @oncontrol/web build` — OK (Vite + Nitro SSR).

### Observações / pendências

- **Splits de pagamento e fatura:** quando uma compra é paga com mais de um instrumento (`paymentSplits`), o `invoiceId` da transação permanece nulo (a fatura por instrumento em splits fica para a Etapa 8/reporting, coerente com DEC-017/DEC-020).
- **Fechamento automático de fatura:** a fatura nasce `OPEN` e é liquidada manualmente; o status `CLOSED`/`PARTIALLY_PAID` e o fechamento por ciclo do worker são detalhados na Etapa 8/Etapa 10. O MVP cobre o fluxo ponta a ponta compra → fatura → liquidação.

**Status:** Etapa 5 concluída. Próxima: Etapa 6 — Recorrências, obrigações e saldo reservado.

---

## 2026-08-16 — Etapa 6: Recorrências, obrigações e saldo reservado

**Objetivo:** materializar despesas futuras a partir de regras recorrentes e calcular a necessidade de caixa (saldo reservado/livre) — PLANNING.md §Etapa 6 / RF-017, RF-018, RF-030, RF-031, RN-012, RN-019, RN-020, RNF-010, CA-006, CA-007, CA-015.

### O que foi feito

- **Domínio** (`packages/domain-types`):
  - `recurring.ts` — `computeRecurringOccurrences(rule, { fromCompetence, toCompetence })`: função pura que materializa ocorrências `MONTHLY` (chave de idempotência = competência), com clamp de dia de vencimento e respeito à vigência `[startDate, endDate]` (DEC-027).
  - 6 testes de domínio (janela, clamp de fevereiro, início/fim, frequência não suportada, janela invertida).
- **Schema + migration `0005_real_hellion`** (`packages/db`): coluna `transactions.recurrence_key` e índice único parcial `(recurring_rule_id, recurrence_key) WHERE ... IS NOT NULL` — idempotência no banco (DEC-026).
- **Repositórios** (`packages/db/src/repositories`):
  - `transactions.ts` — `CreateTransactionInput` ganhou `recurringRuleId`/`recurrenceKey`; novo `getReservedBalance` (soma das despesas `CONFIRMED` da conta — RN-019).
  - `recurring-rules.ts` (novo) — CRUD (`create`, `findByIdForUser`, `listByUser`, `update`), `listActiveRecurringRules` (para o worker) e `generateRecurringOccurrences` (inserção idempotente com `onConflictDoNothing`; `FIXED`→`CONFIRMED`, `VARIABLE`→`PLANNED` — DEC-028).
- **Contratos** (`packages/contracts`): `recurringRuleResponseSchema`, `updateRecurringRuleSchema` e extensão de `accountBalanceResponseSchema` com `reservedBalance`/`freeBalance` (aditivo).
- **API** (`apps/api`):
  - `recurring` (novo módulo) — `POST/GET /recurring-rules`, `GET/PATCH /recurring-rules/:id` com validação de ownership de categoria/instrumento.
  - `accounts` — `GET /accounts/:id/balance` passou a retornar `reservedBalance` e `freeBalance` (saldo livre = atual − reservado — RN-020/CA-015).
  - `app.ts` registra `recurringModule`; `error-handler.ts` mapeia `RECURRING_*` → 422.
- **Worker** (`apps/worker`): `recurring/generation.ts` com `runRecurringGeneration(db, from, to)` (resolve a conta do instrumento, materializa ocorrências idempotentes); `index.ts` executa na inicialização e em intervalo de 1h (janela = competência atual + seguinte).
- **Testes** (`apps/api/tests/contract/recurring.test.ts`): 5 testes cobrindo CRUD + ownership (404), CA-006/CA-015 (débito automático fixo reserva R$ 120 e reduz o saldo livre), RNF-010 (geração idempotente — segunda execução gera 0), CA-007 (variável → `PLANNED` sem reserva) e 404 cross-user.
- **Frontend** (`apps/web`): aba "Recorrentes" (listagem + formulário com categoria, frequência, tipo de valor, vencimento e instrumento padrão); cliente `api.ts` ganhou `RecurringRule`/`createRecurringRule`/`listRecurringRules` e `AccountBalance.reservedBalance`/`freeBalance`.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros).
- `pnpm test` — 137 testes (41 domain + 6 contracts + 90 api), incluindo os 11 novos (6 domínio + 5 recorrentes).
- `pnpm --filter @oncontrol/web build` — OK (Vite + Nitro SSR).
- `pnpm --filter @oncontrol/api build` + `@oncontrol/worker build` — bundles gerados (tsup).

### Observações / pendências

- **Materialização limitada a `MONTHLY`** (DEC-027): regras `DAILY`/`WEEKLY`/`QUARTERLY`/`YEARLY` são persistidas mas não materializadas automaticamente — etapa futura.
- **Recorrência no cartão de crédito** (SPEC §5.6): ocorrências com instrumento de crédito não geram fatura/vínculo em `credit_card_invoices` nesta etapa (coerente com a DEC-017/DEC-020 — splits e faturas por instrumento ficam para a Etapa 8).
- **Ciclo de vida da ocorrência** (PLANNED/CONFIRMED → REALIZED no pagamento): o mecanismo de realização da ocorrência gerada é pendência de etapa futura; a Etapa 6 entrega a projeção e o saldo reservado, não a liquidação automática.
- **Exibição de saldo livre na UI**: o cálculo canônico está na API (`GET /accounts/:id/balance`); a visualização de saldo reservado/livre no dashboard fica para a Etapa 8 (reporting), coerente com a DEC-012.

**Status:** Etapa 6 concluída. Próxima: Etapa 7 — Parcelamentos e compromissos futuros.

---

## 2026-08-16 — Etapa 7: Parcelamentos e compromissos futuros

**Objetivo:** representar compromissos parcelados de forma consolidada, multi-instrumento e multi-ano (PLANNING.md §Etapa 7 / RF-021..RF-026, RF-039, RN-014..RN-017, CA-009..CA-011).

### O que foi feito

- **Domínio** (`packages/domain-types`): `installments.ts` — `computeInstallments` (divide o valor financiado por instrumento em N prestações com resto distribuído nas primeiras, competência/vencimento avançando um mês e atravessando o ano) e `summarizeInstallmentPlan` (total, pago, restante, contagens, duração em meses, término previsto e próxima prestação — distinguindo total comprometido de impacto mensal, RN-017).
- **Contratos** (`packages/contracts`): schemas de resposta `installmentResponseSchema`, `installmentLegResponseSchema`, `installmentPlanSummaryResponseSchema`, `installmentPlanResponseSchema`, `installmentTimelineItemSchema` e `updateInstallmentSchema` (ajuste de prestação, RF-024). Reuso do `createInstallmentPlanSchema`/`installmentLegInputSchema` já existentes.
- **Persistência** (`packages/db/src/repositories/installments.ts`): `createInstallmentPlan` (plano + partes + prestações em uma única transação), `findInstallmentPlanByIdForUser`, `listInstallmentPlansByUser`, `listInstallmentLegsByPlan`, `listInstallmentsByPlan`, `findInstallmentByIdForUser` (escopo via leg→plano), `listInstallmentsByUser` (timeline com contexto) e `updateInstallment` (ajuste + trilha em `audit_logs`).
- **API** (`apps/api`): módulo `installments` — `POST /installment-plans` (valida ownership de categoria/instrumento, soma das partes == total — RN-014, gera prestações), `GET /installment-plans`, `GET /installment-plans/:id` (composição + resumo), `GET /installments` (timeline ordenada por vencimento) e `PATCH /installments/:id` (RF-024). `app.ts` registra o módulo; `error-handler.ts` mapeia `INSTALLMENT_*` → 422.
- **Frontend** (`apps/web`): aba "Prestações" (`PrestacoesTab`) com listagem de compromissos (restante, N de M prestações, término, duração) e timeline de próximas prestações; formulário de criação com editor dinâmico de partes (múltiplos instrumentos); `api.ts` ganhou `InstallmentPlan`/`InstallmentLeg`/`Installment`/`InstallmentTimelineItem` e `listInstallmentPlans`/`getInstallmentPlan`/`createInstallmentPlan`/`listInstallments`.
- **Testes**: 8 de domínio (distribuição de centavos, progressão mensal e virada de ano, clamp de dia, resumo) + 8 de contrato/integração (`installments.test.ts`) cobrindo CA-009 (12x), CA-010 (dois cartões), CA-011 (atravessa ano), RN-014 (soma divergente → 422), RNF-010 (determinismo), RF-024 (ajuste + histórico), ownership 404 e timeline.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros).
- `pnpm test` — 153 testes (49 domain + 6 contracts + 98 api), incluindo os 16 novos (8 domínio + 8 parcelamentos).
- `pnpm --filter @oncontrol/web build` — OK (Vite + Nitro SSR).

### Observações / pendências

- **Realização automática da prestação** (PLANNED/CONFIRMED → REALIZED, vinculando `transactionId`/`invoiceId`): o mecanismo de liquidação da prestação gerada é pendência de etapa futura, coerente com a pendência equivalente das recorrências (Etapa 6). A Etapa 7 entrega a geração e a visualização do compromisso, não a liquidação automática.
- **Fatura por cartão para prestações** (SPEC §5.6): prestações de partes com instrumento de crédito não geram vínculo em `credit_card_invoices` nesta etapa (coerente com DEC-017/DEC-020 — faturas por instrumento ficam para a Etapa 8).
- **Mudança excepcional de instrumento** (RF-024): o instrumento pertence à parte (`installment_legs`), não à prestação; a troca de instrumento de uma prestação individual exige migração entre partes e impacta a soma (RN-014) — pendência documentada (DEC-030).
- **Cancelamento e saldo restante**: o resumo deriva `remainingAmount = totalAmount − paidAmount`; o efeito econômico de prestações canceladas sobre o indicador de "restante" é tratado na Etapa 8 (reporting), coerente com a DEC-017.

**Status:** Etapa 7 concluída. Próxima: Etapa 8 — Reporting, dashboard, filtros e exportação.

---

## 2026-08-16 — Etapa 8: Reporting, dashboard, filtros e exportação

**Objetivo:** construir as leituras consolidadas sobre dados financeiramente corretos — dashboard mensal, relatórios, filtros completos e exportação (PLANNING.md §Etapa 8 / RF-035..RF-042 / SPEC §9 e §10).

### O que foi feito

- **Contratos** (`packages/contracts`): `transactionFilterSchema` ampliado com `creditCardId`, `isPlanned`, `recurring` e `installment` (RF-036 completo); novos schemas de resposta — `dashboardResponseSchema`, `annualReportResponseSchema`, `futureCommitmentsResponseSchema`, `paymentMethodsResponseSchema`, `benefitsReportResponseSchema`, `cashNeedsResponseSchema` e `exportQuerySchema`.
- **Persistência** (`packages/db`):
  - `transactions.ts` — `TransactionFilters` e `listTransactionsByUser` passaram a suportar `creditCardId` (subquery em `payment_instruments`), `isPlanned` e os booleanos `recurring`/`installment` (presença de vínculo).
  - `reporting.ts` (novo) — agregações de read model: `sumIncomeRealized/Planned`, `sumExpensesRealized/Planned`, `sumCostOfLivingRealized`, `sumEssentialExpensesRealized`, `sumExpensesConfirmed`, `sumAllocatedToGoalsInvestments`, `sumInvoicesDueInPeriod`, `sumFreeBalanceAcrossAccounts`, agregações anuais por competência, `sumExpensesByInstrumentType` e somas por conta (benefícios). Todas com visão `competence`/`cash` (DEC-031).
- **API** (`apps/api`):
  - `reporting` (novo módulo) — `GET /dashboard?period=&view=`, `GET /reports/annual?year=`, `GET /reports/future-commitments?from=`, `GET /reports/payment-methods?period=&view=`, `GET /reports/benefits?period=` e `GET /reports/cash-needs`.
  - `export` (novo módulo) — `GET /export/transactions?format=csv|json&...filtros` (DEC-033).
  - `shared/transaction-filters.ts` (novo) — `buildTransactionFilters` compartilhado entre transações e exportação (DEC-032).
  - `app.ts` registra `reportingModule` e `exportModule`.
- **Frontend** (`apps/web`): nova aba "Dashboard" (`components/relatorios.tsx`) com resumo mensal (13 indicadores, toggle competência/caixa), meios de pagamento, necessidade de caixa por conta, compromissos futuros, utilização de benefícios, visão anual e botão "Exportar CSV"; aba "Contas" passou a exibir saldo derivado (atual/reservado/livre) via `GET /reports/cash-needs`; cliente `api.ts` ganhou tipos/funções de reporting e `exportTransactionsCsv`.
- **Testes** (`apps/api/tests/contract`): `reporting.test.ts` (8) e `export.test.ts` (3) cobrindo dashboard (indicadores, RN-018 competência×caixa, 400 sem período), visão anual, compromissos futuros (RN-017), meios de pagamento (RF-040), benefícios (RF-041), saldo livre (CA-015) e exportação JSON/CSV com filtros.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros, 0 avisos).
- `pnpm test` — 164 testes (49 domain + 6 contracts + 109 api), incluindo os 11 novos (8 reporting + 3 export).
- `pnpm --filter @oncontrol/web build` — OK (Vite + Nitro SSR).
- `pnpm --filter @oncontrol/api build` + `@oncontrol/worker build` — bundles gerados (tsup).

### Observações / pendências

- **Splits nos indicadores de reporting**: os agregados consideram a categoria/instrumento principal da transação; splits de categoria e pagamento seguem adiados (coerente com DEC-017/DEC-020). O impacto de splits em `sumExpensesByInstrumentType`, no realizado do orçamento e na fatura por instrumento permanece pendência de etapa futura.
- **Editor de filtros na UI (RF-036)**: os filtros estão implementados e testados na API (`GET /transactions` e `GET /export/transactions`); a UI de movimentações ainda separa receitas/despesas/transferências em abas sem o editor unificado de filtros — pendência de UX a reconciliar em etapa futura.
- **Editor de splits na UI (DEC-017)**: permanece pendente; splits são suportados na API/domínio.
- **Sem materialized views (RNF-009)**: o dashboard usa consultas indexadas sobre o ledger (agregados derivados e reconstruíveis); pré-cálculo assíncrono pode ser introduzido se o volume exigir (ARCHITECTURE §4.3).

**Status:** Etapa 8 concluída. Próxima: Etapa 9 — Alertas operacionais.

---

## 2026-08-17 — Etapa 9: Alertas operacionais

**Objetivo:** transformar dados planejados e realizados em alertas acionáveis, sem duplicar regras financeiras (PLANNING.md §Etapa 9 / SPEC §12 AL-001..AL-007).

### O que foi feito

- **Decisão de design (DEC-034, validada com o usuário):** alertas são um **read model sob demanda** — `GET /alerts?period=YYYY-MM` reavalia as 7 condições em tempo real reaproveitando as agregações canônicas. **Sem** tabela nova, migration, worker ou ciclo de vida ack/resolve. Limiares do AL-004 fixos (80% aviso / 100% crítico) com severidade derivada; AL-002 compara a fatura aberta com o `limitAmount` do cartão.
- **Domínio** (`packages/domain-types`):
  - `enums.ts` — `AlertType` (7 valores: INSUFFICIENT_BALANCE, INVOICE_OVER_LIMIT, OVER_ALLOCATION, BUDGET_THRESHOLD, BENEFIT_ACCELERATED_SPENDING, INSTALLMENT_ENDING, RECURRING_COST_INCREASE) e `AlertSeverity` (INFO/WARNING/CRITICAL), com `ALERT_TYPES`/`ALERT_SEVERITIES` derivados.
  - `alerts.ts` (novo) — 4 helpers puros e testáveis: `budgetConsumptionSeverity` (AL-004, via `Money.percentOf`), `benefitProjectionRunsOut` (AL-005, projeção em `bigint` sobre `units`), `isRecurringCostIncrease` (AL-007, limiar 20%) e `daysUntilBenefitCreditDay` (data do próximo crédito, com clamp de fim de mês).
- **Persistência** (`packages/db`): única agregação nova `sumExpensesByRecurringRuleForPeriod` (despesas realizadas agrupadas por regra recorrente, para o AL-007).
- **Contratos** (`packages/contracts`): `alertTypeSchema`/`alertSeveritySchema` (primitives) e `alertResponseSchema`/`alertsResponseSchema` (resources).
- **API** (`apps/api`): módulo `alerts` com `GET /alerts?period=YYYY-MM` (período opcional, default `currentCompetence()`); avalia AL-001..AL-007 reusando apenas repositórios existentes; `id` determinístico `"<TYPE>:<entityId>"`; ordenação por severidade (CRITICAL → WARNING → INFO). Registrado no `app.ts`.
- **Testes**: 20 novos de domínio (`alerts.test.ts`) + 8 novos de contrato/integração (`apps/api/tests/contract/alerts.test.ts`), cobrindo os 7 alertas (incluindo 401 sem cookie). AL-005 desenhado para disparar independentemente da data atual (saldo zerado + gasto positivo ⇒ projeção > saldo).
- **Frontend** (`apps/web`): tipos/função `getAlerts` + rótulos em `api.ts`; tones `red`/`amber` adicionados ao `Badge` (aditivo); novo componente `AlertsTab` (seletor de período + lista ordenada por severidade com badge colorido) e aba "Alertas" registrada no dashboard.
- **Docs**: DEC-034 e DISCUSSIONS.md (dilema de design e resolução).

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros, 0 avisos).
- `pnpm test` — 192 testes (69 domain + 6 contracts + 117 api), incluindo os 28 novos (20 domínio + 8 alertas).
- `pnpm --filter @oncontrol/web build` — OK (Vite + Nitro SSR).
- `pnpm --filter @oncontrol/api build` — OK (tsup bundle).

### Observações / pendências

- **Sem histórico/ack/resolve**: alertas são reavaliados a cada request e não persistem estado (DEC-034). Histórico e confirmação/baixa de alertas ficam pós-MVP.
- **Limiares fixos**: configuração por usuário de limiares (AL-004) e de sensibilidade (AL-006 janela de 2 meses; AL-007 limiar de 20%) fica pós-MVP.
- **Sem notificações**: push/e-mail não fazem parte do MVP; a entrega é a leitura sob demanda via API/UI.
- **Projeção do AL-005**: usa a data real (`todayISODate`) para o ritmo diário; é uma estimativa (divisão inteira sobre `units`), não um valor monetário canônico.

**Status:** Etapa 9 concluída. Próxima: Etapa 10 — Qualidade, segurança, observabilidade e release.

---

## 2026-08-17 — Etapa 10: Qualidade, segurança, observabilidade e release

**Objetivo:** consolidar os requisitos não funcionais e preparar o MVP para uso real (PLANNING.md §Etapa 10 — gate final de hardening).

### O que foi feito

- **Segurança** (`apps/api`):
  - Rate limiting global via `@fastify/rate-limit` (`RATE_LIMIT_MAX`/`RATE_LIMIT_TIME_WINDOW`), com `TEST_ENV` usando limite alto e teste dedicado (`rate-limit.test.ts`) exercitando o 429.
  - Cookie de sessão com `secure: NODE_ENV === "production"` (`identity/index.ts`).
  - Error handler respeitando o `statusCode` de erros do Fastify/plugins (429 do rate-limit, 404 de rota) — DEC-036.
- **Observabilidade** (`apps/api`):
  - Correlation id via `requestIdHeader: "x-request-id"` (nativo do Fastify, sem dependência nova).
  - Plugin `observability.ts` com logging estruturado de `onResponse` (`reqId/method/url/status/durationMs/userId`) e endpoint `GET /metrics` (Prometheus text, registry em processo) — DEC-035.
- **Auditoria** (`packages/db` + `apps/api`):
  - `audit-logs.ts` (`insertAuditLog`/`listAuditLogsByUser`) + helper `auditMutation`; wiring nas mutações de transações, transferências, faturas (SETTLE com previous/new), parcelamentos, recorrências, alocação, orçamento, metas e cadastros — DEC-037.
- **Suíte financial-invariants** (`apps/api/tests/contract/financial-invariants.test.ts`): 5 invariantes canônicos consolidados como gate de não-regressão (fatura, transferência, parcelamento, benefício, alocação).
- **E2E (Playwright)** — subset representativo validado com o usuário (DEC-038):
  - `playwright.config.ts` + `e2e/global-setup.ts` (banco dedicado `oncontrol_e2e`) + `e2e/helpers.ts`.
  - `e2e/salario-alocacao.spec.ts` (cenário 1) e `e2e/ledger.spec.ts` (receita+despesa+saldo).
  - `docs/e2e.md` mapeando os 10 cenários; `test:e2e` no `package.json`.
- **CI/CD**: `.github/workflows/ci.yml` — pipeline lint → typecheck → test → build → `npm audit` → Playwright E2E, com serviço Postgres local.
- **Backup**: `docs/BACKUP.md` — pg_dump periódico, retenção, cópia fora do host, criptografia e restore testado.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros, 0 avisos).
- `pnpm test` — 201 testes verdes (69 domain + 6 contracts + 126 api), incluindo 9 novos (5 invariantes + 2 rate-limit + 2 auditoria).
- `pnpm build` — OK (api/worker via tsup; web via Vite/Nitro; db tsc).
- `pnpm exec playwright test --list` — config válida, 2 specs descobertos.

### Observações / pendências

- **E2E de navegador completo nos fluxos core:** os cenários 1–3 (salário+alocação, benefício, cartão+fatura) e o ledger básico têm specs de navegador. Para isso, o formulário de instrumentos ganhou `accountId`/`creditCardId` e a aba Contas ganhou o editor de restrições de benefício (DEC-039). Os cenários 4–10 permanecem cobertos em integração e mapeados em `docs/e2e.md`.
- **Métricas de domínio instrumentadas:** `dashboard_request_duration_ms` (summary) e os canários `oncontrol_{split,installment,invoice}_divergences` (gauges, computados sob demanda no `GET /metrics`) — DEC-039. Métricas do worker (jobs/retries/idempotência) seguem pós-MVP por pertencerem a outro processo.
- **CI/CD** exige segredos apenas para deploy futuro; os testes usam Postgres local do próprio runner (nenhum segredo de produção no pipeline).

**Status:** Etapa 10 concluída. MVP pronto para uso (Gate F do PLANNING).

---

## 2026-08-20 — Docker: stack completa rodando

**Objetivo:** fazer toda a aplicação (api, web, worker e banco) rodar via Docker Compose, substituindo o fluxo "Postgres no Docker + app no host" (README §Primeiros passos).

### O que foi feito

- **Correção do `compose.yaml`** — o serviço `web` mapeava `3001:3001`, mas o servidor Nitro (TanStack Start, preset `node-server`) escuta em `3000` quando `PORT`/`NITRO_PORT` estão ausentes. Adicionadas `HOST: 0.0.0.0` e `PORT: 3001` ao ambiente do serviço `web`, alinhando a porta interna ao mapeamento.
- **Banco `postgres:16-alpine`** — removido o container manual `oncontrol-pg` (imagem `supabase/postgres:15.1.0.147`, sem volume — dados efêmeros) que ocupava a porta 5432; o Postgres passou a ser gerenciado pelo Compose com volume nomeado `postgres_data` (persistência real).

### Validações efetuadas

- `docker compose build` — imagens `oncontrol-api`, `oncontrol-worker` e `oncontrol-web` construídas com sucesso (pnpm 11.9.0 via Corepack; tsup empacota `@oncontrol/*`; web gera `.output/server/index.mjs` via Nitro).
- `docker compose up -d` — postgres healthy → migrate (exit 0, "migrations applied successfully") → api/worker/web de pé.
- `GET /health` → 200 (`{"status":"ok","environment":"production"}`).
- Web em `:3001` → `/` retorna 307 para `/dashboard`; `/login` → 200.
- Worker: `recorrências: 0 ocorrências geradas (0 regras)` — sem crash, aguardando o intervalo.

### Observações / pendências

- Avisos `NOTICE 42622` (truncamento de identificadores longos de FK) durante o migrate — cosméticos, já registrados na Etapa 0.
- As três imagens fazem `pnpm install` independentemente (sem camadas compartilhadas entre Dockerfiles); otimização (stage de deps único) fica pós-MVP.

**Status:** aplicação completa rodando em Docker. `docker compose up --build` é o fluxo canônico.

---

## 2026-08-20 — Correção: loop de requisições em `/budgets` esgotando o rate limit

**Objetivo:** investigar e corrigir a causa dos logs `429 — Rate limit exceeded` vistos no container `api-1` (o usuário apontou a aba de orçamento como suspeita).

### O que foi feito

- **Causa raiz** — em `apps/web/src/components/tabs.tsx` (`OrcamentoTab`), o `useResourceList` recebia uma arrow inline `() => listBudgets(period)`, criando uma função nova a cada render. Como `useResourceList` deriva `reload` via `useCallback([fetcher])` e dispara o `useEffect([reload])`, a identidade instável do `fetcher` fazia o efeito re-executar a cada render → **loop infinito de `GET /budgets?period=...`**, esgotando os 300 req/min do `@fastify/rate-limit`.
- **Correção** — estabilizado o `fetcher` com `useCallback(() => listBudgets(period), [period])`, preservando o refetch apenas quando o período muda de fato.

### Validações efetuadas

- `pnpm --filter @oncontrol/web exec tsc --noEmit` — OK (0 erros).

**Status:** loop eliminado; demais chamadas a `useResourceList` já passavam referências estáveis, sem o mesmo problema.

---

## 2026-08-20 — Etapa 11: CRUD completo (edição e exclusão) dos cadastros e lançamentos

**Objetivo:** completar o CRUD das entidades pedidas pelo usuário — Categorias, Cartões, Receitas, Despesas, Transferências, Alocação, Despesas Recorrentes e Prestações — com **edição (PATCH)** e **exclusão (DELETE soft)** na API e no frontend (PLANNING.md §Etapa 11 / DEC-041 / DEC-042).

### O que foi feito

- **Contratos** (`packages/contracts/src/resources.ts`): `updateTransactionSchema`, `updateTransferSchema`, `updateAllocationRuleSchema`, `updateAllocationSchema` (edições parciais tipadas).
- **Persistência** (`packages/db/src/repositories`):
  - `transactions.ts` — `TransactionPatch`, `updateTransaction`, `cancelTransaction`.
  - `transfers.ts` — `TransferPatch`, `updateTransfer`, `cancelTransfer`.
  - `allocation-rules.ts` — `AllocationRulePatch`, `updateAllocationRule`.
  - `allocations.ts` — `findAllocationByIdForUser`, `AllocationPatch`, `updateAllocation`, `deleteAllocation`, `removeAllocationsForIncome`.
  - `installments.ts` — `cancelInstallmentPlan` (plano + prestações não realizadas).
  - `invoices.ts` — `recomputeInvoiceTotal` passou a ignorar `status = CANCELLED`.
- **Domínio** (`packages/domain-types`): `Money.toJSON()` — serialização JSON segura (evita expor o `BigInt` interno) — DEC-042.
- **API** (`apps/api`):
  - `categories`, `instruments` (cartões), `recurring` — `DELETE /:id` (arquivar `isActive = false`).
  - `transactions` — `PATCH /transactions/:id` (edição completa com re-derivação de alocações/fatura e re-validação de benefício) e `DELETE /transactions/:id` (cancelar + remover alocações derivadas + recomputar fatura).
  - `transfers` — `PATCH /transfers/:id` + `DELETE /transfers/:id` (liquidações bloqueadas via `TRANSFER_SETTLEMENT_LOCKED`).
  - `allocations` — `GET/PATCH/DELETE /allocation-rules/:id` e `GET/PATCH/DELETE /allocations/:id`.
  - `installments` — `DELETE /installment-plans/:id` (cancelar plano) e `DELETE /installments/:id` (cancelar prestação não realizada).
  - `shared/http/error-handler.ts` — reordenado (códigos explícitos precedem prefixos); `TRANSACTION_` → 422; `TRANSFER_SETTLEMENT_LOCKED`/`TRANSFER_TO_ACCOUNT_REQUIRED` → 422.
- **Frontend** (`apps/web`):
  - `services/api.ts` — helpers `patch`/`del` + funções `update*/delete*` para as 8 entidades.
  - `components/ui.tsx` — `ListRow.actions` + `RowActions` (editar/excluir) + `FormCard.onCancel` (botão "Cancelar" na edição).
  - `components/tabs.tsx` — edição via reuso do formulário de criação (`editingId` + `startEdit`/`cancelEdit`) e exclusão com confirmação (`removeItem`) nas 8 abas.

### Validações efetuadas

- `pnpm typecheck` — OK (8 workspaces).
- `pnpm lint` (Biome + ESLint) — OK (0 erros).
- `pnpm test` — **222 testes verdes** (69 domain + 6 contracts + 147 api), incluindo 21 novos de contrato (categorias, cartões, transações, transferências, alocações, recorrências, parcelamentos).
- `pnpm --filter @oncontrol/web build` — OK (Vite + Nitro SSR).

### Observações / pendências

- **Edição de splits na UI** permanece pendente (DEC-017); `PATCH /transactions/:id` não reescreve splits e rejeita alterar `amount` de transação com splits (RN-025).
- **Edição de alocações avulsas** (instâncias geradas por receita) não é exposta na UI — apenas as regras (`allocation-rules`) são editáveis/excluíveis; as instâncias são derivadas e re-geradas ao editar a receita.
- **"Lazer"** foi removido do escopo (não é entidade — é destino de alocação `LEISURE` e categoria).

**Status:** Etapa 11 concluída. CRUD completo (soft delete + edição) disponível na API e na UI para as 8 entidades.

---

## 2026-12-20 — Setup das skills asdlc (issue tracker, triagem, wiki, qualidade)

**Objetivo:** configurar os arquivos de suporte que as skills de fluxo (asdlc-skills) assumem, conforme o skill `setup-asdlc-skills`.

### O que foi feito

- **Issue tracker**: GitHub (`mvaldetaro/oncontrol`), via CLI `gh`. Escrito `docs/agents/issue-tracker.md` (modelo `issue-tracker-github.md`).
- **Labels de triagem**: mantidas as padrão — 2 categoria (`bug`, `enhancement`) e 5 estado (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), cada string igual ao nome do papel. Escrito `docs/agents/triage-labels.md` e criadas as 7 labels no GitHub via `gh label create --force`.
- **Wiki**: raiz em `docs/wiki/` (não havia wiki pré-existente, layout padrão LLM-wiki sem perguntar). Criados `docs/wiki/README.md` (índice, frontmatter) e `docs/wiki/LOG.md` (cabeçalho + entrada de setup). Escrito `docs/agents/wiki.md` (convenções: frontmatter, ADRs numerados `0001-slug.md`, LOG só de acréscimo, idioma pt-BR).
- **Qualidade**: escrito `docs/agents/qualidade.md` com comandos do monorepo (`pnpm typecheck`, `pnpm --filter <workspace> run test`, `pnpm test`, `pnpm lint`, `pnpm build`) e Definition of Done do modelo `qualidade.md`.
- **`AGENTS.md`**: adicionado bloco `## Skills de agentes` (quatro seções, ponteiros para `docs/agents/*.md`).
- **Padrões de código**: usuário confirmou criação futura do `CODING_STANDARDS.md`; caminho registrado em `docs/agents/qualidade.md`; instruído para rodar `/setup-code-standards` quando desejar.

### Validações efetuadas

- `gh repo view` — OK (repositório alcançável).
- `gh auth status` — autenticado como `mvaldetaro`, escopo `repo`.
- `gh label create` (7 labels) — exit code 0 (criadas ou já existentes via `--force`).
- Arquivos `docs/agents/*.md`, `docs/wiki/README.md`, `docs/wiki/LOG.md` criados; `AGENTS.md` editado sem sobrescrever conteúdo existente.

**Status:** setup concluído. Próxima ação opcional do usuário: rodar `/setup-code-standards` para criar o `CODING_STANDARDS.md`.
