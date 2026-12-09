# Decisões e Memórias de Implementação

Registro das decisões arquiteturais e técnicas formalizadas durante a implementação.

---

## 2026-08-15 — Fundação (Etapa 0)

### DEC-001 — Representação monetária: `BigInt` escala 4 (`NUMERIC(19,4)`)

**Contexto:** a SPEC exige precisão decimal exata (RNF-001), sem ponto flutuante binário.

**Decisão:** `Money` é um value object imutável que armazena `units: bigint` escalado por `10^4` (4 casas decimais), com moeda `BRL`. No PostgreSQL, campos monetários usam `NUMERIC(19,4)` (nunca `REAL`/`FLOAT`/`DOUBLE`). Conversões para `number` são proibidas em cálculos canônicos.

**Justificativa:** elimina erro de arredondamento; alinha persistência (Drizzle mapeia `numeric` → string) e domínio; permite splits/alocações com soma exata (resto distribuído).

### DEC-002 — IDs opacos com tipos marcados (branded types)

**Contexto:** evitar troca acidental de IDs entre entidades (ex.: `AccountId` vs `UserId`).

**Decisão:** tipos `string & { __brand: "X" }` e fábrica `newId<"UserId">()` usando `crypto.randomUUID()`. No banco, IDs são `text` (UUID).

### DEC-003 — Módulos de domínio puros, sem framework

**Contexto:** ARCHITECTURE §1.1 exige que o domínio não dependa de Fastify/TanStack/Drizzle/PostgreSQL.

**Decisão:** `packages/domain-types` contém apenas primitivas puras (Money, datas, IDs, erros, enums, eventos). Regras financeiras canônicas viverão na camada de aplicação da API; `packages/db` é infraestrutura sem regras de negócio.

### DEC-004 — Drizzle com `AnyPgColumn` em referências cíclicas/forward

**Contexto:** schema com referências cruzadas (transactions ↔ installments) e self-reference (categories.parentId) causava erros de inferência circular no TypeScript.

**Decisão:** anotar callbacks de `references()` que apontam para frente/para si com tipo de retorno `(): AnyPgColumn =>`.

### DEC-005 — Stack web: TanStack Start atual (Vite 8 + Nitro 3 beta + Tailwind v4 + React 19.2)

**Contexto:** a ARCHITECTURE menciona "TanStack Start + React" e "Tailwind CSS + shadcn/ui", sem versões.

**Decisão:** usar o template oficial atual do TanStack Start (scaffold via `@tanstack/create-start`), que usa Vite 8, Nitro 3 (beta), Tailwind CSS v4 e React 19.2, com entry points auto-gerados (sem `client.tsx`/`server.ts` manuais) e `routeTree.gen.ts` gerado por `tsr generate`.

**Justificativa:** estrutura atual e oficial do framework; evita patterns legados.

**Impacto/pendência:** diverge do "Tailwind v3 + shadcn/ui". O shadcn/ui será reconciliado na Etapa 1 (suporta Tailwind v4). Nitro 3 está em beta — reavaliar na Etapa 10 (hardening/deploy).

### DEC-006 — TypeScript 5.9 em todo o monorepo (web incluído)

**Contexto:** o template do TanStack Start gerou `typescript ^6.0.2`, mas o restante do monorepo usa 5.9.

**Decisão:** manter TypeScript 5.9.3 uniforme (a stack do web não requer TS 6 em runtime; o `tsr generate`/Vite transpilam independentemente).

### DEC-007 — `packages/config` como config de ambiente (não duplica tooling)

**Contexto:** ARCHITECTURE lista `packages/config` como "Configuração TS/ESLint compartilhável".

**Decisão:** o tooling canônico (tsconfig/biome/eslint) vive na raiz (fonte única). `packages/config` concentra apenas a configuração de ambiente (Zod) e constantes compartilhadas entre api/worker, evitando duplicação.

---

## 2026-08-15 — Etapa 1 (Identidade e cadastros)

### DEC-008 — Hash de senha via `crypto.scrypt` (built-in do Node, zero dependência)

**Contexto:** a Etapa 1 exige cadastro/login (RF-001..RF-007) e o armazenamento seguro de senhas (RNF-006).

**Decisão:** usar `crypto.scrypt` nativo do Node 22 (sem nova dependência), com salt aleatório de 16 bytes e chave derivada de 64 bytes. Formato persistido `base64(salt):base64(hash)`. Comparação com `crypto.timingSafeEqual`.

**Justificativa:** evita dependências nativas (argon2/bcrypt) que complicam builds Docker e já são cobertas por primitivas seguras do runtime. Alternativa documentada para futura troca por argon2, se necessário.

### DEC-009 — Repositórios de persistência em `packages/db/src/repositories`

**Contexto:** ARCHITECTURE §1 coloca `repositories/` sob `packages/db`. Era preciso definir se os adapters de persistência retornam linhas Drizzle ou entidades de domínio.

**Decisão:** repositórios vivem em `packages/db/src/repositories/*`, recebem o cliente `Db` (Drizzle) por parâmetro e retornam entidades puras de `@oncontrol/domain-types` (mapeando `numeric` → `Money.fromDecimal`, IDs → `asId`). `packages/db` passa a depender de `@oncontrol/domain-types` (workspace). Não contêm regra de negócio.

**Justificativa:** mantém `packages/db` como infraestrutura pura e concentra o mapeamento row→entidade num único lugar; a autorização owner-based usa o padrão `findByIdForUser(db, userId, id)` (retorna `null` para recurso de outro usuário, indistinguível de inexistente — 404).

### DEC-010 — Campos específicos de conta de benefício (migration `0001`)

**Contexto:** RF-002 exige nome do benefício, fonte pagadora, categorias permitidas, data típica de crédito e expiração do saldo. O schema da Etapa 0 tinha apenas `isRestricted` + `account_category_restrictions`.

**Decisão:** adicionar à tabela `accounts` três colunas opcionais usadas somente quando `type = BENEFIT`: `benefit_paying_source` (text), `benefit_credit_day` (integer 1–31) e `benefit_expires_at` (date). Categorias permitidas continuam na tabela `account_category_restrictions`.

