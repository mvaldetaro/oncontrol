---
titulo: Planning de Implementação — Controle Financeiro Pessoal
tipo: planejamento
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/PLANNING.md
verificacao: "absorvido de docs/PLANNING.md em 2026-12-20 (conteúdo completo)"
---

# Planning de Implementação — Controle Financeiro Pessoal

> **Fontes de verdade:** `SPEC-controle-financeiro-pessoal(2).md` e `ARCHITECTURE-controle-financeiro-pessoal(2).md`  
> **Escopo:** MVP  
> **Regra:** este planning deriva exclusivamente dos requisitos, regras de negócio, critérios de aceite e decisões arquiteturais presentes nesses dois documentos.

---

## 1. Princípios que governam a implementação

A implementação deve preservar, em todas as etapas, as seguintes separações conceituais:

1. **Origem econômica do dinheiro** — `IncomeSource`.
2. **Onde o saldo pertence** — `Account`.
3. **Destino planejado do dinheiro** — `Allocation`, `Goal`, `Budget`.
4. **Em que o dinheiro foi consumido** — `Category`.
5. **Como o gasto foi pago** — `PaymentInstrument`.
6. **Quando o compromisso impacta competência e caixa** — datas, faturas, recorrências e prestações.

Invariantes obrigatórios:

- Cartão de crédito não é categoria de despesa.
- Pagamento de fatura não cria uma nova despesa.
- Transferência entre contas próprias não é receita nem despesa.
- Crédito de benefício é receita; uso do benefício é despesa.
- Investimento/aporte não é despesa de consumo.
- Categoria econômica é independente do instrumento de pagamento.
- Custo de vida e essencialidade são atributos explícitos e independentes.
- Recorrência é independente de valor fixo/variável.
- Um compromisso parcelado pode atravessar anos e usar múltiplos instrumentos.
- O valor total de um compromisso parcelado não pode ser somado novamente às prestações em indicadores mensais.
- Visão econômica/competência e visão de caixa são leituras distintas do mesmo domínio.
- Valores monetários devem usar precisão decimal.
- Geração de recorrências e prestações deve ser idempotente.

---

## 2. Estratégia geral de execução

A sequência proposta respeita as dependências do domínio:

```text
Fundação técnica
    ↓
Identidade e cadastros
    ↓
Ledger financeiro básico
    ↓
Benefícios e alocações
    ↓
Cartões e faturas
    ↓
Recorrências e saldo reservado
    ↓
Parcelamentos e compromissos futuros
    ↓
Reporting, dashboard e exportação
    ↓
Hardening, segurança e release do MVP
```

Dependências laterais importantes:

```text
Ledger
  └──> Alocações / Orçamentos / Metas

Instrumentos + Ledger + Faturas
  └──> Parcelamentos

Recorrências + Obrigações
  └──> Saldo reservado / Saldo livre

Todos os módulos
  └──> Reporting
```

Cada etapa deve ser implementada na ordem:

```text
Domínio
  ↓
Persistência
  ↓
Application / Use Cases
  ↓
API
  ↓
Frontend
  ↓
Testes de domínio / integração / contrato / E2E
```

---

# Etapa 0 — Fundação técnica

## Objetivo

Criar a base de desenvolvimento, execução, persistência e testes sobre a qual todos os módulos financeiros serão implementados.

## Escopo

### Monorepo

Criar estrutura PNPM com:

```text
apps/
  web/
  api/
  worker/

packages/
  db/
  contracts/
  domain-types/
  config/
  test-fixtures/

docs/
  adr/
  api/
  domain/

docker/
scripts/
.github/
```

### Stack

- Node.js 22 LTS.
- TypeScript.
- PNPM Workspaces.
- TanStack Start + React.
- Fastify.
- Zod.
- PostgreSQL.
- Drizzle ORM.
- JWT.
- TanStack Query.
- Tailwind CSS.
- shadcn/ui.
- Docker + Docker Compose.
- Vitest.
- Playwright.
- ESLint.
- Biome.

### Fundação do domínio

