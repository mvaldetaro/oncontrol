---
titulo: DEC-010 — Campos específicos de conta de benefício (migration `0001`)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-010) em 2026-12-20"
---

# DEC-010 — Campos específicos de conta de benefício (migration `0001`)

## Contexto

RF-002 exige nome do benefício, fonte pagadora, categorias permitidas, data típica de crédito e expiração do saldo. O schema da Etapa 0 tinha apenas `isRestricted` + `account_category_restrictions`.

## Decisão

Adicionar à tabela `accounts` três colunas opcionais usadas somente quando `type = BENEFIT`: `benefit_paying_source` (text), `benefit_credit_day` (integer 1–31) e `benefit_expires_at` (date). Categorias permitidas continuam na tabela `account_category_restrictions`.
