---
titulo: DEC-009 — Repositórios de persistência em `packages/db/src/repositories`
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-009) em 2026-12-20"
---

# DEC-009 — Repositórios de persistência em `packages/db/src/repositories`

## Contexto

ARCHITECTURE §1 coloca `repositories/` sob `packages/db`. Era preciso definir se os adapters de persistência retornam linhas Drizzle ou entidades de domínio.

## Decisão

Repositórios vivem em `packages/db/src/repositories/*`, recebem o cliente `Db` (Drizzle) por parâmetro e retornam entidades puras de `@oncontrol/domain-types` (mapeando `numeric` → `Money.fromDecimal`, IDs → `asId`). `packages/db` passa a depender de `@oncontrol/domain-types` (workspace). Não contêm regra de negócio.

## Justificativa

Mantém `packages/db` como infraestrutura pura e concentra o mapeamento row→entidade num único lugar; a autorização owner-based usa o padrão `findByIdForUser(db, userId, id)` (retorna `null` para recurso de outro usuário, indistinguível de inexistente — 404).
