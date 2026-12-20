---
titulo: ARCHITECTURE.md — Controle Financeiro Pessoal
tipo: arquitetura
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/ARCHITECTURE.md
verificacao: "absorvido de docs/ARCHITECTURE.md em 2026-12-20 (conteúdo completo)"
---

# ARCHITECTURE.md — Controle Financeiro Pessoal

> Documento vivo de arquitetura para compreensão rápida do sistema por pessoas e agentes de desenvolvimento.
>
> **Fonte funcional:** `SPEC-controle-financeiro-pessoal(1).md`.
> **Status:** arquitetura baseline do MVP com stack técnica definida.
> **Última atualização:** 2026-08-15.

---

## 0. Architecture Overview

O sistema é uma aplicação de controle financeiro pessoal orientada à separação explícita de dimensões que normalmente são confundidas em gerenciadores financeiros.

A arquitetura deve preservar, em todos os fluxos, a independência entre:

1. **Origem econômica do dinheiro** — `IncomeSource`.
2. **Onde o saldo pertence** — `Account`.
3. **Destino planejado do dinheiro** — `Allocation` / `Goal` / `Budget`.
4. **Em que o dinheiro foi consumido** — `Category`.
5. **Como o gasto foi pago** — `PaymentInstrument`.
6. **Quando o compromisso impacta competência e caixa** — datas, faturas, recorrências e prestações.

### 0.1 Invariantes arquiteturais

Estas regras são estruturais e devem ser protegidas pelo domínio, persistência e testes automatizados:

- **Cartão de crédito não é categoria de despesa.**
- **Pagamento de fatura não cria uma nova despesa.**
- **Transferência entre contas próprias não é receita nem despesa.**
- **Crédito de benefício é receita; uso do benefício é despesa.**
- **Investimento/aporte não é despesa de consumo.**
- **Categoria econômica é independente do instrumento de pagamento.**
- **Custo de vida e essencialidade são atributos explícitos e independentes.**
- **Recorrência é independente de valor fixo/variável.**
- **Um compromisso parcelado pode atravessar anos e usar múltiplos instrumentos.**
- **O valor total de um compromisso parcelado não pode ser somado novamente às prestações em indicadores mensais.**
- **Visão econômica/competência e visão de caixa são leituras distintas do mesmo domínio.**
- **Valores monetários devem usar precisão decimal.**
- **Geração de recorrências e prestações deve ser idempotente.**

### 0.2 Decisões arquiteturais adotadas

A SPEC define o domínio, requisitos e invariantes, mas não determina a stack de implementação. Para o MVP, este documento fixa a seguinte baseline técnica:

- **monorepo** gerenciado com PNPM Workspaces;
- **Node.js 22 LTS** como runtime, selecionado por NVM;
- **TypeScript** em frontend, backend, worker e pacotes compartilhados;
- arquitetura de **monólito modular** para o domínio e a aplicação;
- **TanStack Start + React** na aplicação web;
- **Fastify** como API HTTP proprietária das regras de negócio;
- **Zod** nos boundaries de entrada/saída e contratos compartilhados;
- **PostgreSQL** como banco de dados transacional principal;
- **Drizzle ORM** para schema, queries e persistência;
- **JWT** para autenticação;
- **TanStack Query** para server state/cache no cliente;
- **Tailwind CSS + shadcn/ui** para styling e componentes de interface;
- **Docker + Docker Compose** para ambientes reproduzíveis;
- **Vitest** para testes unitários e de integração;
- **Playwright** para testes end-to-end;
- **ESLint + Biome** para análise estática, qualidade e formatação.

Jobs de recorrências, faturas, prestações, projeções e alertas permanecem no mesmo monorepo e podem rodar em processo `worker` separado sem transformar o sistema em microserviços.

### 0.3 Technology Stack