### DEC-011 — Transporte de autenticação: cookie HttpOnly + CORS credenciado

**Contexto:** web (3001) e API (3000) são processos distintos; o JWT já é registrado via `@fastify/jwt` + cookie na Etapa 0.

**Decisão:** JWT curto (15m) em cookie `HttpOnly`, `sameSite: "lax"` (localhost:3000 e :3001 são same-site, portas distintas), sem assinatura de cookie (o JWT já é assinado). Habilitar `@fastify/cors` com `origin: WEB_ORIGIN` e `credentials: true` para o cliente web. Autorização owner-based resolvida por `request.user.sub` (userId) em toda rota de recurso.

### DEC-012 — Frontend da Etapa 1: `fetch` + estado local, sem TanStack Query/shadcn/ui

**Contexto:** a ARCHITECTURE cita TanStack Query e shadcn/ui; o DESIGN.md define os tokens visuais. A Etapa 1 exige apenas cadastros (CRUD de baixa frequência) e autenticação.

**Decisão:** frontend com `fetch` + `credentials:"include"` e estado local (`useState`/`useEffect`), sem TanStack Query nem shadcn/ui. Tokens de cor/fonte do DESIGN.md aplicados via `@theme` do Tailwind v4 (sem arquivo de tema extra). Cookie `HttpOnly` transportado pelo navegador (não acessível ao JS).

**Justificativa:** evita o setup de SSR + QueryClient (dehydrate/hydrate) e a instalação do shadcn/ui sem necessidade no CRUD de cadastros. Reavaliar TanStack Query na Etapa 8 (reporting/dashboard) quando server-state e cache se tornarem relevantes.

---

## 2026-08-15 — Etapa 2 (Ledger financeiro básico)

### DEC-013 — Classificação econômica com `categoryId` único (hierarquia via `parentId`)

**Contexto:** a SPEC RF-008 menciona "Categoria" e "Subcategoria opcional", mas o modelo de dados canônico (SPEC §8) define apenas `categoryId` em `Transaction`, e `Category` já possui hierarquia (`parentId`). O contrato `createExpenseSchema` criado na Etapa 0 tinha um `subcategoryId` redundante.

**Decisão:** a transação referencia uma única `categoryId`, que pode ser uma categoria raiz ou uma subcategoria (a hierarquia é representada por `parentId` na própria categoria). O `subcategoryId` foi removido do contrato. Splits de categoria referenciam `categoryId` da mesma forma.

**Justificativa:** alinha contrato, entidade e SPEC §8; evita ambiguidade entre "categoria" e "subcategoria" quando a hierarquia já resolve a relação.

### DEC-014 — Estorno como despesa negativa vinculada (`reversalOfId`), nunca como receita

**Contexto:** RN-026 exige que estornos sejam vinculados ao lançamento original e não sejam tratados como receita independente.

**Decisão:** `POST /expenses/:id/reverse` cria uma nova `Transaction` com `nature = EXPENSE`, `amount = -original.amount` (negativo) e `reversalOfId = original.id` (coluna nova, self-FK). Splits do original são copiados com valores negados. O original permanece `REALIZED` (preserva trilha). Estorno duplo é bloqueado (`TRANSACTION_ALREADY_REVERSED`, 409).

**Justificativa:** o total de despesas é reduzido pela soma (original + negativo), sem criar receita; preserva auditabilidade.

### DEC-015 — Saldo de conta derivado (não armazenado)

**Contexto:** SPEC RF-001 lista "Saldo atual", mas o schema `accounts` só tem `initialBalance`. A SPEC §9.10 define `saldo = saldo atual - obrigações reservadas`; o saldo "atual" deve refletir o ledger.

**Decisão:** o saldo é calculado, nunca persistido mutável, como `inicial + receitas realizadas - despesas realizadas + transferências recebidas - transferências enviadas (valor + taxa)`. A taxa da transferência é deduzida da conta de origem e não entra como despesa. Exposto em `GET /accounts/:id/balance`.

**Justificativa:** evita divergência entre saldo armazenado e ledger; mantém precisão decimal exata (somas `NUMERIC` via SQL `sum(...)::text` → `Money.fromDecimal`).

### DEC-016 — Colunas novas do ledger (migration `0002`)

**Contexto:** a Etapa 2 exige tags, observações e vínculo de estorno em transações, e descrição em transferências — campos ausentes no schema da Etapa 0.

**Decisão:** migration `0002_lucky_toad` adiciona `transactions.tags text[] NOT NULL DEFAULT ARRAY[]::text[]`, `transactions.notes text`, `transactions.reversal_of_id text` (FK self → `transactions.id`), e `transfers.description text`.

### DEC-017 — Frontend da Etapa 2: categoria e instrumento únicos; splits só na API

**Contexto:** RF-009/RF-010 exigem splits, mas um editor dinâmico de splits aumenta muito a complexidade da UI.

**Decisão:** o frontend registra despesas com uma única categoria e um único instrumento (caso mais comum). Splits são totalmente suportados e testados na API/domínio (integração). A UI de splits fica como pendência para a Etapa 8 (reporting/movimentações) ou etapa futura.

**Justificativa:** mantém a UI enxuta (Simplicidade) sem reduzir a capacidade do backend canônico.

---

## 2026-08-16 — Infraestrutura (Docker Compose, `.env` e build de produção)

### DEC-018 — Build de produção dos apps com `tsup` (bundle ESM)

**Contexto:** `api`/`worker` rodavam em produção via `tsx` (transpilação em runtime) e os pacotes do workspace (`@oncontrol/*`) exportam fonte `.ts` diretamente (`main`/`exports` → `./src/index.ts`). Um `tsc` simples não resolve os imports `.ts` dos workspace packages em runtime.

**Decisão:** build de produção com `tsup` (esbuild), gerando `apps/{api,worker}/dist/index.js` (ESM, target `node22`). O bundle empacota o código do app, os workspace packages (`noExternal: [/@oncontrol\//]`) e as bibliotecas puras (`zod`, `drizzle-orm`, `postgres`). O stack do Fastify (`fastify`, `@fastify/*`, `fastify-plugin`) permanece **externo** (são dependências diretas do app, resolvidas pelo `node_modules`). `start` vira `node dist/index.js`; `dev` continua com `tsx watch`.

