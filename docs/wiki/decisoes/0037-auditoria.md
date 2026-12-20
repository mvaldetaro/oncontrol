---
titulo: DEC-037 — Auditoria (RNF-004): helper `insertAuditLog` + `auditMutation` nas mutações
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-037) em 2026-12-20"
---

# DEC-037 — Auditoria (RNF-004): helper `insertAuditLog` + `auditMutation` nas mutações

## Contexto

A tabela `audit_logs` já existia (Etapa 0) e era usada apenas no ajuste de prestação (Etapa 7). O PLANNING §Etapa 10 exige auditoria de "alterações relevantes" com usuário/timestamp/entidade/valor anterior/novo/origem/request id.

## Decisão

Repositório `packages/db/src/repositories/audit-logs.ts` (`insertAuditLog`/`listAuditLogsByUser`) + helper `apps/api/src/shared/audit.ts` (`auditMutation`, que preenche `userId` do JWT, `requestId` do Fastify e `origin: "api"`). Wiring nas mutações de transações (CREATE/REVERSE), transferências, faturas (SETTLE com previous/new), parcelamentos, recorrências, alocação, orçamento, metas e cadastros. `previousValue`/`newValue` serializados em JSON; `previousValue` é registrado nos fluxos que já leem o estado anterior (fatura, prestação).

## Justificativa

Trilha de auditoria uniforme e mínima, sem duplicar regras; reutiliza o padrão da Etapa 7.
