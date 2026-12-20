---
titulo: DEC-015 — Saldo de conta derivado (não armazenado)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-015) em 2026-12-20"
---

# DEC-015 — Saldo de conta derivado (não armazenado)

## Contexto

SPEC RF-001 lista "Saldo atual", mas o schema `accounts` só tem `initialBalance`. A SPEC §9.10 define `saldo = saldo atual - obrigações reservadas`; o saldo "atual" deve refletir o ledger.

## Decisão

O saldo é calculado, nunca persistido mutável, como `inicial + receitas realizadas - despesas realizadas + transferências recebidas - transferências enviadas (valor + taxa)`. A taxa da transferência é deduzida da conta de origem e não entra como despesa. Exposto em `GET /accounts/:id/balance`.

## Justificativa

Evita divergência entre saldo armazenado e ledger; mantém precisão decimal exata (somas `NUMERIC` via SQL `sum(...)::text` → `Money.fromDecimal`).
