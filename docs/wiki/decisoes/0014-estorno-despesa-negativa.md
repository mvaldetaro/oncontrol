---
titulo: DEC-014 — Estorno como despesa negativa vinculada (`reversalOfId`), nunca como receita
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-014) em 2026-12-20"
---

# DEC-014 — Estorno como despesa negativa vinculada (`reversalOfId`), nunca como receita

## Contexto

RN-026 exige que estornos sejam vinculados ao lançamento original e não sejam tratados como receita independente.

## Decisão

`POST /expenses/:id/reverse` cria uma nova `Transaction` com `nature = EXPENSE`, `amount = -original.amount` (negativo) e `reversalOfId = original.id` (coluna nova, self-FK). Splits do original são copiados com valores negados. O original permanece `REALIZED` (preserva trilha). Estorno duplo é bloqueado (`TRANSACTION_ALREADY_REVERSED`, 409).

## Justificativa

O total de despesas é reduzido pela soma (original + negativo), sem criar receita; preserva auditabilidade.
