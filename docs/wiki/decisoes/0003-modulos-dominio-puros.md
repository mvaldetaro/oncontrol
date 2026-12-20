---
titulo: DEC-003 — Módulos de domínio puros, sem framework
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-003) em 2026-12-20"
---

# DEC-003 — Módulos de domínio puros, sem framework

## Contexto

ARCHITECTURE §1.1 exige que o domínio não dependa de Fastify/TanStack/Drizzle/PostgreSQL.

## Decisão

`packages/domain-types` contém apenas primitivas puras (Money, datas, IDs, erros, enums, eventos). Regras financeiras canônicas viverão na camada de aplicação da API; `packages/db` é infraestrutura sem regras de negócio.
