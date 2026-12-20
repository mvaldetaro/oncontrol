---
titulo: DEC-031 — Reporting como read models derivados, com visões `competence` e `cash`
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-031) em 2026-12-20"
---

# DEC-031 — Reporting como read models derivados, com visões `competence` e `cash`

## Contexto

A SPEC §RN-018 exige distinguir a leitura econômica (competência) da leitura de caixa; a ARCHITECTURE §4.3 permite começar com consultas indexadas sobre o ledger (sem materialized views no MVP). O PLANNING §Etapa 8 lista os indicadores canônicos.

## Decisão

O módulo `reporting` calcula os indicadores em tempo real com agregações SQL (`coalesce(sum(...))::text` → `Money`), sem tabela de agregados materializada. A visão é selecionada pelo parâmetro `view`:

- `competence` filtra por `competenceDate` (coluna `text YYYY-MM`, `eq`);
- `cash` filtra por `transactionDate` (coluna `date`, intervalo `[YYYY-MM-01, próximo mês)` via `gte`/`lt`), aproveitando o índice `transactions_user_date_idx`.

Semântica do dashboard: `receita prevista`/`despesa prevista` = `status != CANCELLED`; `sobra projetada = prevista − prevista`; `sobra realizada = receita realizada − despesas de consumo`; `taxa de alocação = alocações (GOAL/INVESTMENT/RESERVE) / receita realizada`. Exclusões obrigatórias preservadas (faturas e transferências próprias não são despesas por natureza — a tabela `transactions` só contém INCOME/EXPENSE; liquidação de fatura vive em `transfers`).

## Justificativa

Fonte de verdade segue o ledger transacional (agregados reconstruíveis); evita dupla contabilização por construção; atende RNF-009 (consultas indexadas, sem varrer o histórico além do período).