Criar primitives compartilhadas para:

- `Money`;
- representação decimal segura;
- datas financeiras;
- IDs opacos;
- erros de domínio;
- estados financeiros;
- eventos de domínio;
- idempotency keys;
- audit metadata;
- ownership por `userId`.

## Regras obrigatórias

- Domínio não depende de Fastify, TanStack Start, Drizzle ou PostgreSQL.
- `packages/db` não contém regras financeiras canônicas.
- Frontend não acessa `packages/db`.
- Regras financeiras pertencem à API/domínio.
- Worker reutiliza application/domain, sem duplicar regras.

## Infraestrutura local

Fluxo esperado:

```bash
nvm use
pnpm install
docker compose up -d postgres
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Comandos mínimos:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm test:e2e
pnpm build
```

## Critério de conclusão

- Monorepo funcional.
- `web`, `api` e `worker` iniciam localmente.
- PostgreSQL disponível via Docker Compose.
- Drizzle conectado.
- Migrations e seeds funcionando.
- Pipeline básico de qualidade funcionando.
- Fundação de `Money`, datas e erros pronta para uso pelos módulos.

---

# Etapa 1 — Identidade e cadastros financeiros fundamentais

## Objetivo

Criar as entidades que precisam existir antes de qualquer movimentação financeira.

## Módulos

```text
identity
accounts
income
categories
instruments
```

## Funcionalidades

### Identidade

- Usuário.
- Autenticação JWT.
- Autorização owner-based.
- Isolamento de dados por `userId`.

### Contas

Implementar `Account` com tipos:

- `CHECKING`
- `SAVINGS`
- `CASH`
- `BENEFIT`
- `INVESTMENT`
- `OTHER`

Campos mínimos:

- nome;
- tipo;
- moeda;
- saldo inicial;
- saldo atual;
- instituição opcional;
- ativa/inativa.

### Conta de benefício

Implementar:

- nome do benefício;
- fonte pagadora;
- categorias permitidas;
- data típica de crédito;
- expiração do saldo, quando aplicável;
- `AccountCategoryRestriction`.

### Fontes de receita

Implementar `IncomeSource`.

Exemplos:

- salário;
- benefício alimentação;
- benefício refeição;
- proventos;
- rendimentos;
- freelance;
- bônus;
- extra.

### Categorias

Implementar:

- categoria;
- subcategoria;
- hierarquia por `parentId`;
- criar;
- editar;
- arquivar;
- organizar.

### Instrumentos

Implementar `PaymentInstrument` com tipos mínimos:

- Pix;
- Débito;
- Débito automático;
- Dinheiro;
- Boleto;
- Cartão de crédito;
- Cartão de benefício.

### Cartões de crédito

Implementar `CreditCard` com:

- nome;
- instituição;
- limite total;
- dia de fechamento;
- dia de vencimento;
- conta padrão de liquidação;
- ativo/inativo.

## Requisitos relacionados

- RF-001.
- RF-002.
- RF-003.
- RF-005.
- RF-006.
- RF-007.
- RNF-006.

## Critério de conclusão

- Usuário autenticado mantém seus próprios cadastros.
- IDs de outro usuário não podem ser associados às operações.
- Conta, fonte, categoria e instrumento existem como conceitos independentes.

---

# Etapa 2 — Ledger financeiro básico

## Objetivo

Permitir registro correto dos eventos econômicos fundamentais.

## Módulos

```text
transactions
transfers
```

## Funcionalidades

### Receitas

Registrar `Transaction` com:

```text
nature = INCOME
```

Campos relevantes:

- fonte da receita;
- conta de destino;
- valor;
- data de recebimento;
- competência;
- descrição;
- status.

### Despesas

Registrar `Transaction` com:

```text
nature = EXPENSE
```

Campos relevantes:

- descrição;
- valor;
- categoria;
- subcategoria;
- data da compra;
- competência;
- vencimento;
- instrumento;
- conta/cartão relacionado;
- status;
- tags;
- observações.

### Estados

Suportar:

