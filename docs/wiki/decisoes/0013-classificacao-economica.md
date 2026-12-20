---
titulo: DEC-013 — Classificação econômica com `categoryId` único (hierarquia via `parentId`)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-013) em 2026-12-20"
---

# DEC-013 — Classificação econômica com `categoryId` único (hierarquia via `parentId`)

## Contexto

A SPEC RF-008 menciona "Categoria" e "Subcategoria opcional", mas o modelo de dados canônico (SPEC §8) define apenas `categoryId` em `Transaction`, e `Category` já possui hierarquia (`parentId`). O contrato `createExpenseSchema` criado na Etapa 0 tinha um `subcategoryId` redundante.

## Decisão

A transação referencia uma única `categoryId`, que pode ser uma categoria raiz ou uma subcategoria (a hierarquia é representada por `parentId` na própria categoria). O `subcategoryId` foi removido do contrato. Splits de categoria referenciam `categoryId` da mesma forma.

## Justificativa

Alinha contrato, entidade e SPEC §8; evita ambiguidade entre "categoria" e "subcategoria" quando a hierarquia já resolve a relação.