| Camada | Tecnologia adotada | Papel |
|---|---|---|
| Repositório | Monorepo | Código, contratos e tooling versionados juntos |
| Runtime | Node.js 22 LTS | Runtime de web server, API, worker e scripts |
| Version manager | NVM | Seleção/padronização da versão do Node.js |
| Linguagem | TypeScript | Linguagem principal de toda a aplicação |
| Package manager | PNPM | Workspaces, instalação e scripts do monorepo |
| Banco de dados | PostgreSQL | Fonte de verdade transacional |
| ORM | Drizzle ORM | Schema tipado, queries e persistência |
| API | Fastify | Boundary HTTP e composição do backend |
| Autenticação | JWT | Identidade autenticada e autorização owner-based |
| Web framework | [TanStack Start](https://tanstack.com/start/latest) | SSR, routing e runtime web React |
| UI | React | Componentização da interface |
| Server state | TanStack Query | Fetching, cache e invalidação de dados remotos |
| Validação | Zod | Schemas de entrada, saída e contratos |
| CSS | Tailwind CSS | Styling utility-first |
| Componentes | shadcn/ui | Base de componentes acessíveis e customizáveis |
| Containers | Docker | Empacotamento dos processos |
| Orquestração local | Docker Compose | PostgreSQL e serviços da aplicação |
| Testes | Vitest | Unitários, domínio, integração e contratos |
| E2E | Playwright | Fluxos críticos no navegador |
| Lint | ESLint | Regras TypeScript/React/ecossistema |
| Formatter / lint rápido | Biome | Formatação, imports e regras complementares |

### 0.4 Boundary entre TanStack Start e Fastify

TanStack Start é adotado como framework web, mas **não é o proprietário das regras financeiras canônicas**.

```text
Browser
   ↓
TanStack Start / React
   ↓
Fastify API
   ↓
Application / Domain
   ↓
Drizzle ORM
   ↓
PostgreSQL
```

Server functions e server routes do TanStack Start podem ser usadas para necessidades da camada web, SSR ou composição de apresentação. Regras de saldo, fatura, parcelamento, alocação, idempotência, autorização sobre recursos financeiros e demais invariantes da SPEC devem permanecer na API/domínio Fastify.

---

## 1. Project Structure

O projeto será mantido como **monorepo PNPM**, permitindo compartilhar contratos, tipos, configuração, acesso ao banco e fixtures sem duplicar dependências ou regras.

```text
[project-root]/
├── apps/
│   ├── web/                          # TanStack Start + React
│   │   ├── src/
│   │   │   ├── routes/               # File-based routes / páginas
│   │   │   ├── features/             # Features por domínio/tela
│   │   │   ├── components/           # Componentes da aplicação
│   │   │   │   └── ui/               # Componentes shadcn/ui
│   │   │   ├── queries/              # TanStack Query
│   │   │   ├── services/             # Cliente da Fastify API
│   │   │   ├── schemas/              # Schemas Zod específicos da UI
│   │   │   └── lib/                  # Utilitários de frontend
│   │   └── tests/
│   │
│   ├── api/                          # Fastify + application/domain
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── identity/
│   │   │   │   ├── accounts/
│   │   │   │   ├── income/
│   │   │   │   ├── categories/
│   │   │   │   ├── instruments/
│   │   │   │   ├── transactions/
│   │   │   │   ├── transfers/
│   │   │   │   ├── allocations/
│   │   │   │   ├── budgets/
│   │   │   │   ├── recurring/
│   │   │   │   ├── installments/
│   │   │   │   ├── invoices/
│   │   │   │   ├── goals/
│   │   │   │   ├── reporting/
│   │   │   │   ├── alerts/
│   │   │   │   └── export/
│   │   │   ├── shared/
│   │   │   │   ├── domain/           # Money, datas, eventos, erros
│   │   │   │   ├── application/      # Commands, queries e use cases
│   │   │   │   ├── infrastructure/   # Adapters e integração com packages/db
│   │   │   │   └── http/             # Fastify plugins/hooks/routes
│   │   │   └── bootstrap/
│   │   └── tests/
│   │       ├── unit/
│   │       ├── integration/
│   │       └── contract/
│   │
│   └── worker/                       # Jobs idempotentes
│       ├── src/
│       │   ├── recurring/
│       │   ├── installments/
│       │   ├── invoices/
│       │   ├── alerts/
│       │   └── projections/
│       └── tests/
│
├── packages/
│   ├── db/                           # Drizzle ORM + PostgreSQL
│   │   ├── src/
│   │   │   ├── schema/               # Tabelas, relações e constraints
│   │   │   ├── repositories/         # Adapters de persistência
│   │   │   └── client.ts             # Cliente/conexão
│   │   ├── migrations/               # Migrações versionadas
│   │   └── seeds/                    # Dados locais/de demonstração
│   ├── contracts/                    # DTOs e schemas Zod compartilhados
│   ├── domain-types/                 # Enums/tipos sem dependência de framework
│   ├── config/                       # Configuração TS/ESLint compartilhável
│   └── test-fixtures/                # Builders e cenários financeiros
│
├── docs/
│   ├── adr/
│   ├── api/
│   └── domain/
│
├── docker/
│   ├── web.Dockerfile
│   ├── api.Dockerfile
│   └── worker.Dockerfile
│
├── scripts/
├── .github/
├── .nvmrc                            # Node.js 22
├── biome.json
├── eslint.config.js
├── tsconfig.base.json
├── compose.yaml
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── README.md
├── SPEC.md
└── ARCHITECTURE.md
```

### 1.1 Regra de dependência entre módulos

```text
TanStack Start / Fastify HTTP
            ↓
Application (commands / queries / use cases)
            ↓
Domain (entities / value objects / invariants)
            ↓
Infrastructure (Drizzle / PostgreSQL / external adapters)
```

O domínio não deve depender de TanStack Start, Fastify, Drizzle ORM ou PostgreSQL. Frameworks e infraestrutura dependem do domínio, nunca o contrário.

### 1.2 Regras do monorepo

- `apps/*` podem depender de `packages/*`.
- `packages/domain-types` não deve depender de aplicações.
- `packages/contracts` concentra contratos compartilhados e schemas Zod que cruzam processos.
- `packages/db` é infraestrutura e não deve conter regras financeiras canônicas.
- o frontend não importa diretamente `packages/db`;
- migrations pertencem ao `packages/db` e são versionadas junto do código;
- versões de dependências devem ser centralizadas/padronizadas pelo workspace sempre que possível.

---

## 2. High-Level System Diagram

```mermaid
flowchart LR
    U[Usuário] <--> WEB[TanStack Start / React]
    WEB <--> API[Fastify Finance API]

    API --> AUTH[Identity & Access]
    API --> LEDGER[Transactions / Accounts]
    API --> PLAN[Budgets / Allocations / Goals]
    API --> CREDIT[Cards / Invoices / Installments]
    API --> REPORT[Reporting / Projections]

    LEDGER <--> DB[(PostgreSQL)]
    PLAN <--> DB
    CREDIT <--> DB
    AUTH <--> DB
    REPORT <--> DB

    API --> Q[(Job Queue / Scheduler)]
    Q --> WORKER[Background Worker]
    WORKER <--> DB
    WORKER --> ALERTS[Alerts Engine]

    API -. future .-> OPENFIN[Open Finance]
    API -. future .-> IMPORT[Bank/Card Imports]
```

### 2.1 Fluxo conceitual principal

```text
IncomeSource
    ↓
Transaction(INCOME)
    ↓
Account
    ├── Allocation ──> Budget / Goal / Reserve / Investment
    └── Payment funding
            ↓
      PaymentInstrument
            ↓
      Transaction(EXPENSE)
            ↓
         Category
```

Para cartão de crédito:

```text
Transaction(EXPENSE)
    ├── Category
    ├── PaymentInstrument(CREDIT_CARD)
    └── CreditCardInvoice (obrigação futura)

Pagamento da fatura
    └── Transfer / settlement
         Account -> obrigação do cartão
         (não cria nova EXPENSE)
```

---

## 3. Core Components

## 3.1 Frontend

**Name:** Web App  
**Responsibility:** interface principal para registro, planejamento, acompanhamento e análise das finanças pessoais.  
**Architecture:** feature-oriented UI em TanStack Start consumindo a Fastify API como backend canônico.  
**Technology:** Node.js 22 LTS, TypeScript, TanStack Start, React, TanStack Query, Zod, Tailwind CSS e shadcn/ui.  
**Deployment:** container Docker executando o runtime server do TanStack Start.

### Estado e comunicação

- **TanStack Query** gerencia server state, cache, invalidação e estados assíncronos.
- **Zod** valida payloads recebidos/enviados nos boundaries da UI.
- estado puramente visual deve permanecer local sempre que possível;
- dados financeiros oficiais devem ser lidos da API; o cache do cliente nunca é fonte de verdade.
- server functions do TanStack Start não substituem os use cases financeiros da Fastify API.

### Principais áreas da UI

- Dashboard mensal.
- Movimentações.
- Receitas e alocações.
- Contas.
- Cartões e faturas.
- Prestações/compromissos.
- Recorrentes.
- Orçamento.
- Metas e investimentos.
- Relatórios/exportação.

### Responsabilidades que **não** pertencem ao frontend

- decidir se pagamento de fatura é despesa;
- calcular saldos oficiais;
- garantir soma de splits;
- gerar prestações;
- aplicar idempotência;
- aplicar isolamento por usuário;
- recalcular indicadores canônicos.

Essas regras devem viver no backend/domínio.

---

## 3.2 Backend Services

A baseline do MVP é um **monólito modular em Node.js 22 LTS + TypeScript**, exposto por **Fastify** e persistido com **Drizzle ORM + PostgreSQL**.

**Boundary HTTP:** Fastify.  
**Validation:** Zod.  
**Authentication:** JWT.  
**Persistence adapter:** Drizzle ORM.  
**Database:** PostgreSQL.

A API é a proprietária das regras financeiras canônicas. O worker reutiliza a mesma camada de aplicação/domínio e os mesmos adapters de persistência, sem duplicar regras.

### 3.2.1 Identity Module

**Responsabilidade:** identidade do usuário, autenticação, autorização e isolamento de todos os dados financeiros por `userId`.

**Principais entidades:** `User`.

**Invariantes:**

- qualquer leitura/escrita financeira deve estar escopada ao usuário autenticado;
- IDs de outro usuário nunca podem ser associados a uma operação.

---

### 3.2.2 Accounts Module

**Responsabilidade:** contas financeiras, saldos e restrições de contas de benefício.

**Principais entidades:**

- `Account`
- `AccountCategoryRestriction`

**Tipos iniciais:**

- `CHECKING`
- `SAVINGS`
- `CASH`
- `BENEFIT`
- `INVESTMENT`
- `OTHER`

**Regras críticas:**

- conta responde onde o saldo pertence;
- contas `BENEFIT` podem limitar categorias aceitas;
- saldo atual, reservado e livre são conceitos distintos;
- `saldo livre = saldo atual - obrigações reservadas`.

---

### 3.2.3 Income Module

**Responsabilidade:** fontes econômicas de entrada e transações de receita.

**Principais entidades:**

- `IncomeSource`
- `Transaction` com `nature = INCOME`

**Exemplos de fonte:** salário, benefício alimentação, benefício refeição, proventos, rendimentos, freelance, bônus e extra.

**Regra crítica:** fonte de receita não é conta. Uma receita informa de onde o dinheiro veio **e** em qual conta foi creditado.

---

### 3.2.4 Categories Module

**Responsabilidade:** classificação econômica de consumo.

**Principais entidades:** `Category` com hierarquia via `parentId`.

**Regra crítica:** categoria responde **em que** o dinheiro foi consumido e nunca deve ser inferida apenas pelo instrumento.

---

### 3.2.5 Payment Instruments & Credit Cards Module

**Responsabilidade:** representar como pagamentos são executados.

**Principais entidades:**

- `PaymentInstrument`
- `CreditCard`

**Tipos mínimos de instrumento:**

- Pix
- Débito
- Débito automático
- Dinheiro
- Boleto
- Cartão de crédito
- Cartão de benefício

**Regras críticas:**

- instrumento não é categoria;
- instrumento de benefício aponta para a conta de benefício correspondente;
- instrumento de crédito aponta para `CreditCard`;
- cartão possui limite, fechamento, vencimento e conta padrão de liquidação.

---

### 3.2.6 Transactions Module

**Responsabilidade:** registrar os eventos econômicos de receita e despesa, com competência, caixa, atributos comportamentais e splits.

**Principais entidades:**

- `Transaction`
- `TransactionSplit`

**Naturezas:**

- `INCOME`
- `EXPENSE`
- `TRANSFER`
- `ALLOCATION`

> Na persistência, transferência e alocação podem possuir entidades próprias; a taxonomia de natureza continua sendo a linguagem conceitual comum do produto.

**Estados iniciais:**

- `PLANNED`
- `CONFIRMED`
- `REALIZED`
- `CANCELLED`

**Atributos independentes:**

- recorrente ou não;
- fixo ou variável;
- essencial ou não;
- custo de vida ou não;
- planejado ou não;
- parcelado ou não.

**Regras críticas:**

- splits de categoria/pagamento devem totalizar exatamente o valor da transação, respeitando política explícita de arredondamento;
- estornos devem apontar para o lançamento original quando possível;
- datas de transação, competência, vencimento e liquidação devem permanecer separadas.

---

### 3.2.7 Transfers Module

**Responsabilidade:** movimentar recursos entre contas do próprio usuário sem alterar resultado econômico.

**Principal entidade:** `Transfer`.

**Regras críticas:**

- transferência não entra em receita total;
- transferência não entra em despesa total;
- transferência não altera custo de vida;
- transferência não altera taxa de poupança por si só;
- taxas de transferência, quando existirem, devem ser modeladas separadamente conforme sua natureza econômica.

---

### 3.2.8 Allocations & Budgets Module

**Responsabilidade:** distribuir receita entre destinos planejados e comparar planejamento versus execução.

**Principais entidades:**

- `AllocationRule`
- `Allocation`
- `Budget`

**Destinos possíveis:**

- orçamento de categoria;
- custo de vida;
- reserva;
- meta;
- investimento;
- lazer;
- valor livre/não alocado.

**Regras críticas:**

- alocação puramente orçamentária não altera saldo;
- alocação com movimentação real pode se vincular a `Transfer`;
- soma alocada acima da receita disponível deve gerar alerta;
- regras podem variar por fonte e conta.

---

### 3.2.9 Recurring Module

**Responsabilidade:** manter definições recorrentes e materializar ocorrências previstas.

**Principal entidade:** `RecurringRule`.

**Regras críticas:**

- recorrência pode ter valor fixo ou variável;
- geração deve ser idempotente;
- ocorrência prevista pode reservar saldo antes da liquidação;
- cartão/instrumento padrão não define categoria.

---

### 3.2.10 Installments Module

**Responsabilidade:** representar compromissos parcelados de forma consolidada e gerar o impacto mensal futuro.

**Principais entidades:**

- `InstallmentPlan` — compromisso econômico total;
- `InstallmentLeg` — parte financiada por um instrumento;
- `Installment` — ocorrência individual.

**Regras críticas:**

- um `InstallmentPlan` pode ter múltiplos `InstallmentLeg`;
- cada `InstallmentLeg` possui um instrumento principal;
- soma dos `financedAmount` deve ser igual ao `totalAmount`;
- prestações podem atravessar anos;
- geração é idempotente;
- ajustes individuais preservam histórico;
- relatórios distinguem valor total comprometido de impacto mensal.

---

### 3.2.11 Credit Card Invoices Module

**Responsabilidade:** agrupar lançamentos de crédito em faturas e registrar sua liquidação.

**Principal entidade:** `CreditCardInvoice`.

**Composição:**

- compras recorrentes;
- prestações;
- compras avulsas;
- estornos;
- ajustes.

**Regra crítica:** pagamento de fatura é liquidação/transferência. As despesas econômicas já foram reconhecidas nas compras.

---

### 3.2.12 Goals Module

**Responsabilidade:** metas, reservas e objetivos financeiros.

**Principal entidade:** `Goal`.

Contribuições podem ser:

- apenas alocações orçamentárias;
- alocações vinculadas a transferências reais;
- aportes em conta de investimento/reserva.

---

### 3.2.13 Reporting Module

**Responsabilidade:** produzir leituras consolidadas sem violar a semântica econômica.

**Visões canônicas:**

- competência/econômica;
- caixa;
- mensal;
- anual;
- compromissos futuros;
- utilização por meio de pagamento;
- utilização de benefícios;
- planejado x realizado.

**Indicadores principais:**

```text
receita total = Σ Transaction(INCOME, REALIZED)

despesas de consumo = Σ Transaction(EXPENSE, REALIZED)

custo de vida = Σ EXPENSE onde isCostOfLiving = true

despesas essenciais = Σ EXPENSE onde isEssential = true

saldo livre = saldo atual - obrigações reservadas

sobra econômica = receita total - despesas de consumo

sobra após alocações = receita total - despesas de consumo - alocações

taxa de alocação = alocações para metas/investimentos / receita total
```

**Exclusões obrigatórias:**

- pagamentos de fatura dos totais de despesa;
- transferências próprias de receita/despesa;
- total consolidado de compromisso quando prestações já compõem o indicador mensal.

---

### 3.2.14 Alerts Module

**Responsabilidade:** avaliar condições operacionais e emitir alertas acionáveis.

**Alertas previstos:**

- saldo insuficiente para obrigações confirmadas;
- fatura acima do planejado;
- sobrealocação;
- orçamento perto/acima do limite;
- benefício com consumo acelerado;
- prestação terminando;
- aumento de custo recorrente.

---

## 4. Data Stores

## 4.1 Primary Financial Database

**Name:** PostgreSQL  
**Type:** banco relacional transacional.  
**Status:** **adotado** como banco principal do MVP.  
**Access layer:** Drizzle ORM.  
**Purpose:** fonte de verdade para usuários, lançamentos, contas, cartões, faturas, parcelamentos, orçamentos, alocações, metas e trilhas de auditoria.

### 4.1.1 Por que PostgreSQL

Para este domínio, o critério principal não é volume ou quantidade de usuários; é **integridade financeira**.

PostgreSQL foi escolhido porque:

- oferece `NUMERIC/DECIMAL` de precisão exata, adequado aos valores monetários exigidos pela SPEC;
- fornece transações ACID e constraints fortes para operações que alteram múltiplos saldos e obrigações;
- possui foreign keys, unique constraints, check constraints, índices e recursos SQL suficientes para proteger invariantes no banco;
- atende naturalmente consultas relacionais e agregações temporais de faturas, prestações, orçamentos e movimentações;
- possui suporte direto no Drizzle ORM;
- integra-se de forma simples ao ambiente Docker Compose já adotado;
- mantém caminho de evolução simples caso a aplicação deixe de ser apenas local/pessoal.

### 4.1.2 Por que SQLite não é o baseline

SQLite seria uma opção válida para uma aplicação estritamente local, de processo único e com prioridade máxima para zero infraestrutura. Porém, não é a escolha principal deste projeto porque:

- sua tipagem é dinâmica e `NUMERIC` é uma afinidade, não um tipo decimal exato equivalente ao `NUMERIC` do PostgreSQL;
- para garantir dinheiro exato seria preferível armazenar valores em unidades inteiras mínimas ou introduzir disciplina adicional na camada de domínio;
- a SPEC enfatiza precisão decimal, integridade transacional, auditabilidade, idempotência e múltiplos fluxos que podem ser processados por API e worker;
- com Docker Compose já presente na stack, a simplicidade operacional adicional do SQLite não compensa essas diferenças.

**Decisão:** usar PostgreSQL desde o início e manter SQLite fora do caminho crítico de produção. SQLite ainda pode ser usado pontualmente em testes isolados apenas se o comportamento testado não depender de semântica específica do PostgreSQL; para testes de persistência, o padrão é PostgreSQL real.

### 4.1.3 Representação monetária

- valores monetários persistidos em `NUMERIC/DECIMAL`; nunca `REAL`, `FLOAT` ou `DOUBLE PRECISION`;
- baseline sugerida para campos `amount`: `NUMERIC(19,4)`, com escala efetiva validada pelo objeto de domínio `Money` conforme a moeda;
- no TypeScript, valores monetários não devem ser convertidos para `number` para cálculos canônicos;
- Drizzle deve mapear valores decimais de forma que a aplicação preserve a representação exata;
- arredondamentos devem ser explícitos e testados no domínio.

### 4.1.4 Principais tabelas/agregados

```text
users
accounts
account_category_restrictions
income_sources
payment_instruments
credit_cards
categories
transactions
transaction_splits
transfers
allocation_rules
allocations
budgets
recurring_rules
installment_plans
installment_legs
installments
credit_card_invoices
goals
```

### 4.1.5 Requisitos de persistência

- `NUMERIC/DECIMAL` para valores monetários; nunca `float/double` binário;
- todas as tabelas financeiras escopadas por usuário direta ou indiretamente;
- foreign keys para integridade referencial;
- `CHECK` constraints para estados, valores e combinações inválidas quando aplicável;
- transações ACID em operações que alteram múltiplos saldos/obrigações;
- índices orientados a período, usuário, status, conta, categoria, instrumento e fatura;
- unique constraints para garantir idempotência de geração;
- trilha de auditoria para alterações relevantes;
- migrations versionadas no monorepo junto ao schema Drizzle.

### 4.1.6 Índices conceituais prioritários

```text
transactions(user_id, competence_date, status)
transactions(user_id, transaction_date, status)
transactions(user_id, account_id, settled_at)
transactions(user_id, category_id, competence_date)
transactions(user_id, payment_instrument_id, competence_date)
installments(installment_leg_id, sequence) UNIQUE
credit_card_invoices(credit_card_id, period) UNIQUE
budgets(user_id, period, category_id) UNIQUE
```

Os nomes concretos serão definidos no schema Drizzle.

---

## 4.2 Queue / Scheduler

**Name:** Background Jobs  
**Type:** fila/scheduler persistente ou serviço equivalente.  
**Purpose:** executar rotinas idempotentes sem bloquear requisições interativas.

**Jobs previstos:**

- gerar ocorrências recorrentes;
- gerar/materializar prestações;
- projetar/fechar faturas;
- recalcular projeções materializadas, se adotadas;
- avaliar alertas;
- preparar exportações grandes;
- futura importação/reconciliação.

Para um MVP pequeno, um scheduler respaldado pelo próprio banco pode ser suficiente. A arquitetura não exige Kafka/RabbitMQ.

---

## 4.3 Read Models / Aggregates

A SPEC exige dashboard responsivo sem recalcular todo o histórico a cada acesso. A implementação pode usar, conforme volume:

1. consultas indexadas diretamente sobre a base transacional;
2. views SQL;
3. materialized views;
4. tabelas de agregados mensais por usuário;
5. cache derivado e descartável.

A fonte de verdade continua sendo o ledger transacional; agregados devem ser reconstruíveis.

---

## 5. Domain Model & Data Relationships

```mermaid
erDiagram
    USER ||--o{ ACCOUNT : owns
    USER ||--o{ INCOME_SOURCE : defines
    USER ||--o{ PAYMENT_INSTRUMENT : owns
    USER ||--o{ CREDIT_CARD : owns
    USER ||--o{ CATEGORY : defines
    USER ||--o{ TRANSACTION : records
    USER ||--o{ TRANSFER : executes
    USER ||--o{ ALLOCATION_RULE : configures
    USER ||--o{ ALLOCATION : creates
    USER ||--o{ BUDGET : plans
    USER ||--o{ RECURRING_RULE : defines
    USER ||--o{ INSTALLMENT_PLAN : assumes
    USER ||--o{ GOAL : defines

    ACCOUNT ||--o{ TRANSACTION : affects
    INCOME_SOURCE ||--o{ TRANSACTION : originates
    CATEGORY ||--o{ TRANSACTION : classifies
    PAYMENT_INSTRUMENT ||--o{ TRANSACTION : pays

    CREDIT_CARD ||--o{ CREDIT_CARD_INVOICE : generates
    CREDIT_CARD ||--o{ PAYMENT_INSTRUMENT : represented_by
    CREDIT_CARD_INVOICE ||--o{ TRANSACTION : groups

    TRANSACTION ||--o{ TRANSACTION_SPLIT : splits
    TRANSACTION ||--o{ ALLOCATION : sources

    INSTALLMENT_PLAN ||--|{ INSTALLMENT_LEG : contains
    PAYMENT_INSTRUMENT ||--o{ INSTALLMENT_LEG : finances
    INSTALLMENT_LEG ||--|{ INSTALLMENT : generates
    INSTALLMENT }o--o| CREDIT_CARD_INVOICE : billed_in
    INSTALLMENT }o--o| TRANSACTION : realized_as

    ALLOCATION_RULE }o--o| INCOME_SOURCE : scoped_to
    ALLOCATION }o--o| TRANSFER : optionally_moves
    GOAL }o--o| ACCOUNT : optionally_backed_by
```

### 5.1 Agregados de domínio sugeridos

| Aggregate Root | Responsabilidade transacional |
|---|---|
| `Account` | metadados, restrições e leitura de saldos derivados |
| `Transaction` | evento econômico e splits |
| `Transfer` | movimentação entre contas próprias |
| `CreditCard` | configuração de crédito e ciclos |
| `CreditCardInvoice` | composição e liquidação da fatura |
| `InstallmentPlan` | consistência do compromisso e de suas partes |
| `RecurringRule` | definição de recorrência |
| `AllocationRule` | política de distribuição de receita |
| `Goal` | objetivo e vínculo opcional com conta |

---

## 6. Critical Domain Flows

## 6.1 Salary / Income Receipt

```text
1. Create Transaction(INCOME).
2. Attach IncomeSource.
3. Credit destination Account.
4. Mark dates/status.
5. Evaluate matching AllocationRules.
6. Create virtual Allocations and/or linked Transfers.
7. Update reporting projections.
```

**Atomic boundary:** registro da receita + efeitos obrigatórios de saldo devem ser consistentes. Alocações derivadas podem ser síncronas ou orientadas a evento, desde que não sejam duplicadas.

---

## 6.2 Benefit Credit and Purchase

```text
Benefit credit
IncomeSource(Benefit)
   -> Transaction(INCOME)
   -> Account(type=BENEFIT)

Purchase
Transaction(EXPENSE, Category=Food/Market)
   -> PaymentInstrument(BENEFIT_CARD)
   -> linked BENEFIT Account
   -> decrease benefit balance
```

Antes de confirmar a compra, validar restrições de categoria configuradas para a conta de benefício.

---

## 6.3 Credit Card Purchase

```text
Purchase command
   -> validate card/instrument
   -> create Transaction(EXPENSE)
   -> assign economic Category
   -> resolve target invoice from closing/due rules
   -> attach transaction to invoice
   -> update card exposure
```

Uma única compra gera **uma despesa econômica** e **uma obrigação futura**.

---

## 6.4 Credit Card Invoice Payment

```text
Settlement command
   -> validate source Account
   -> validate invoice outstanding amount
   -> create Transfer/settlement
   -> debit source Account
   -> reduce/clear invoice liability
   -> mark invoice status
```

**Nunca criar `Transaction(EXPENSE)` para o valor total da fatura.**

---

## 6.5 Recurring Expense

```text
RecurringRule
   -> scheduler finds due generation window
   -> idempotency key(rule_id, competence_period)
   -> create PLANNED/CONFIRMED occurrence
   -> reserve account balance when applicable
   -> settle later as REALIZED
```

Para valor variável, a previsão pode usar último valor, média histórica ou valor manual, mas o realizado deve permanecer editável conforme a SPEC.

---

## 6.6 Multi-Card Installment Plan

```text
InstallmentPlan(total=2400)
├── Leg A: Card A, financed=1200, 6x
└── Leg B: Card B, financed=1200, 12x

Validation:
Σ leg.financedAmount == plan.totalAmount

Generation:
Leg -> installments with competence/due dates -> invoices
```

O compromisso termina na última prestação da última parte, independentemente do ano calendário.

---

## 7. API Boundaries

O contrato HTTP deve refletir intenções de domínio, não operações CRUD genéricas apenas.

### 7.1 Exemplos de comandos

```text
POST /incomes
POST /expenses
POST /expenses/{id}/reverse
POST /transfers
POST /allocations
POST /allocation-rules
POST /recurring-rules
POST /installment-plans
POST /invoices/{id}/settle
POST /goals/{id}/contributions
```

### 7.2 Exemplos de queries

```text
GET /dashboard?period=YYYY-MM&view=competence|cash
GET /transactions?...filters
GET /accounts/{id}/balance
GET /accounts/{id}/cash-needs
GET /credit-cards/{id}/invoices
GET /installment-plans/{id}
GET /installments/timeline
GET /budgets?period=YYYY-MM
GET /reports/payment-methods
GET /reports/benefits
GET /reports/future-commitments
```

### 7.3 Convenções de API

- IDs opacos e não enumeráveis.
- moeda e valor enviados como representação decimal segura; não depender de IEEE-754 no cliente.
- datas com semântica explícita (`transactionDate`, `competenceDate`, `dueDate`, `settledAt`).
- erros de domínio com códigos estáveis.
- operações de criação sensíveis a repetição aceitam chave de idempotência quando necessário.
- paginação para listas de movimentações.
- filtros combináveis conforme RF-036.

---

## 8. Events & Background Processing

Eventos internos ajudam a separar o evento primário dos efeitos derivados.

### 8.1 Eventos de domínio sugeridos

```text
IncomeRecorded
ExpenseRecorded
TransactionRealized
TransactionReversed
TransferCompleted
AllocationCreated
RecurringOccurrenceGenerated
InstallmentPlanCreated
InstallmentGenerated
InvoiceProjected
InvoiceClosed
InvoiceSettled
BenefitBalanceChanged
BudgetThresholdReached
```

### 8.2 Outbox Pattern

Se processamento assíncrono for adotado, recomenda-se **transactional outbox** para garantir que mudanças de banco e publicação de eventos não fiquem inconsistentes.

Para o MVP, eventos podem ser processados em processo único; a interface de eventos deve permitir evolução posterior.

---

## 9. External Integrations / APIs

A SPEC não exige integrações externas no MVP.

### 9.1 MVP

- nenhuma integração bancária obrigatória;
- importação/exportação via arquivo aberto;
- autenticação pode usar provedor próprio ou terceiro, conforme decisão de implementação.

### 9.2 Post-MVP

Integrações previstas pela SPEC:

- Open Finance;
- importação automática de extratos;
- importação de faturas;
- OCR de comprovantes/notas;
- reconciliação automática;
- categorização automática;
- consolidação de investimentos.

### 9.3 Regra de isolamento de adapters

Integrações externas devem ser implementadas atrás de ports/adapters para que formatos bancários não contaminem o modelo canônico.

```text
External Provider Payload
        ↓
Provider Adapter
        ↓
Canonical Import Model
        ↓
Validation / Reconciliation
        ↓
Domain Commands
```

---

## 10. Deployment & Infrastructure

A stack será containerizada com Docker. Para uso pessoal, a baseline prioriza operação simples em uma única máquina/VM, sem impedir migração futura para serviços gerenciados.

### 10.1 Baseline de implantação

```text
Browser
   |
   v
[web: TanStack Start]
   |
   v
[api: Fastify] --------------------+
   |                               |
   v                               v
[postgres: PostgreSQL]       [worker: Node.js]
                                    |
                                    +----> PostgreSQL
```

No desenvolvimento local e em uma implantação pessoal/self-hosted, esses processos podem ser orquestrados por **Docker Compose**.

Serviços mínimos:

```text
web
api
worker
postgres
```

A fila/scheduler inicialmente pode ser implementada com persistência no próprio PostgreSQL ou scheduling interno do worker, evitando introduzir Redis, RabbitMQ ou Kafka sem necessidade comprovada.

### 10.2 Ambientes

- `local`
- `test`
- `staging` — opcional para uso pessoal, mas recomendado antes de mudanças destrutivas;
- `production`

### 10.3 Containers

- imagens separadas para `web`, `api` e `worker`;
- PostgreSQL executado por imagem oficial no ambiente local/pessoal;
- volumes persistentes para os dados do PostgreSQL;
- health checks para banco e serviços;
- configuração por variáveis de ambiente;
- nenhuma credencial embutida em imagem;
- builds reproduzíveis a partir do lockfile PNPM.

### 10.4 CI/CD

Pipeline recomendado:

```text
pnpm lint
 -> pnpm typecheck
 -> pnpm test
 -> integration tests with PostgreSQL
 -> migration validation
 -> pnpm build
 -> security/dependency scan
 -> Playwright smoke/E2E
 -> deploy
```

### 10.5 Database migrations

- definidas a partir do schema Drizzle e versionadas no repositório;
- executadas de forma automatizada e observável;
- preferir alterações backward-compatible;
- nunca depender de reset de dados para evolução normal;
- testar migrations contra uma instância PostgreSQL descartável no CI.

### 10.6 Backup & Restore

Para uso pessoal, simplicidade não elimina a necessidade de backup.

A estratégia deve incluir:

- backup periódico do PostgreSQL;
- retenção definida;
- cópia fora do host principal quando houver dados reais importantes;
- criptografia do backup;
- teste periódico de restauração;
- procedimento de `pg_dump`/restore ou mecanismo equivalente documentado;
- RPO/RTO proporcionais ao uso pessoal.

---

## 11. Security Considerations

Dados financeiros são sensíveis e a arquitetura deve usar defesa em profundidade.

### 11.1 Authentication

A autenticação será baseada em **JWT**, emitido e validado pela API Fastify.

Baseline para aplicação web:

- JWT assinado pelo backend;
- token de acesso de curta duração;
- no navegador, preferir transporte em cookie `HttpOnly`, `Secure` e `SameSite` quando a topologia permitir;
- não persistir JWT sensível em `localStorage`;
- claims mínimas, como `sub` para o `userId`; dados financeiros não devem ser embutidos no token;
- segredo/chave de assinatura fornecido por variável segura e nunca versionado;
- expiração validada em todas as requisições autenticadas;
- se refresh/revogação for adicionada, sua estratégia deve ser documentada em ADR.

Para clientes não browser futuros, a API poderá aceitar `Authorization: Bearer <token>`.

Requisitos:

- credenciais nunca em logs;
- tokens nunca em logs;
- proteção contra brute force e credential stuffing conforme exposição pública;
- autenticação não substitui autorização owner-based em cada recurso.

### 11.2 Authorization

Modelo mínimo: **owner-based authorization**.

Toda entidade financeira deve ser acessível apenas pelo usuário proprietário.

```text
authenticated_user.id == resource.userId
```

Quando o vínculo for indireto, a autorização deve ser resolvida pela cadeia de ownership.

### 11.3 Data Protection

- TLS em trânsito;
- criptografia em repouso fornecida pela infraestrutura;
- segredos em secret manager/variáveis seguras, nunca no repositório;
- backups protegidos no mesmo nível da base principal;
- minimizar PII armazenada.

### 11.4 Application Security

- validação de payload no boundary da API;
- queries parametrizadas/ORM seguro;
- proteção CSRF quando aplicável;
- CORS restritivo;
- rate limiting em endpoints sensíveis;
- headers seguros;
- dependências monitoradas;
- upload/importação tratados como conteúdo não confiável.

### 11.5 Auditability

Alterações financeiras relevantes devem registrar, no mínimo:

- ator/usuário;
- timestamp;
- entidade alterada;
- valor anterior;
- valor novo;
- origem da alteração;
- correlation/request ID quando aplicável.

---

## 12. Development & Testing Environment

## 12.1 Local Setup

O ambiente local usa **NVM + Node.js 22 LTS + PNPM + Docker Compose**.

Arquivos de padronização:

```text
.nvmrc
package.json
pnpm-workspace.yaml
pnpm-lock.yaml
compose.yaml
biome.json
eslint.config.js
tsconfig.base.json
```

Fluxo esperado:

```bash
nvm use
pnpm install
docker compose up -d postgres
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Comandos de qualidade esperados no root do monorepo:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm test:e2e
pnpm build
```

`pnpm dev` deve iniciar os processos necessários ao desenvolvimento (`web`, `api` e `worker`) por filtros/workspace scripts ou um runner definido no monorepo.

---

## 12.2 Testing Strategy

**Runner principal:** Vitest.  
**E2E/browser:** Playwright.

### Unit tests

Foco em regras puras de domínio:

- cálculo de splits;
- cálculo de parcelas;
- resolução de competência/vencimento;
- custo de vida;
- essencialidade;
- alocações;
- saldo livre;
- regras de fatura.

### Integration tests

**Runner:** Vitest, usando PostgreSQL real em container/serviço de teste.

Foco em persistência e atomicidade:

- receita altera saldo uma vez;
- transferência move saldo sem alterar resultado;
- pagamento de fatura liquida obrigação sem duplicar despesa;
- benefício respeita restrições;
- geração recorrente é idempotente;
- geração de prestações é idempotente.

### Contract/API tests

Foco em:

- validação de payload;
- autorização/ownership;
- filtros;
- paginação;
- códigos de erro;
- serialização decimal e datas.

### E2E tests

**Runner:** Playwright.

Fluxos prioritários do MVP:

1. salário + alocação;
2. crédito de benefício + compra no benefício;
3. compra no cartão + pagamento da fatura;
4. recorrência em débito automático + saldo reservado;
5. parcelamento simples;
6. parcelamento em dois cartões;
7. parcelamento atravessando o ano;
8. investimento via transferência/alocação;
9. planejado x realizado;
10. exportação.

---

## 12.3 Non-Regression Financial Tests

Deve existir uma suíte explícita chamada, por exemplo, `financial-invariants`, contendo cenários que impedem regressões de dupla contabilização.

### Invariantes mínimas

```text
A) purchase_on_credit_card + invoice_payment
   expense_total == purchase_amount
   NOT purchase_amount + invoice_amount

B) own_account_transfer
   income_total unchanged
   expense_total unchanged

C) installment_plan
   commitment_total = original purchase commitment
   monthly_expense = installments recognized for that period
   never sum both into same metric

D) benefit
   benefit_credit increases income/account balance
   benefit_purchase increases expense and decreases benefit balance

E) allocation_only
   allocation changes planning
   account balance unchanged unless linked Transfer exists
```

---

## 12.4 Static Analysis & Formatting

### ESLint

Responsável por regras de ecossistema que dependem de conhecimento específico de TypeScript, React, hooks, TanStack ou outras integrações que não sejam cobertas adequadamente pelo Biome.

### Biome

Responsável por:

- formatação canônica;
- organização de imports;
- lint rápido de regras suportadas;
- execução consistente no editor e CI.

### Regra de convivência

Evitar manter a mesma regra ativa em ESLint e Biome quando isso gerar diagnósticos duplicados ou conflitantes. O monorepo deve possuir um único comando `pnpm lint` que orquestre as duas ferramentas e um único comando `pnpm format`/`pnpm format:check` baseado em Biome.

---

## 13. Observability

### 13.1 Logging

Logs estruturados com:

- timestamp;
- environment;
- request/correlation ID;
- user ID pseudonimizado quando possível;
- module/use case;
- result/error code;
- duration.

Não registrar:

- credenciais;
- tokens;
- payload financeiro completo sem necessidade;
- dados pessoais desnecessários.

### 13.2 Metrics

Métricas técnicas:

- latência e erro da API;
- duração de queries críticas;
- backlog/falhas de jobs;
- número de retries;
- falhas de idempotência/constraint;
- tempo de carregamento do dashboard.

Métricas de integridade:

- faturas com total divergente da composição;
- parcelamentos cuja soma das partes diverge do total;
- splits divergentes do valor da transação;
- transações órfãs;
- jobs duplicados bloqueados por chave de idempotência.

### 13.3 Tracing

Útil em fluxos multi-etapa:

```text
HTTP command
 -> domain operation
 -> database transaction
 -> outbox event
 -> worker
 -> projection/alert
```

---

## 14. Performance & Scaling

A primeira preocupação de escala é **volume histórico por usuário + agregação temporal**, não distribuição entre microserviços.

### 14.1 Dashboard

Evitar varrer todo o histórico em cada acesso.

Estratégias incrementais:

1. índices adequados;
2. agregação por período;
3. views/materialized views;
4. cache de leitura invalidável;
5. pré-cálculo assíncrono se necessário.

### 14.2 Data partitioning

A SPEC exige histórico contínuo e proíbe particionamento lógico rígido por ano.

Se particionamento físico de banco se tornar necessário, ele deve ser transparente ao domínio e às consultas de compromisso que atravessam anos.

### 14.3 Concurrency

Operações de liquidação, importação e geração precisam lidar com concorrência.

Preferências:

- constraints no banco como última linha de defesa;
- optimistic locking/versionamento onde edições concorrentes forem possíveis;
- idempotency keys para comandos repetíveis;
- transações curtas.

---

## 15. Architecture Decisions

ADRs recomendados para registrar decisões concretas quando a implementação começar.

```text
docs/adr/0001-modular-monolith-for-mvp.md
docs/adr/0002-money-decimal-representation.md
docs/adr/0003-economic-vs-cash-view.md
docs/adr/0004-credit-card-settlement-not-expense.md
docs/adr/0005-idempotent-recurring-generation.md
docs/adr/0006-installment-plan-leg-model.md
docs/adr/0007-reporting-read-models.md
docs/adr/0008-audit-log-strategy.md
docs/adr/0009-postgresql-primary-database.md
docs/adr/0010-pnpm-monorepo.md
docs/adr/0011-tanstack-start-fastify-boundary.md
docs/adr/0012-jwt-authentication.md
```

### 15.1 ADR candidates already implied by the SPEC

| Decision | Status | Rationale |
|---|---|---|
| Separate category from payment instrument | Required | prevents semantic ambiguity |
| Model invoice payment as settlement | Required | prevents duplicate expense |
| Model own-account transfer separately | Required | preserves economic result |
| Separate competence from cash | Required | supports correct economic/cash views |
| `InstallmentPlan` + `InstallmentLeg` + `Installment` | Required | supports multi-card and multi-year commitments |
| Decimal money | Required | prevents binary floating-point errors |
| Idempotent recurrence/installment generation | Required | prevents duplicate occurrences |
| Modular monolith for MVP | **Accepted** | minimizes operational complexity while preserving boundaries |
| PNPM monorepo | **Accepted** | centralizes contracts, tooling and dependency management |
| PostgreSQL primary database | **Accepted** | exact numeric semantics, relational integrity and transactional guarantees |
| Drizzle ORM | **Accepted** | typed TypeScript persistence layer with PostgreSQL support |
| TanStack Start + React for web | **Accepted** | selected web stack |
| Fastify as canonical API | **Accepted** | keeps domain boundary explicit and independent from the web framework |
| JWT authentication | **Accepted** | selected authentication mechanism |
| Docker + Docker Compose | **Accepted** | reproducible local and personal deployment |

---

## 16. Future Considerations / Roadmap

### 16.1 Pós-MVP funcional

- Open Finance.
- Importação automática de extratos.
- Importação de faturas.
- Reconciliação automática.
- Sugestão automática de categoria.
- Detecção automática de recorrências.
- OCR de comprovantes/notas.
- Alertas preditivos.
- Simulações e cenários.
- Quitação antecipada de prestações.
- Projeção de patrimônio.
- Consolidação de investimentos.
- Compartilhamento familiar.
- Regras automáticas de split de receita.
- Aplicativo mobile.

### 16.2 Evolução arquitetural possível

Somente após necessidade comprovada:

- separar reporting/projections em serviço próprio;
- separar ingestão/reconciliação de Open Finance;
- pipeline de eventos dedicado;
- data warehouse para analytics de longo prazo;
- serviço dedicado de notificações;
- busca semântica/assistente financeiro sobre dados agregados.

**Não assumir microserviços como objetivo em si.** Os limites de domínio deste documento devem permitir extração futura sem exigir distribuição antecipada.

---

## 17. Project Identification

**Project Name:** Controle Financeiro Pessoal  
**Primary Domain:** Personal Finance / Budgeting / Cash Flow / Financial Commitments  
**Repository:** Monorepo PNPM  
**Architecture Style:** Modular Monolith  
**Runtime:** Node.js 22 LTS + TypeScript  
**Web:** TanStack Start + React  
**API:** Fastify  
**Database:** PostgreSQL  
**Persistence:** Drizzle ORM  
**Authentication:** JWT  
**Source of Functional Truth:** SPEC do produto  
**Repository URL:** TBD  
**Primary Contact/Team:** TBD  
**Date of Last Update:** 2026-08-15

---

## 18. Glossary / Acronyms

### Account

Local lógico onde um saldo é mantido.

### Allocation

Destinação planejada de recursos para orçamento, meta, reserva, investimento ou outra finalidade. Pode ser apenas orçamentária ou vinculada a uma transferência real.

### Benefit Account

Conta de saldo restrito para benefícios como Vale/Ticket Alimentação ou Refeição.

### Cash View

Leitura baseada em entradas e saídas efetivas das contas.

### Category

Classificação econômica que responde em que o dinheiro foi consumido.

### Commitment / InstallmentPlan

Obrigação financeira futura consolidada, como uma compra parcelada.

### Competence View

Leitura econômica que reconhece receitas e despesas conforme a competência, independentemente do momento de liquidação de caixa.

### CreditCardInvoice

Agrupamento de lançamentos de cartão de crédito que será liquidado posteriormente por uma conta do usuário.

### IncomeSource

Origem econômica do dinheiro, como salário, benefício, provento ou bônus.

### Installment

Ocorrência individual de pagamento pertencente a uma parte de um compromisso parcelado.

### InstallmentLeg

Parte de um compromisso parcelado financiada por um instrumento específico.

### PaymentInstrument

Mecanismo utilizado para executar um pagamento, como Pix, débito, cartão de crédito ou cartão de benefício.

### Reserved Balance

Parcela do saldo atual comprometida com obrigações confirmadas ainda não liquidadas.

### Free Balance

Saldo atual menos valores reservados.

### Transfer

Movimentação de recursos entre contas do próprio usuário, sem efeito sobre receita ou despesa econômica.

---

## 19. Agent Navigation Guide

Para contribuir no código sem quebrar a semântica financeira, um agente deve seguir esta ordem:

1. Identifique se a mudança afeta **origem**, **conta**, **alocação**, **categoria**, **instrumento**, **compromisso**, **competência** ou **caixa**.
2. Localize o módulo de domínio proprietário da regra.
3. Verifique as invariantes da seção 0.1.
4. Evite implementar regra financeira somente na UI.
5. Para qualquer mudança em cartão/fatura, rode testes de não duplicação.
6. Para qualquer mudança em recorrência/prestações, valide idempotência.
7. Para qualquer mudança em transferências/alocações, valide impacto econômico versus impacto de caixa.

8. Para qualquer novo relatório, declare explicitamente quais naturezas/status/datas entram no cálculo.
9. Para qualquer alteração de schema, preservar histórico contínuo e relacionamentos multi-ano.
10. Atualize este `ARCHITECTURE.md` e o ADR correspondente quando uma decisão estrutural mudar.

### Perguntas de sanity check antes de merge

```text
- Este lançamento está sendo contado como receita/despesa mais de uma vez?
- Estou confundindo categoria com instrumento?
- Estou confundindo conta com fonte de receita?
- Uma alocação virtual está alterando saldo indevidamente?
- Uma transferência própria está alterando resultado econômico?
- O pagamento de uma fatura está criando despesa duplicada?
- Um compromisso total está sendo somado junto com suas prestações?
- Competência e caixa estão sendo tratados como datas/visões distintas?
- A operação é segura para reexecução/retry?
- O dado está corretamente isolado por usuário?
```

---

## 20. Definition of Architecture Done for MVP

A arquitetura do MVP estará adequadamente implementada quando:

- todos os conceitos financeiros centrais tiverem módulos e modelos explícitos;
- os fluxos de cartão/fatura não produzirão dupla contabilização;
- transferências próprias forem neutras no resultado econômico;
- benefício for representado como receita + conta restrita + instrumento + despesa;
- alocações puderem existir sem movimentação física e, quando necessário, apontar para transferências;
- recorrências fixas e variáveis forem geradas idempotentemente;
- parcelamentos multi-ano e multi-instrumento forem modelados por plano, partes e prestações;
- saldo atual, reservado e livre puderem ser consultados por conta;
- dashboard suportar competência e caixa sem recalcular todo o histórico de forma ingênua;
- alterações financeiras relevantes forem auditáveis;
- isolamento por usuário for aplicado em todas as rotas e queries;
- houver suíte automatizada cobrindo as invariantes financeiras críticas;
- exportação aberta de dados estiver disponível;
- este documento refletir a implementação real, e não apenas a intenção inicial.