**Justificativa:** elimina transpilação em runtime e o `tsx` no container; resolve a resolução de fonte `.ts` dos workspace packages (bundled); mantém o Fastify externo para evitar os pitfalls conhecidos de bundlar o sistema de plugins do Fastify. `zod`/`drizzle-orm`/`postgres` são empacotados porque o pnpm não hoisteia dependências transitivas para `apps/*/node_modules`.

### DEC-019 — `compose.yaml` com serviço `migrate` + `.env` como fonte única de config

**Contexto:** o `compose.yaml` não rodava migrations (a API subia contra banco vazio), não havia `.dockerignore` (o `COPY . .` arrastava `node_modules` do host) e os segredos estavam parcialmente hardcoded.

**Decisão:** serviço one-shot `migrate` (`pnpm db:migrate`, `depends_on: postgres healthy`) e `api`/`worker` com `depends_on: migrate → service_completed_successfully`. Adicionado `.dockerignore` (exclui `node_modules`, `.env`, artefatos). Criados `.env`/`.env.example` lidos pelo Compose (`${VAR}`), pela app (`process.loadEnvFile` subindo a partir do cwd, com precedência para `process.env`) e pelo web (`envDir: "../.."` no Vite). `VITE_API_URL` entra como build arg do web.

**Justificativa:** `docker compose up --build` sobe o sistema completo (banco → migrations → api/worker → web) sem passos manuais; `.env` centraliza segredos/config fora do repositório (já ignorado no `.gitignore`).

---

## 2026-08-16 — Etapa 3 (Benefícios)

### DEC-020 — Restrição de categoria de benefício (RN-007) e derivação de conta do cartão de benefício

**Contexto:** a Etapa 3 exige validar as categorias permitidas de uma conta de benefício (RN-007) e garantir que uma compra com cartão de benefício reduza o saldo da conta vinculada (CA-003). O schema já tinha `account_category_restrictions` (com `mode` ALLOW/DENY) e o vínculo `payment_instruments.accountId` para `BENEFIT_CARD`, mas nenhum enforcement no momento da despesa.

**Decisão:**
1. **Predicado puro no domínio** — `isCategoryAllowedByRestrictions(restrictions, categoryId)` em `packages/domain-types/src/restrictions.ts` (sem framework), reutilizável pela API e pelo reporting futuro. Semântica: `ALLOW` forma a whitelist; `DENY` forma a blacklist; uma categoria é permitida sse `(whitelist vazia || categoria ∈ whitelist) && categoria ∉ blacklist` (DENY prevalece sobre ALLOW).
2. **Enforcement por bloqueio** — quando a conta de benefício possui restrições configuradas (lista não vazia), o uso em categoria não permitida é **bloqueado** com `422 BENEFIT_CATEGORY_RESTRICTED` (RN-007 escolheu "impedir" em vez de "alertar" porque o MVP ainda não tem mecanismo de alerta — isso é Etapa 9). O campo `accounts.isRestricted` permanece descritivo; a lista de restrições é a fonte de verdade do enforcement.
3. **Derivação da conta de destino** — em uma despesa com um único instrumento `BENEFIT_CARD`, o `accountId` da transação é derivado do `payment_instruments.accountId` (a conta de benefício). Se o cliente informar uma `accountId` divergente → `422 BENEFIT_ACCOUNT_MISMATCH`. Em splits de pagamento, a conta não é derivada (não há conta única); o impacto no saldo por conta em splits fica para a Etapa 8 (reporting), coerente com a DEC-017.

**Justificativa:** centraliza a regra de restrição como função pura testável (testes de domínio) e orquestra o enforcement na camada de aplicação (API), sem alterar o modelo de dados. A derivação da conta garante o CA-003 sem depender do cliente lembrar de informar `accountId`.

---

## 2026-08-16 — Etapa 4 (Alocações, orçamento, metas e investimentos)

### DEC-021 — Percentual de alocação como decimal ("10" = 10%) + `Money.percentOf`

**Contexto:** `AllocationRule.allocationValue` é `NUMERIC(19,4)` (Money) e serve tanto para regras `FIXED` (valor absoluto) quanto `PERCENTAGE` (percentual). Era preciso definir a representação do percentual.

**Decisão:** para `allocationType = PERCENTAGE`, `allocationValue` é interpretado como um número percentual decimal em que `"10"` representa 10% (não `0.10`). O cálculo usa `Money.percentOf(percentage)`, que divide por 100 com divisão inteira (trunca) sobre as unidades escaladas — o resíduo é absorvido pelo "não alocado" no motor de alocações. Validação no boundary: `FIXED` exige `> 0`; `PERCENTAGE` exige `0 < valor <= 100`.

**Justificativa:** representação mais intuitiva para o usuário final de finanças pessoais; preserva a precisão decimal exata (sem `number`) e mantém a soma exata (o resto vira "não alocado").

### DEC-022 — `allocations.source_transaction_id` anulável + CHECK de origem (migration `0003`)

**Contexto:** o schema da Etapa 0 exigia `source_transaction_id NOT NULL` (a receita que financiou a alocação), mas RN-022/CA-012/RF-033 preveem alocações vinculadas a transferência (aporte em investimento/reserva) sem uma receita específica associada.

**Decisão:** tornar `source_transaction_id` anulável e adicionar `CHECK (source_transaction_id IS NOT NULL OR transfer_id IS NOT NULL)` — uma alocação precisa de ao menos uma origem: uma receita (`sourceTransactionId`) ou uma transferência real (`transferId`). Ambas podem coexistir (receita financiou e transferência moveu).

**Justificativa:** modela "alocação puramente orçamentária" (fonte = receita) versus "alocação vinculada a transferência" (RN-022) sem alterar as demais tabelas; o CHECK protege contra alocações sem origem.

