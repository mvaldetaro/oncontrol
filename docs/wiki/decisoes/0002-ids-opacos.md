---
titulo: DEC-002 — IDs opacos com tipos marcados
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-002) em 2026-12-20"
---

# DEC-002 — IDs opacos com tipos marcados

## Contexto

Evitar troca acidental de IDs entre entidades (ex.: `AccountId` vs `UserId`).

## Decisão

Tipos `string & { __brand: "X" }` e fábrica `newId<"UserId">()` usando `crypto.randomUUID()`. No banco, IDs são `text` (UUID).
