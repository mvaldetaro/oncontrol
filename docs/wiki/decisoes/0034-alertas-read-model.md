---
titulo: DEC-034 — Alertas como read model sob demanda (`GET /alerts`), sem persistência/worker
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-034) em 2026-12-20"
---

# DEC-034 — Alertas como read model sob demanda (`GET /alerts`), sem persistência/worker

## Contexto

A SPEC §12 lista 7 alertas (AL-001..AL-007) e o PLANNING §Etapa 9 define o critério de conclusão: "Alertas utilizam apenas informações já calculadas pelos módulos canônicos e não duplicam regras financeiras". A ARCHITECTURE §2.1/§3.2.14 sugere um "Alerts Engine" no worker, mas a DEC-031 já estabeleceu o padrão de read models derivados (sem materialized views) para o reporting.

## Decisão (validada com o usuário)

1. **Read model sob demanda** — `GET /alerts?period=YYYY-MM` avalia as 7 condições em tempo real, reusando exclusivamente as agregações canônicas já existentes (`getAccountBalance`/`getReservedBalance`, `listInvoicesByCreditCard`+`listCreditCardsByUser`, `sumIncomeByPeriod`+`sumAllocatedByPeriod`, `listBudgetsByUser`+`sumExpensesByCategoryForPeriod`, `sumExpensesRealizedForAccount`, `listInstallmentsByUser`, `listRecurringRulesByUser`). **Sem** tabela nova, migration, worker ou ciclo de vida ack/resolve (fica pós-MVP).
2. **Única agregação nova** — `sumExpensesByRecurringRuleForPeriod` (despesas realizadas agrupadas por regra recorrente), necessária para o AL-007 (aumento de custo recorrente). É a única função de persistência adicionada.
3. **Limiares fixos com severidade derivada (AL-004)** — orçamento com `realizado ≥ 80%` do planejado → `WARNING`; `≥ 100%` → `CRITICAL`. Configuração por usuário fica pós-MVP.
4. **Referência do AL-002** — "fatura acima do planejado" = fatura aberta (não `PAID`/`CANCELLED`) com `totalAmount` acima do `limitAmount` do cartão (limite definido).
5. **Regras puras no domínio** — `budgetConsumptionSeverity`, `benefitProjectionRunsOut`, `isRecurringCostIncrease` e `daysUntilBenefitCreditDay` em `packages/domain-types/src/alerts.ts` (funções puras e testáveis), mantendo o padrão "domínio computa → API orquestra".
6. **Defaults fixos de sensibilidade** — AL-006 "próximos meses" = janela de 2 meses (`competenceDiff ≤ 2`); AL-007 "crescimento relevante" = aumento > 20% sobre o mês anterior.

## Justificativa

Atende o critério de conclusão (não duplica regras, reusa o que já é canônico); mantém o MVP enxuto (sem job, sem tabela, sem settings) e consistente com a DEC-031; os alertas permanecem reconstruíveis a partir do ledger transacional. As regras novas de sensibilidade/threshold são próprias da camada de alerta (não são regras financeiras canônicas), portanto não violam a separação.

## Impacto/pendência

Sem histórico de alertas e sem ack/resolve no MVP; a configuração por usuário de limiares e a materialização via worker (se o volume exigir) são evoluções futuras, coerentes com o padrão adotado nas etapas anteriores.
