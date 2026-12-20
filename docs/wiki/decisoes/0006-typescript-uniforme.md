---
titulo: DEC-006 — TypeScript 5.9 em todo o monorepo (web incluído)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-006) em 2026-12-20"
---

# DEC-006 — TypeScript 5.9 em todo o monorepo (web incluído)

## Contexto

O template do TanStack Start gerou `typescript ^6.0.2`, mas o restante do monorepo usa 5.9.

## Decisão

Manter TypeScript 5.9.3 uniforme (a stack do web não requer TS 6 em runtime; o `tsr generate`/Vite transpilam independentemente).