### DEC-023 — Alocações derivadas síncronas e idempotentes no registro de receita

**Contexto:** CA-001 exige que o salário dispare as regras de alocação; ARCHITECTURE §6.1 permite alocações derivadas síncronas "desde que não sejam duplicadas".

**Decisão:** `POST /incomes` calcula as regras aplicáveis (predicado puro `isAllocationRuleApplicable`) e persiste as alocações via `createAllocationsForIncome`, que **remove as alocações anteriores daquela receita e insere as novas em uma única transação** (idempotente). A alocação não altera saldo (RN-021), então a consistência de saldo da receita não depende das alocações.

**Justificativa:** mantém o registro da receita e seus efeitos de saldo atômicos (via `createTransaction`) e trata as alocações derivadas como efeito secundário idempotente, sem duplicação em reexecuções.

---

## 2026-08-16 — Etapa 5 (Cartões de crédito e faturas)

### DEC-024 — Liquidação de fatura como transferência de saída sem conta de destino (`to_account_id` anulável)

**Contexto:** RF-029/RN-002/CA-005 exigem que o pagamento da fatura reduza a conta corrente sem gerar nova despesa. O `getAccountBalance` (DEC-015) calcula o saldo como `inicial + receitas - despesas + transferências recebidas - transferências enviadas`; logo, a liquidação precisa aparecer como uma saída para reduzir o saldo. Porém `transfers.to_account_id` era `NOT NULL`, e o pagamento de fatura não tem conta de destino — o dinheiro liquida a obrigação do cartão, não vai para outra conta.

**Decisão:** tornar `transfers.to_account_id` anulável (migration `0004_clammy_naoko`) e modelar a liquidação como uma `Transfer` de saída com `toAccountId = null`, referenciada por `credit_card_invoices.settled_by_transfer_id`. A `Transfer` de liquidação é criada atomicamente com a marcação da fatura como `PAID` (`settleInvoice` usa `db.transaction`, RNF-002). O endpoint `POST /transfers` (transferência manual) continua exigindo contas de origem e destino distintas — `toAccountId` nulo só ocorre em liquidações.

**Justificativa:** reutiliza o ledger de transferências (e, portanto, o cálculo de saldo existente) sem duplicar regras; a saída reduz a conta corrente na visão de caixa sem criar despesa econômica (RN-002), e a distinção "transferência manual vs liquidação" fica explícita pelo `settled_by_transfer_id`.

### DEC-025 — Resolução de fatura por ciclo de fechamento (`computeInvoiceDates`)

**Contexto:** RF-027 exige agrupar despesas de cartão em faturas conforme as regras de fechamento/vencimento do cartão (`closingDay`/`dueDay`). Era preciso definir uma regra determinística, pura e testável para o período, o fechamento e o vencimento de cada fatura.

**Decisão:** função pura `computeInvoiceDates({ closingDay, dueDay, purchaseDate })` em `packages/domain-types/src/invoices.ts`, com a convenção:
- compra em dia estritamente anterior ao `closingDay` fecha no próprio mês;
- compra em dia igual ou posterior ao `closingDay` fecha no mês seguinte;
- `period` = competência (YYYY-MM) do mês de fechamento — garante unicidade pela constraint `credit_card_invoices (credit_card_id, period)`;
- `dueDate` = `dueDay` do mês seguinte ao fechamento;
- dias inexistentes (ex.: fechamento dia 31 em mês de 30 dias) são limitados ao último dia do mês.

**Justificativa:** mantém a regra no domínio (pura e testável, sem framework); permite que a API resolva/abra faturas de forma idempotente — a fatura de um período é criada uma única vez e reutilizada nas compras seguintes, com o `totalAmount` recomputado como a soma das transações vinculadas (compras + estornos negativos).

---

## 2026-08-16 — Etapa 6 (Recorrências, obrigações e saldo reservado)

### DEC-026 — Idempotência da geração recorrente via `recurrence_key` + índice único parcial (migration `0005`)

**Contexto:** RNF-010 exige que a geração de recorrências seja idempotente — reexecutar o job não pode criar ocorrências duplicadas. A ARCHITECTURE §6.5 sugere chave de idempotência `(rule_id, competence_period)`, mas frequências `DAILY`/`WEEKLY` podem produzir mais de uma ocorrência por competência.

**Decisão:** adicionar a coluna `transactions.recurrence_key` (text, anulável) e um **índice único parcial** `(recurring_rule_id, recurrence_key) WHERE recurring_rule_id IS NOT NULL AND recurrence_key IS NOT NULL`. Para `MONTHLY`, `recurrence_key` é a competência `YYYY-MM`. A inserção usa `INSERT ... ON CONFLICT DO NOTHING` (Drizzle `onConflictDoNothing`), de modo que reexecuções e execuções concorrentes são absorvidas pelo índice — a última linha de defesa fica no banco (ARCHITECTURE §14.3).

**Justificativa:** generaliza a chave para além de competência (permite chave por data no futuro para `DAILY`/`WEEKLY`), mantém a idempotência no nível de banco e evita check-then-insert com corrida.

### DEC-027 — Geração automática restrita a `MONTHLY` nesta etapa

**Contexto:** o enum `RecurringFrequency` possui 5 valores, mas os critérios de aceite da Etapa 6 (CA-006, CA-007) são contas mensais (débito automático, energia). A ARCHITECTURE pede simplicidade ("Nenhuma funcionalidade além do que foi pedido").

**Decisão:** `computeRecurringOccurrences` (domínio) materializa ocorrências apenas para `frequency === "MONTHLY"`; para as demais frequências retorna lista vazia. As regras de outras frequências são **persistidas** (CRUD completo), mas a materialização automática fica para etapa futura. O worker filtra `MONTHLY` e a janela padrão é a competência atual + a seguinte.

**Justificativa:** cobre integralmente os cenários de "saldo reservado" (contas mensais) sem especular intervalos de `DAILY`/`WEEKLY`/`QUARTERLY`/`YEARLY` que não possuem aceite nesta etapa.

### DEC-028 — Status da ocorrência e semântica do saldo reservado