- `PLANNED`;
- `CONFIRMED`;
- `REALIZED`;
- `CANCELLED`.

### Atributos independentes

- recorrente ou não;
- fixo ou variável;
- essencial ou não;
- custo de vida ou não;
- planejado ou não;
- parcelado ou não.

### Splits

Implementar:

- split por categoria;
- split por instrumento.

Regra:

```text
Σ splits = valor total da transação
```

### Transferências

Implementar `Transfer` com:

- conta origem;
- conta destino;
- valor;
- data;
- taxa opcional;
- descrição.

Transferência própria:

```text
não altera receita
não altera despesa
não altera custo de vida
não altera taxa de poupança
```

### Estorno

- Relacionar estorno ao lançamento original sempre que possível.
- Não tratar estorno como receita independente.

## Requisitos relacionados

- RF-004.
- RF-008.
- RF-009.
- RF-010.
- RF-011.
- RF-012.
- RF-019.
- RF-020.
- RF-034.
- RF-036.
- RN-004.
- RN-008.
- RN-009.
- RN-010.
- RN-011.
- RN-025.
- RN-026.

## Testes mínimos

- receita aumenta saldo uma única vez;
- transferência move saldo sem alterar resultado;
- splits fecham exatamente no valor total;
- custo de vida depende de `isCostOfLiving`;
- essencialidade depende de `isEssential`;
- datas de transação, competência, vencimento e liquidação permanecem independentes.

## Critério de conclusão

O sistema funciona como ledger básico de receitas, despesas e transferências sem distorção econômica.

---

# Etapa 3 — Benefícios

## Objetivo

Implementar o fluxo completo de crédito e utilização de benefícios.

## Fluxo de crédito

```text
IncomeSource(Benefit)
    ↓
Transaction(INCOME)
    ↓
Account(BENEFIT)
```

## Fluxo de compra

```text
Transaction(EXPENSE)
    ↓
Category
    ↓
PaymentInstrument(BENEFIT_CARD)
    ↓
Account(BENEFIT)
```

## Funcionalidades

- crédito de benefício como receita;
- saldo em conta própria;
- instrumento de benefício vinculado à conta;
- validação das categorias permitidas;
- compra usando benefício;
- redução do saldo da conta;
- despesa na categoria econômica correta.

## Regras

- crédito e gasto são eventos distintos;
- benefício recebido é receita;
- uso do benefício é despesa;
- cartão de benefício é instrumento, não categoria.

## Requisitos e aceite

- RF-002.
- RF-041.
- RN-005.
- RN-006.
- RN-007.
- CA-002.
- CA-003.

## Critério de conclusão

O cenário de crédito e uso de benefício passa integralmente pelos testes de domínio, integração e E2E.

---

# Etapa 4 — Alocações, orçamento, metas e investimentos

## Objetivo

Adicionar planejamento financeiro sobre o ledger já funcional.

## Módulos

```text
allocations
budgets
goals
```

## AllocationRule

Suportar:

- valor fixo;
- percentual;
- prioridade;
- fonte específica;
- conta específica;
- período de validade.

## Allocation

Destinos:

- orçamento de categoria;
- custo de vida;
- reserva;
- meta;
- investimento;
- lazer;
- valor livre/não alocado.

## Regras

### Alocação puramente orçamentária

```text
altera planejamento
não altera saldo
```

### Alocação com movimentação real

Pode ser associada a:

```text
Transfer
```

### Sobrealocação

```text
alocação planejada > receita disponível
    ↓
alerta
```

## Orçamento

Implementar orçamento mensal por categoria:

- planejado;
- realizado;
- diferença;
- percentual consumido.

## Metas

Implementar:

- reserva;
- objetivo;
- target amount;
- target date;
- conta vinculada opcional;
- contribuição;
- contribuição ligada opcionalmente a `Transfer`.

## Investimento

Aporte deve ser tratado como:

```text
alocação / transferência
```

e nunca como:

```text
despesa de consumo
```

## Requisitos relacionados

