---
titulo: DEC-035 — Observabilidade: request-id via header nativo + logging estruturado + `/metrics` em processo
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-035) em 2026-12-20"
---

# DEC-035 — Observabilidade: request-id via header nativo + logging estruturado + `/metrics` em processo

## Contexto

O PLANNING §Etapa 10 exige logs estruturados com correlation id e métricas mínimas. A API já usava o pino (logger do Fastify), mas sem correlation id explícito nem métricas.

## Decisão

1. **Correlation id** — usar a opção nativa do Fastify `requestIdHeader: "x-request-id"` (sem dependência extra; `@fastify/request-id` não existe no registry). O Fastify lê o header de entrada, gera um UUID se ausente e o devolve em `request.id`.
2. **Logging estruturado** — plugin `apps/api/src/shared/plugins/observability.ts` com hook `onResponse` registrando `{ reqId, method, url, statusCode, durationMs, userId }` (userId só quando autenticado). Nenhum body/query/header é logado (proteção de dados financeiros — o path usa o padrão da rota, sem query string).
3. **Métricas** — registry em processo (sem `prom-client`) exposto em `GET /metrics` (texto Prometheus): `http_requests_total{method,route,status_class}`, `http_request_duration_ms_sum/_count` e `http_errors_total`. A rota `/metrics` é isenta de rate-limit (`config.rateLimit: false`).

## Justificativa

Entrega observabilidade mínima sem dependência nova; mantém o padrão "read model derivado" e evita vazamento de dados financeiros em logs.
