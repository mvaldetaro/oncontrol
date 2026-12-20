---
titulo: DEC-001 — Representação monetária: BigInt escala 4
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-001) em 2026-12-20"
---

# DEC-001 — Representação monetária: `BigInt` escala 4 (`NUMERIC(19,4)`)

## Contexto

A SPEC exige precisão decimal exata (RNF-001), sem ponto flutuante binário.

## Decisão

`Money` é um value object imutável que armazena `units: bigint` escalado por `10^4` (4 casas decimais), com moeda `BRL`. No PostgreSQL, campos monetários usam `NUMERIC(19,4)` (nunca `REAL`/`FLOAT`/`DOUBLE`). Conversões para `number` são proibidas em cálculos canônicos.

## Justificativa

Elimina erro de arredondamento; alinha persistência (Drizzle mapeia `numeric` → string) e domínio; permite splits/alocações com soma exata (resto distribuído).