- RF-013.
- RF-014.
- RF-015.
- RF-016.
- RF-032.
- RF-033.
- RN-013.
- RN-021.
- RN-022.
- RN-023.
- RN-024.
- CA-001.
- CA-012.
- CA-013.

## Critério de conclusão

- salário pode disparar regras de alocação;
- receita alocada e não alocada são calculadas;
- orçamento mensal compara planejado x realizado;
- investimentos não entram em despesas de consumo.

---

# Etapa 5 — Cartões de crédito e faturas

## Objetivo

Implementar compras a crédito e liquidação sem dupla contabilização.

## Fluxo de compra

```text
Transaction(EXPENSE)
    ├── Category
    ├── PaymentInstrument(CREDIT_CARD)
    └── CreditCardInvoice
```

A compra produz:

```text
despesa econômica
+
obrigação futura
```

## Faturas

Implementar:

- cálculo da fatura correspondente;
- fechamento;
- vencimento;
- compras recorrentes;
- prestações;
- compras avulsas;
- estornos;
- ajustes;
- total;
- status.

## Liquidação

Fluxo:

```text
Account
    ↓
Transfer / Settlement
    ↓
CreditCardInvoice
```

Regra crítica:

```text
pagamento da fatura ≠ nova EXPENSE
```

## API relacionada

Comandos esperados:

```text
POST /expenses
POST /expenses/{id}/reverse
POST /invoices/{id}/settle
```

Queries:

```text
GET /credit-cards/{id}/invoices
```

## Requisitos relacionados

- RF-027.
- RF-028.
- RF-029.
- RN-001.
- RN-002.
- RN-003.
- RN-018.
- CA-004.
- CA-005.
- CA-014.

## Teste financeiro obrigatório

```text
purchase_on_credit_card + invoice_payment

expense_total == purchase_amount
expense_total != purchase_amount + invoice_amount
```

## Critério de conclusão

Compra e pagamento de fatura funcionam ponta a ponta sem duplicação no resultado econômico.

---

# Etapa 6 — Recorrências, obrigações e saldo reservado

## Objetivo

Materializar despesas futuras e calcular necessidade de caixa.

## Módulos

```text
recurring
worker
accounts
```

## RecurringRule

Campos:

- descrição;
- categoria;
- frequência;
- data inicial;
- data final opcional;
- vencimento;
- instrumento padrão;
- conta/cartão padrão;
- valor esperado;
- tipo de valor;
- `isEssential`;
- `isCostOfLiving`.

## Valor

Suportar:

```text
FIXED
VARIABLE
```

Valor variável pode usar como previsão:

- último valor;
- média histórica;
- valor manual.

## Geração

Worker:

```text
RecurringRule
    ↓
janela de geração
    ↓
idempotency key
    ↓
PLANNED / CONFIRMED occurrence
```

Reexecução:

```text
não pode gerar duplicidade
```

## Saldo reservado

Obrigações confirmadas e não liquidadas podem compor:

```text
saldo reservado
```

Cálculo:

```text
saldo livre = saldo atual - valores reservados
```

## Requisitos relacionados

- RF-017.
- RF-018.
- RF-030.
- RF-031.
- RN-012.
- RN-019.
- RN-020.
- RNF-010.
- CA-006.
- CA-007.
- CA-015.

## Critério de conclusão

- recorrências fixas e variáveis são materializadas sem duplicidade;
- saldo reservado é calculado;
- saldo livre reflete obrigações futuras.

---

# Etapa 7 — Parcelamentos e compromissos futuros

## Objetivo

Representar compromissos parcelados de forma consolidada, multi-instrumento e multi-ano.

## Modelo

```text
InstallmentPlan
    ↓
InstallmentLeg
    ↓
Installment
```

## InstallmentPlan

Representa:

```text
compromisso econômico total
```

## InstallmentLeg

Representa:

```text
parte financiada por um instrumento
```

Regra:

```text
Σ financedAmount == totalAmount
```

## Installment

Representa ocorrência individual.

Campos relevantes:

- sequência;
- quantidade total da parte;
- valor;
- competência;
- vencimento;
- instrumento;
- status;
- fatura associada;
- transação associada.

