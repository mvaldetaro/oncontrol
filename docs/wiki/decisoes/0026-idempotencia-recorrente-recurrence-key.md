---
titulo: DEC-026 — Idempotência da geração recorrente via `recurrence_key` + índice único parcial (migration `0005`)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-026) em 2026-12-20"
---

# DEC-026 — Idempotência da geração recorrente via `recurrence_key` + índice único parcial (migration `0005`)

## Contexto

RNF-010 exige que a geração de recorrências seja idempotente — reexecutar o job não pode criar ocorrências duplicadas. A ARCHITECTURE §6.5 sugere chave de idempotência `(rule_id, competence_period)`, mas frequências `DAILY`/`WEEKLY` podem produzir mais de uma ocorrência por competência.

## Decisão

Adicionar a coluna `transactions.recurrence_key` (text, anulável) e um **índice único parcial** `(recurring_rule_id, recurrence_key) WHERE recurring_rule_id IS NOT NULL AND recurrence_key IS NOT NULL`. Para `MONTHLY`, `recurrence_key` é a competência `YYYY-MM`. A inserção usa `INSERT ... ON CONFLICT DO NOTHING` (Drizzle `onConflictDoNothing`), de modo que reexecuções e execuções concorrentes são absorvidas pelo índice — a última linha de defesa fica no banco (ARCHITECTURE §14.3).

## Justificativa

Generaliza a chave para além de competência (permite chave por data no futuro para `DAILY`/`WEEKLY`), mantém a idempotência no nível de banco e evita check-then-insert com corrida.