**Contexto:** RN-019 define que "despesas confirmadas e ainda não liquidadas" reservam saldo; CA-006 usa débito automático fixo (confirmado) e CA-007 usa conta variável (previsão).

**Decisão:**
1. **Ocorrência gerada**: `amountMode === "FIXED"` → status `CONFIRMED`; `amountMode === "VARIABLE"` → status `PLANNED`. O valor da ocorrência é sempre `expectedAmount` (previsão; o realizado é informado posteriormente conforme CA-007).
2. **Saldo reservado** (`getReservedBalance`): soma das transações `EXPENSE` com `status = CONFIRMED` de uma conta (não liquidadas por definição). Ocorrências `PLANNED` **não** reservam saldo.
3. **Saldo livre** (`GET /accounts/:id/balance`): `saldo atual − saldo reservado` (RN-020 / CA-015), com os campos `reservedBalance` e `freeBalance` adicionados ao DTO de saldo (aditivo, retrocompatível).
4. **Conta de destino da ocorrência**: derivada do `payment_instruments.accountId` do instrumento padrão (ex.: débito automático). Instrumento de cartão de crédito (sem `accountId`) gera ocorrência sem conta — o impacto em fatura de cartão é tratado em etapa futura.

**Justificativa:** distingue obrigação confirmada (reserva) de previsão (não reserva) de forma explícita e derivável; o ciclo de vida realização (marcar `REALIZED` no pagamento) é uma pendência de etapa futura, coerente com o objetivo da Etapa 6 ("materializar despesas futuras e calcular necessidade de caixa").

---

## 2026-08-16 — Etapa 7 (Parcelamentos e compromissos futuros)

### DEC-029 — Geração de prestações síncrona e determinística no ato da criação

**Contexto:** RF-023 exige que "ao criar uma parte parcelada, o sistema deverá gerar suas prestações futuras"; RNF-010 exige idempotência. O schema da Etapa 0 já trazia `installment_plans`/`installment_legs`/`installments` (com índice único `installments(installment_leg_id, sequence)`), mas nenhuma regra de geração.

**Decisão:**
1. **Geração no ato da criação** — as prestações são geradas de forma síncrona no `POST /installment-plans`, dentro da mesma transação SQL do plano e das partes (RNF-002). Diferente das recorrências (materializadas pelo worker em janela temporal), o parcelamento gera todas as prestações de uma vez, pois o horizonte é conhecido no cadastro.
2. **Distribuição exata dos centavos** — cada parte divide `financedAmount` por `installmentCount` via `Money.divideInto` (resto nas primeiras prestações), garantindo que a soma das prestações de uma parte seja exatamente o valor financiado (RN-014).
3. **Progressão mensal** — `computeInstallments` (domínio puro) deriva a competência via `shiftCompetence` e o vencimento via `addMonths`, atravessando o ano naturalmente (RN-016) e limitando dias inexistentes (ex.: 31 em fevereiro).
4. **Idempotência** — a geração é pura e determinística (mesma entrada → mesmas prestações); a última linha de defesa é o índice único `(installment_leg_id, sequence)`. Status inicial da prestação: `PLANNED` (pagamento futuro ainda não reconhecido).

**Justificativa:** mantém a regra de geração no domínio (testável, sem framework) e a persistência como infraestrutura; reutiliza primitivas de data/moeda já existentes; alinha com o padrão "domínio computa → repositório persiste" das recorrências (DEC-026).

### DEC-030 — Ajuste individual de prestação (RF-024) restrito a amount/dueDate/status com auditoria

**Contexto:** RF-024 prevê ajustes de prestações (diferença de centavos, vencimento, antecipação, cancelamento, estorno e mudança excepcional de instrumento) com histórico preservado. O schema de `installments` não possui coluna de instrumento — o instrumento pertence à parte (`installment_legs.payment_instrument_id`, RN-015).

**Decisão:**
1. **Ajuste no nível da prestação** — `PATCH /installments/:id` aceita `amount` (diferença de centavos), `dueDate` (mudança de vencimento) e `status` (antecipação → `REALIZED`, cancelamento/estorno → `CANCELLED`), exigindo ao menos um campo. O valor ajustado deve ser positivo.
2. **Histórico via `audit_logs`** — cada ajuste grava uma entrada em `audit_logs` (`entity_type = "installment"`, `action = "UPDATE"`, `previous_value`/`new_value` em JSON), satisfazendo o "histórico preservado" do RF-024 e o RNF-004.
3. **Mudança de instrumento adiada** — como o instrumento é da parte (`InstallmentLeg`), a "mudança excepcional de instrumento" de uma prestação individual exigiria reatribuir a parte ou migrar a prestação para outro `installment_leg_id`, o que impacta a soma das partes (RN-014) e o vínculo de fatura. Fica como pendência de etapa futura, coerente com a DEC-017/DEC-020 (casos complexos adiados sem bloquear o fluxo central).

**Justificativa:** cobre integralmente os ajustes monetários e de cronograma dos critérios de aceite (CA-009..CA-011 não exigem realização automática), registra a trilha exigida pela SPEC e evita especular um mecanismo de troca de instrumento não respaldado pelo schema atual.

---

## 2026-08-16 — Etapa 8 (Reporting, dashboard, filtros e exportação)

### DEC-031 — Reporting como read models derivados, com visões `competence` e `cash`

**Contexto:** a SPEC §RN-018 exige distinguir a leitura econômica (competência) da leitura de caixa; a ARCHITECTURE §4.3 permite começar com consultas indexadas sobre o ledger (sem materialized views no MVP). O PLANNING §Etapa 8 lista os indicadores canônicos.

**Decisão:** o módulo `reporting` calcula os indicadores em tempo real com agregações SQL (`coalesce(sum(...))::text` → `Money`), sem tabela de agregados materializada. A visão é selecionada pelo parâmetro `view`:
- `competence` filtra por `competenceDate` (coluna `text YYYY-MM`, `eq`);
- `cash` filtra por `transactionDate` (coluna `date`, intervalo `[YYYY-MM-01, próximo mês)` via `gte`/`lt`), aproveitando o índice `transactions_user_date_idx`.