## Funcionalidades

- parcelamento simples;
- vários cartões/instrumentos;
- quantidades diferentes por parte;
- datas diferentes por parte;
- geração automática;
- geração idempotente;
- ajuste individual;
- diferença de centavos;
- antecipação;
- cancelamento;
- estorno;
- mudança excepcional de instrumento;
- histórico das alterações;
- parcelamento atravessando anos;
- cálculo de valor restante;
- quantidade restante;
- duração;
- próxima prestação;
- distribuição por cartão;
- timeline.

## Regra crítica de reporting

Nunca calcular:

```text
compromisso total + prestações
```

no mesmo indicador mensal.

Distinguir:

```text
valor total comprometido
impacto mensal das prestações
```

## Requisitos relacionados

- RF-021.
- RF-022.
- RF-023.
- RF-024.
- RF-025.
- RF-026.
- RF-039.
- RN-014.
- RN-015.
- RN-016.
- RN-017.
- CA-009.
- CA-010.
- CA-011.

## Critério de conclusão

Parcelamentos simples, multi-cartão e multi-ano funcionam sem duplicação e com histórico preservado.

---

# Etapa 8 — Reporting, dashboard, filtros e exportação

## Objetivo

Construir as leituras consolidadas sobre dados financeiramente corretos.

## Reporting canônico

Implementar duas visões:

```text
competence
cash
```

### Receita total

```text
Σ Transaction(INCOME, REALIZED)
```

### Despesas de consumo

```text
Σ Transaction(EXPENSE, REALIZED)
```

Excluir:

- pagamento de fatura;
- transferências próprias.

### Custo de vida

```text
Σ EXPENSE onde isCostOfLiving = true
```

### Essenciais

```text
Σ EXPENSE onde isEssential = true
```

### Saldo livre

```text
saldo atual - obrigações reservadas
```

### Sobra econômica

```text
receita total - despesas de consumo
```

### Sobra após alocações

```text
receita total - despesas de consumo - alocações
```

### Taxa de alocação

```text
alocações metas/investimentos / receita total
```

## Dashboard mensal

Exibir no mínimo:

- receita realizada;
- receita prevista;
- despesas de consumo;
- custo de vida;
- despesas essenciais;
- despesas não essenciais;
- alocações para metas/investimentos;
- faturas;
- débitos automáticos;
- saldo livre;
- sobra projetada;
- sobra realizada.

## Outras visões

- visão anual;
- compromissos futuros;
- concentração por meio de pagamento;
- utilização dos benefícios;
- timeline de prestações;
- necessidade de caixa por conta;
- planejado x realizado.

## Movimentações

Filtros por:

- período;
- natureza;
- conta;
- fonte;
- categoria;
- subcategoria;
- instrumento;
- cartão;
- essencialidade;
- custo de vida;
- recorrência;
- parcelamento;
- status.

## Exportação

Suportar formato aberto:

- CSV;
- e/ou JSON.

Importação assistida de histórico não faz parte do MVP inicial.

## Requisitos relacionados

- RF-035.
- RF-036.
- RF-037.
- RF-038.
- RF-039.
- RF-040.
- RF-041.
- RF-042.
- RN-017.
- RN-018.
- RNF-007.
- RNF-009.

## Critério de conclusão

Dashboard e relatórios reproduzem a semântica financeira definida no domínio sem dupla contabilização.

---

# Etapa 9 — Alertas operacionais

## Objetivo

Transformar dados planejados e realizados em alertas acionáveis.

## Alertas previstos

### AL-001

Saldo insuficiente para obrigações confirmadas.

### AL-002

Fatura acima do planejado.

### AL-003

Sobrealocação da receita.

### AL-004

Orçamento perto/acima do limite.

### AL-005

Benefício com consumo acelerado.

### AL-006

Prestação terminando.

### AL-007

Aumento de custo recorrente.

## Dependências

Esta etapa depende dos dados e cálculos de:

- accounts;
- invoices;
- allocations;
- budgets;
- recurring;
- installments;
- reporting.

