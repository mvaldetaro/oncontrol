---
titulo: DEC-004 — Drizzle com `AnyPgColumn` em referências cíclicas/forward
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-004) em 2026-12-20"
---

# DEC-004 — Drizzle com `AnyPgColumn` em referências cíclicas/forward

## Contexto

Schema com referências cruzadas (transactions ↔ installments) e self-reference (categories.parentId) causava erros de inferência circular no TypeScript.

## Decisão

Anotar callbacks de `references()` que apontam para frente/para si com tipo de retorno `(): AnyPgColumn =>`.