Semântica do dashboard: `receita prevista`/`despesa prevista` = `status != CANCELLED`; `sobra projetada = prevista − prevista`; `sobra realizada = receita realizada − despesas de consumo`; `taxa de alocação = alocações (GOAL/INVESTMENT/RESERVE) / receita realizada`. Exclusões obrigatórias preservadas (faturas e transferências próprias não são despesas por natureza — a tabela `transactions` só contém INCOME/EXPENSE; liquidação de fatura vive em `transfers`).

**Justificativa:** fonte de verdade segue o ledger transacional (agregados reconstruíveis); evita dupla contabilização por construção; atende RNF-009 (consultas indexadas, sem varrer o histórico além do período).

### DEC-032 — Filtros RF-036 completos e helper compartilhado `buildTransactionFilters`

**Contexto:** a SPEC RF-036 lista 13 dimensões de filtro; o `transactionFilterSchema` da Etapa 2 cobria ~9. Faltavam cartão, planejamento, recorrência e parcelamento.

**Decisão:** adicionar ao schema e ao `TransactionFilters`:
- `creditCardId` — subquery em `payment_instruments` (`creditCardId = ?`) aplicada via `inArray` sobre `transactions.paymentInstrumentId` (filtra o instrumento principal; splits de pagamento por cartão seguem adiados, coerente com DEC-017/DEC-020);
- `isPlanned` — coluna direta;
- `recurring`/`installment` — booleanos que filtram pela **presença** do vínculo (`recurringRuleId`/`installmentId` IS [NOT] NULL), não por id específico.

O mapeamento query→filtros foi extraído para `apps/api/src/shared/transaction-filters.ts` (`buildTransactionFilters`) para reuso entre `GET /transactions` e `GET /export/transactions` (sem duplicação — diretriz do AGENTS.md).

**Justificativa:** completa o RF-036 com o mínimo de mudanças no repositório; a subquery por cartão mantém o filtro no nível SQL (indexável) em vez de trazer todos os instrumentos para a memória.

### DEC-033 — Exportação CSV/JSON em `GET /export/transactions`

**Contexto:** RF-042/RNF-007 exigem exportação em formato aberto (CSV e/ou JSON).

**Decisão:** endpoint `GET /export/transactions?format=csv|json&...filtros` que reusa os filtros RF-036 (`transactionFilterSchema`) e retorna:
- `json` — array de DTOs de transação (com splits);
- `csv` — linhas planas (snake_case), com `tags` unidas por `|` e escaping de células (aspas duplas para vírgula/aspas/quebra de linha).

O limite interno da listagem é elevado (100000) para a exportação, e o CSV é servido com `Content-Disposition: attachment`. A importação assistida de histórico permanece fora do MVP (SPEC §RF-043).

**Justificativa:** entrega a exportação com um único endpoint, sem nova dependência de biblioteca CSV; mantém a semântica monetária (valores em decimal string, nunca `number`).

---

## 2026-08-17 — Etapa 9 (Alertas operacionais)

### DEC-034 — Alertas como read model sob demanda (`GET /alerts`), sem persistência/worker

**Contexto:** a SPEC §12 lista 7 alertas (AL-001..AL-007) e o PLANNING §Etapa 9 define o critério de conclusão: "Alertas utilizam apenas informações já calculadas pelos módulos canônicos e não duplicam regras financeiras". A ARCHITECTURE §2.1/§3.2.14 sugere um "Alerts Engine" no worker, mas a DEC-031 já estabeleceu o padrão de read models derivados (sem materialized views) para o reporting.

**Decisão (validada com o usuário):**
1. **Read model sob demanda** — `GET /alerts?period=YYYY-MM` avalia as 7 condições em tempo real, reusando exclusivamente as agregações canônicas já existentes (`getAccountBalance`/`getReservedBalance`, `listInvoicesByCreditCard`+`listCreditCardsByUser`, `sumIncomeByPeriod`+`sumAllocatedByPeriod`, `listBudgetsByUser`+`sumExpensesByCategoryForPeriod`, `sumExpensesRealizedForAccount`, `listInstallmentsByUser`, `listRecurringRulesByUser`). **Sem** tabela nova, migration, worker ou ciclo de vida ack/resolve (fica pós-MVP).
2. **Única agregação nova** — `sumExpensesByRecurringRuleForPeriod` (despesas realizadas agrupadas por regra recorrente), necessária para o AL-007 (aumento de custo recorrente). É a única função de persistência adicionada.
3. **Limiares fixos com severidade derivada (AL-004)** — orçamento com `realizado ≥ 80%` do planejado → `WARNING`; `≥ 100%` → `CRITICAL`. Configuração por usuário fica pós-MVP.
4. **Referência do AL-002** — "fatura acima do planejado" = fatura aberta (não `PAID`/`CANCELLED`) com `totalAmount` acima do `limitAmount` do cartão (limite definido).
5. **Regras puras no domínio** — `budgetConsumptionSeverity`, `benefitProjectionRunsOut`, `isRecurringCostIncrease` e `daysUntilBenefitCreditDay` em `packages/domain-types/src/alerts.ts` (funções puras e testáveis), mantendo o padrão "domínio computa → API orquestra".
6. **Defaults fixos de sensibilidade** — AL-006 "próximos meses" = janela de 2 meses (`competenceDiff ≤ 2`); AL-007 "crescimento relevante" = aumento > 20% sobre o mês anterior.

**Justificativa:** atende o critério de conclusão (não duplica regras, reusa o que já é canônico); mantém o MVP enxuto (sem job, sem tabela, sem settings) e consistente com a DEC-031; os alertas permanecem reconstruíveis a partir do ledger transacional. As regras novas de sensibilidade/threshold são próprias da camada de alerta (não são regras financeiras canônicas), portanto não violam a separação.

**Impacto/pendência:** sem histórico de alertas e sem ack/resolve no MVP; a configuração por usuário de limiares e a materialização via worker (se o volume exigir) são evoluções futuras, coerentes com o padrão adotado nas etapas anteriores.

---

