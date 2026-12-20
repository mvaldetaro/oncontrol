---
titulo: DEC-033 — Exportação CSV/JSON em `GET /export/transactions`
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-033) em 2026-12-20"
---

# DEC-033 — Exportação CSV/JSON em `GET /export/transactions`

## Contexto

RF-042/RNF-007 exigem exportação em formato aberto (CSV e/ou JSON).

## Decisão

Endpoint `GET /export/transactions?format=csv|json&...filtros` que reusa os filtros RF-036 (`transactionFilterSchema`) e retorna:

- `json` — array de DTOs de transação (com splits);
- `csv` — linhas planas (snake_case), com `tags` unidas por `|` e escaping de células (aspas duplas para vírgula/aspas/quebra de linha).

O limite interno da listagem é elevado (100000) para a exportação, e o CSV é servido com `Content-Disposition: attachment`. A importação assistida de histórico permanece fora do MVP (SPEC §RF-043).

## Justificativa

Entrega a exportação com um único endpoint, sem nova dependência de biblioteca CSV; mantém a semântica monetária (valores em decimal string, nunca `number`).