## Critério de conclusão

Alertas utilizam apenas informações já calculadas pelos módulos canônicos e não duplicam regras financeiras.

---

# Etapa 10 — Qualidade, segurança, observabilidade e release

## Objetivo

Consolidar os requisitos não funcionais e preparar o MVP para uso real.

> Testes, segurança e observabilidade devem ser introduzidos progressivamente desde as etapas anteriores. Esta etapa representa o gate final de hardening.

## Testes unitários

Cobrir:

- splits;
- parcelas;
- competência/vencimento;
- custo de vida;
- essencialidade;
- alocações;
- saldo livre;
- regras de fatura.

## Testes de integração

Usar PostgreSQL real.

Cobrir:

- receita altera saldo uma única vez;
- transferência não altera resultado;
- pagamento de fatura não duplica despesa;
- benefício respeita restrições;
- recorrência idempotente;
- prestações idempotentes.

## Contract/API tests

Cobrir:

- Zod/validação;
- ownership;
- filtros;
- paginação;
- códigos de erro;
- decimal;
- datas.

## E2E prioritários

1. salário + alocação;
2. crédito de benefício + compra;
3. compra no cartão + pagamento da fatura;
4. recorrência em débito automático + saldo reservado;
5. parcelamento simples;
6. parcelamento em dois cartões;
7. parcelamento atravessando o ano;
8. investimento via transferência/alocação;
9. planejado x realizado;
10. exportação.

## Suíte financial-invariants

Criar uma suíte específica de não regressão.

### Fatura

```text
purchase_on_credit_card + invoice_payment
expense_total == purchase_amount
```

### Transferência

```text
own_account_transfer
income_total unchanged
expense_total unchanged
```

### Parcelamento

```text
commitment_total = original purchase commitment
monthly_expense = installments recognized for period
never sum both
```

### Benefício

```text
benefit_credit increases income/account balance
benefit_purchase increases expense and decreases benefit balance
```

### Alocação

```text
allocation_only changes planning
account balance unchanged unless linked Transfer exists
```

## Segurança

Implementar/validar:

- JWT assinado pela API;
- token de curta duração;
- cookie `HttpOnly`, `Secure`, `SameSite` quando aplicável;
- não usar `localStorage` para JWT sensível;
- claims mínimas;
- owner-based authorization;
- CORS restritivo;
- CSRF quando aplicável;
- rate limiting;
- queries seguras;
- segredos fora do repositório;
- dados financeiros fora de logs desnecessários.

## Auditoria

Registrar alterações relevantes com:

- usuário;
- timestamp;
- entidade;
- valor anterior;
- valor novo;
- origem;
- correlation/request ID quando aplicável.

## Observabilidade

Logs estruturados com:

- timestamp;
- environment;
- correlation ID;
- módulo/use case;
- result/error;
- duração.

Métricas mínimas:

- latência da API;
- erros;
- queries críticas;
- jobs pendentes/falhos;
- retries;
- falhas de idempotência;
- tempo do dashboard;
- divergência de faturas;
- divergência de parcelamentos;
- divergência de splits.

## Deploy

Serviços mínimos:

```text
web
api
worker
postgres
```

Containerizados com Docker.

## CI/CD

Pipeline recomendado:

```text
pnpm lint
  ↓
pnpm typecheck
  ↓
pnpm test
  ↓
integration tests with PostgreSQL
  ↓
migration validation
  ↓
pnpm build
  ↓
security/dependency scan
  ↓
Playwright smoke/E2E
  ↓
deploy
```

## Backup

Documentar:

- backup periódico;
- retenção;
- cópia fora do host principal;
- criptografia;
- restore testado;
- `pg_dump`/restore ou equivalente.

## Critério de conclusão

Todos os requisitos não funcionais críticos e fluxos financeiros centrais possuem cobertura automatizada e operacional.

---

# 3. Matriz resumida de etapas