## 2026-08-17 — Etapa 10 (Qualidade, segurança, observabilidade e release)

### DEC-035 — Observabilidade: request-id via header nativo + logging estruturado + `/metrics` em processo

**Contexto:** o PLANNING §Etapa 10 exige logs estruturados com correlation id e métricas mínimas. A API já usava o pino (logger do Fastify), mas sem correlation id explícito nem métricas.

**Decisão:**
1. **Correlation id** — usar a opção nativa do Fastify `requestIdHeader: "x-request-id"` (sem dependência extra; `@fastify/request-id` não existe no registry). O Fastify lê o header de entrada, gera um UUID se ausente e o devolve em `request.id`.
2. **Logging estruturado** — plugin `apps/api/src/shared/plugins/observability.ts` com hook `onResponse` registrando `{ reqId, method, url, statusCode, durationMs, userId }` (userId só quando autenticado). Nenhum body/query/header é logado (proteção de dados financeiros — o path usa o padrão da rota, sem query string).
3. **Métricas** — registry em processo (sem `prom-client`) exposto em `GET /metrics` (texto Prometheus): `http_requests_total{method,route,status_class}`, `http_request_duration_ms_sum/_count` e `http_errors_total`. A rota `/metrics` é isenta de rate-limit (`config.rateLimit: false`).

**Justificativa:** entrega observabilidade mínima sem dependência nova; mantém o padrão "read model derivado" e evita vazamento de dados financeiros em logs.

### DEC-036 — Segurança: rate-limit global, cookie `Secure` em produção e CSRF via `SameSite=Lax`

**Contexto:** o PLANNING §Etapa 10 lista rate limiting, cookie `HttpOnly`/`Secure`/`SameSite` e CSRF "quando aplicável". A Etapa 1 já usava cookie `HttpOnly`/`SameSite=Lax` (DEC-011).

**Decisão:**
1. **Rate limiting** — `@fastify/rate-limit` global (`max`/`timeWindow` via `RATE_LIMIT_MAX`/`RATE_LIMIT_TIME_WINDOW`), `keyGenerator` por IP com fallback. O `TEST_ENV` usa limite alto (10000) para não interferir na suíte; um teste dedicado (`rate-limit.test.ts`) exercita o 429.
2. **Cookie `Secure`** — `secure: env.NODE_ENV === "production"` no `setSessionCookie` (HTTP local/testes permanecem sem o flag).
3. **CSRF** — mantido via `SameSite=Lax` (o navegador não envia o cookie em POST cross-site). Sem token CSRF dedicado — "quando aplicável" é atendido pelo `SameSite=Lax`.
4. **Error handler** — passou a respeitar o `statusCode` carregado por erros do Fastify/plugins (429 do rate-limit, 404 de rota inexistente), em vez de assumir 500.

**Justificativa:** endurece a API sem dependências novas além do rate-limit; preserva o fluxo de sessão já existente.

### DEC-037 — Auditoria (RNF-004): helper `insertAuditLog` + `auditMutation` nas mutações

**Contexto:** a tabela `audit_logs` já existia (Etapa 0) e era usada apenas no ajuste de prestação (Etapa 7). O PLANNING §Etapa 10 exige auditoria de "alterações relevantes" com usuário/timestamp/entidade/valor anterior/novo/origem/request id.

**Decisão:** repositório `packages/db/src/repositories/audit-logs.ts` (`insertAuditLog`/`listAuditLogsByUser`) + helper `apps/api/src/shared/audit.ts` (`auditMutation`, que preenche `userId` do JWT, `requestId` do Fastify e `origin: "api"`). Wiring nas mutações de transações (CREATE/REVERSE), transferências, faturas (SETTLE com previous/new), parcelamentos, recorrências, alocação, orçamento, metas e cadastros. `previousValue`/`newValue` serializados em JSON; `previousValue` é registrado nos fluxos que já leem o estado anterior (fatura, prestação).

**Justificativa:** trilha de auditoria uniforme e mínima, sem duplicar regras; reutiliza o padrão da Etapa 7.

### DEC-038 — E2E: subset representativo (Playwright) + documentação do restante

**Contexto (validado com o usuário):** o PLANNING §Etapa 10 lista 10 cenários E2E. Os fluxos financeiros já estão cobertos em integração (126 testes). O usuário escolheu "subset representativo + documentar o restante".

**Decisão:** Playwright (`playwright.config.ts` com `webServer` que sobe api+web contra um banco dedicado `oncontrol_e2e`, criado/migrado por `e2e/global-setup.ts`). Dois specs de navegador: `e2e/salario-alocacao.spec.ts` (cenário 1) e `e2e/ledger.spec.ts` (receita+despesa+saldo). `docs/e2e.md` mapeia os 10 cenários, apontando os 8 restantes para os testes de integração equivalentes. Script `test:e2e` na raiz.

**Impacto/pendência (resolvida):** os cenários de benefício (2) e cartão+fatura (3)
exigiam campos que a UI de "Instrumentos" não expunha (`accountId`/`creditCardId`)
e um editor de restrições por categoria. Ambos foram adicionados (DEC-039), e os
dois cenários ganharam E2E de navegador (`e2e/beneficio.spec.ts` e
`e2e/cartao-fatura.spec.ts`).

### DEC-039 — Resolução das pendências da Etapa 10: campos de instrumento, editor de restrições e métricas de domínio

**Contexto:** a DEC-038 registrou duas pendências: (1) os cenários E2E de benefício e cartão+fatura dependiam de campos ausentes na UI; (2) as métricas de domínio (divergência de fatura/parcelamento/split, tempo do dashboard) não estavam instrumentadas.

