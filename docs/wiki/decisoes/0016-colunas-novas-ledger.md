---
titulo: DEC-016 — Colunas novas do ledger (migration `0002`)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-016) em 2026-12-20"
---

# DEC-016 — Colunas novas do ledger (migration `0002`)

## Contexto

A Etapa 2 exige tags, observações e vínculo de estorno em transações, e descrição em transferências — campos ausentes no schema da Etapa 0.

## Decisão

Migration `0002_lucky_toad` adiciona `transactions.tags text[] NOT NULL DEFAULT ARRAY[]::text[]`, `transactions.notes text`, `transactions.reversal_of_id text` (FK self → `transactions.id`), e `transfers.description text`.