| Etapa | Entrega principal | Dependência |
|---|---|---|
| 0 | Fundação técnica | — |
| 1 | Identidade e cadastros | 0 |
| 2 | Ledger financeiro | 1 |
| 3 | Benefícios | 2 |
| 4 | Alocações, orçamento e metas | 2 |
| 5 | Cartões e faturas | 1, 2 |
| 6 | Recorrências e saldo reservado | 2, 5 quando cartão for usado |
| 7 | Parcelamentos | 2, 5 |
| 8 | Reporting e exportação | 2–7 |
| 9 | Alertas | 4–8 |
| 10 | Hardening e release | todas |

---

# 4. Gates recomendados

## Gate A — Fundação pronta

Após Etapa 1:

- ambiente reproduzível;
- autenticação;
- ownership;
- cadastros fundamentais.

## Gate B — Ledger confiável

Após Etapa 3:

- receita;
- despesa;
- transferência;
- benefício;
- invariantes fundamentais protegidos.

## Gate C — Planejamento financeiro funcional

Após Etapa 6:

- alocação;
- orçamento;
- metas;
- cartões/faturas;
- recorrências;
- saldo reservado/livre.

## Gate D — Compromissos futuros completos

Após Etapa 7:

- parcelamento simples;
- multi-cartão;
- multi-ano;
- timeline;
- idempotência.

## Gate E — MVP funcional

Após Etapa 8:

- dashboard mensal;
- reporting;
- planejado x realizado;
- compromissos futuros;
- exportação.

## Gate F — MVP pronto para uso

Após Etapa 10:

- suíte financial-invariants;
- E2E prioritários;
- segurança;
- auditoria;
- backup;
- CI/CD;
- observabilidade.

---

# 5. Definição de pronto do MVP

O MVP só pode ser considerado concluído quando:

- contas puderem ser cadastradas;
- fontes de receita puderem ser cadastradas;
- cartões e instrumentos puderem ser cadastrados;
- receitas puderem ser registradas;
- despesas tiverem categoria independente do instrumento;
- transferências não afetarem receita/despesa;
- pagamento de fatura não duplicar despesas;
- conta de benefício e créditos de benefício funcionarem;
- benefício puder ser gasto em categorias permitidas;
- regras simples de alocação funcionarem;
- recorrências fixas e variáveis funcionarem;
- despesas puderem ser marcadas como essenciais;
- despesas puderem ser marcadas como custo de vida;
- parcelamentos funcionarem;
- parcelamentos atravessarem anos;
- compromissos puderem usar mais de um cartão;
- valor total/restante e prestações restantes forem exibidos;
- saldo reservado e livre forem calculados;
- visão mensal consolidada estiver disponível;
- prestações futuras estiverem disponíveis;
- faturas por cartão estiverem disponíveis;
- planejado x realizado estiver disponível;
- exportação funcionar;
- os principais fluxos possuírem testes contra dupla contabilização.

---

# 6. Fora do escopo do MVP

Conforme a SPEC e a ARCHITECTURE, ficam para evolução posterior:

- Open Finance;
- importação automática de extratos;
- importação automática de faturas;
- reconciliação automática;
- sugestão automática de categoria;
- detecção automática de recorrências;
- OCR;
- alertas preditivos;
- simulações financeiras;
- cenários de renda;
- quitação antecipada;
- projeção patrimonial;
- consolidação de investimentos;
- compartilhamento familiar;
- regras automáticas avançadas de split;
- aplicativo mobile;
- microserviços sem necessidade comprovada.

---

# 7. Ordem recomendada para transformar em backlog

Para cada etapa, decompor os itens nesta ordem:

```text
1. Invariantes e regras de domínio
2. Entidades / Value Objects
3. Schema e migrations
4. Repositories
5. Application use cases
6. API contracts / Zod
7. Fastify routes
8. Queries / read models
9. Frontend
10. Unit tests
11. Integration tests
12. Contract tests
13. E2E
14. Financial invariant tests
```

Cada história deve referenciar explicitamente os `RF`, `RN`, `RNF` e `CA` correspondentes da SPEC.