**Decisão:**
1. **Formulário de instrumentos** — `InstrumentosTab` ganhou `accountId` (para `BENEFIT_CARD`, filtrado a contas `BENEFIT`) e `creditCardId` (para `CREDIT_CARD`), validando o vínculo obrigatório por tipo.
2. **Editor de restrições** — `ContasTab` ganhou uma seção "Restrições de benefício" (listar/adicionar/remover categoria com modo `ALLOW`/`DENY`), consumindo `GET/PUT /accounts/:id/restrictions` via novos helpers no cliente (`listAccountRestrictions`/`setAccountRestrictions`).
3. **Métricas de domínio** — `MetricsRegistry` ganhou `setGauge` (gauges) e `observeNamed` (durações nomeadas), exposto em `app.metrics`. O dashboard registra `dashboard_request_duration_ms`; o `GET /metrics` atualiza os canários `oncontrol_{split,installment,invoice}_divergences` via `countFinancialDivergences` (3 agregações SQL que detectam divergência estrutural entre splits/prestações/faturas e seus totais).

**Justificativa:** completa o fluxo de benefício/cartão na UI e entrega as métricas de domínio exigidas pelo PLANNING §Etapa 10 sem dependência externa (o canário é computado sob demanda no scrape, coerente com o padrão "read model derivado"). Métricas de worker (jobs/retries/idempotência) pertencem ao processo do worker e seguem pós-MVP.

---

## 2026-08-20 — Docker (stack completa)

### DEC-040 — `postgres:16-alpine` no Compose + porta do web explícita (`PORT=3001`)

**Contexto:** o README documentava "stack completa" via `docker compose up --build`, mas na prática só o banco rodava em Docker — um container manual `oncontrol-pg` (`supabase/postgres:15.1.0.147`, sem volume) ocupava a porta 5432 (na Etapa 0 o acesso ao Docker Hub estava bloqueado). O serviço `web` do Compose mapeava `3001:3001`, mas o servidor Nitro escuta em `3000` por padrão quando `PORT`/`NITRO_PORT` estão ausentes, deixando a web inacessível.

**Decisão:**
1. **Banco:** usar `postgres:16-alpine` (imagem oficial, conforme README/SPEC) com volume nomeado `postgres_data`. O container manual `oncontrol-pg` foi removido (dados efêmeros, sem volume).
2. **Web:** definir `HOST: 0.0.0.0` e `PORT: 3001` no ambiente do serviço `web`, para o Nitro escutar na porta mapeada (`3001:3001`), coerente com `WEB_PORT=3001` e `WEB_ORIGIN`.

**Justificativa:** alinha o Compose à documentação (PG16) e corrige o descompasso de porta que impedia o acesso à web; mantém a persistência do banco via volume nomeado em vez de camada efêmera de container.

---

## 2026-08-20 — Etapa 11 (CRUD completo — edição e exclusão)

### DEC-041 — Soft delete em todo o CRUD (arquivar/cancelar, nunca apagar)

**Contexto (validado com o usuário):** o MVP (Etapas 0–10) entregou Create/Read para os lançamentos e Create/Read/Update para os cadastros. O usuário pediu "CRUD completo" para 8 entidades (Categorias, Cartões, Receitas, Despesas, Transferências, Alocação, Despesas Recorrentes, Prestações). A SPEC exige auditoria (RNF-004) e trilha histórica, e os invariantes financeiros (não duplicação de fatura/transferência/parcelamento) dependem de o ledger não ser apagado.

**Decisão:**
1. **Exclusão = soft delete.** Nenhum registro financeiro é removido fisicamente:
   - cadastros (categorias, cartões, regras de alocação, recorrências) → `isActive = false`;
   - lançamentos (receitas, despesas, transferências, prestações) → `status = CANCELLED`;
   - alocações avulsas (sem coluna de estado, e sem efeito de saldo — RN-021) → `DELETE` físico, com auditoria.
   - Todos os `DELETE` retornam `204` e são **idempotentes** (repetir não muda nada).
2. **Edição completa com re-derivação.** `PATCH` altera os campos econômicos e re-deriva os efeitos derivados de forma consistente:
   - receita editada → re-deriva alocações (`createAllocationsForIncome` idempotente);
   - despesa editada/cancelada com cartão de crédito → re-resolve a fatura (`computeInvoiceDates`) e recomputa o total; `recomputeInvoiceTotal` passa a ignorar `CANCELLED`;
   - receita cancelada → remove as alocações derivadas (`removeAllocationsForIncome`), para não desbalancear o resumo alocado × não alocado.
3. **Guards de integridade:** transferências de liquidação de fatura (`toAccountId = null`, DEC-024) são bloqueadas para PATCH/DELETE (`TRANSFER_SETTLEMENT_LOCKED`); alterar `amount` de transação com splits é rejeitado (`TRANSACTION_SPLIT_AMOUNT_LOCKED`, RN-025); prestações `REALIZED` não são canceláveis (`INSTALLMENT_REALIZED_LOCKED`); estornos (`reversalOfId`) não são editáveis nem canceláveis.
4. **Mapeamento de erros:** reordenado `httpStatusFor` para que códigos explícitos (ex.: `TRANSACTION_ALREADY_REVERSED` → 409) precedam os prefixos (ex.: `TRANSACTION_` → 422). `TRANSFER_SETTLEMENT_LOCKED`/`TRANSFER_TO_ACCOUNT_REQUIRED` mapeados explicitamente para 422.

**Justificativa:** preserva auditoria e invariantes de não-duplicação; a re-derivação mantém saldos, faturas e resumos consistentes após edição/cancelamento; os guards evitam estados financeiramente inválidos.

### DEC-042 — `Money.toJSON()` para serialização JSON segura

**Contexto:** `Money` encapsula um `BigInt` interno (DEC-001). Ao auditar mutações (`insertAuditLog` faz `JSON.stringify(newValue)`), passar um `Money` diretamente lançava `TypeError: Do not know how to serialize a BigInt` (HTTP 500 nos PATCHs).

**Decisão:** adicionar `Money.prototype.toJSON()` retornando `toDecimal()` (a string decimal canônica). `JSON.stringify` passa a invocar `toJSON` automaticamente, serializando qualquer `Money` para `"1234.5600"` sem expor o `BigInt`.

**Justificativa:** torna o value object serializável em qualquer contexto (auditoria, logs, DTOs), sem mudar a API pública existente (`.toDecimal()` permanece o acesso explícito); elimina a classe de erro sem introduzir conversões ad hoc por call-site.