Isso mantém rastreabilidade entre planejamento, implementação e critérios de aceite e reduz o risco de introduzir comportamento não respaldado pelas fontes de verdade.

---

# Etapa 11 — CRUD completo (edição e exclusão) dos cadastros e lançamentos

## Objetivo

O MVP (Etapas 0–10) entregou **Create/Read** para os lançamentos e **Create/Read/Update** para os cadastros. Esta etapa completa o **CRUD** — adicionando **edição (PATCH)** e **exclusão (DELETE)** onde faltam — para as entidades pedidas pelo usuário, preservando invariantes financeiros e trilha de auditoria.

## Escopo (8 entidades)

| Entidade | Situação anterior | Entrega desta etapa |
|---|---|---|
| Categorias | C/R/U | `DELETE /categories/:id` (arquivar) |
| Cartões | C/R/U | `DELETE /credit-cards/:id` (arquivar) |
| Receitas | C/R | `PATCH /transactions/:id` + `DELETE` (cancelar) |
| Despesas | C/R + estorno | `PATCH /transactions/:id` + `DELETE` (cancelar) |
| Transferências | C/R | `PATCH /transfers/:id` + `DELETE` (cancelar) |
| Alocação (regras + alocações) | C/R | `GET /:id` + `PATCH` + `DELETE` (regras e alocações) |
| Despesas Recorrentes | C/R/U | `DELETE /recurring-rules/:id` (desativar) |
| Prestações | C/R + ajuste | `DELETE /installment-plans/:id` + `DELETE /installments/:id` (cancelar) |

> "Lazer" foi removido do escopo (não é entidade — é destino de alocação `LEISURE` e categoria). "Contas", "Metas", "Orçamento", "Faturas" e "Instrumentos/Fontes" ficam fora desta etapa (já têm CRUD ou não foram pedidos).

## Decisão de semântica (validada com o usuário)

1. **Soft delete**: nenhum registro financeiro é removido fisicamente. Cadastros → `isActive = false` (arquivar); lançamentos → `status = CANCELLED` (cancelar). Preserva histórico, auditoria (RNF-004) e invariantes de não-duplicação.
2. **Edição completa**: `PATCH` permite alterar os campos econômicos (valor, datas, categoria, conta, instrumento, atributos), re-derivando efeitos derivados (alocações de receita, vínculo/`totalAmount` de fatura) de forma consistente e auditada.

## Regras de re-derivação (invariantes)

- **Receita** editada/cancelada → re-deriva (recria) alocações via `createAllocationsForIncome`; ao cancelar, remove as alocações derivadas para não desbalancear o resumo.
- **Despesa** com cartão de crédito editada/cancelada → re-resolve a fatura (`computeInvoiceDates`) e recomputa o total; `recomputeInvoiceTotal` passa a ignorar `CANCELLED`.
- **Transferência** de liquidação de fatura (`toAccountId = null`, DEC-024) é **bloqueada** para PATCH/DELETE (`TRANSFER_SETTLEMENT_LOCKED`); alterar `amount` de transação com splits é rejeitado (`TRANSACTION_SPLIT_AMOUNT_LOCKED`, RN-025); prestações `REALIZED` não são canceláveis (`INSTALLMENT_REALIZED_LOCKED`); estornos (`reversalOfId`) não são editáveis nem canceláveis.
- **Mapeamento de erros:** reordenado `httpStatusFor` para que códigos explícitos (ex.: `TRANSACTION_ALREADY_REVERSED` → 409) precedam os prefixos (ex.: `TRANSACTION_` → 422). `TRANSFER_SETTLEMENT_LOCKED`/`TRANSFER_TO_ACCOUNT_REQUIRED` mapeados explicitamente para 422.

## Critério de conclusão

- As 8 entidades possuem Create/Read/Update/Delete (soft) na API, com autorização owner-based e auditoria.
- `pnpm typecheck`, `pnpm lint` e `pnpm test` verdes, incluindo os novos testes de contrato/integração.
- Frontend expõe edição e exclusão nas abas correspondentes.
- HISTORY.md e DECISIONS.md atualizados.
