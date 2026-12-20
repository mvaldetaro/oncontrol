---
titulo: DEC-036 — Segurança: rate-limit global, cookie `Secure` em produção e CSRF via `SameSite=Lax`
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-036) em 2026-12-20"
---

# DEC-036 — Segurança: rate-limit global, cookie `Secure` em produção e CSRF via `SameSite=Lax`

## Contexto

O PLANNING §Etapa 10 lista rate limiting, cookie `HttpOnly`/`Secure`/`SameSite` e CSRF "quando aplicável". A Etapa 1 já usava cookie `HttpOnly`/`SameSite=Lax` (DEC-011).

## Decisão

1. **Rate limiting** — `@fastify/rate-limit` global (`max`/`timeWindow` via `RATE_LIMIT_MAX`/`RATE_LIMIT_TIME_WINDOW`), `keyGenerator` por IP com fallback. O `TEST_ENV` usa limite alto (10000) para não interferir na suíte; um teste dedicado (`rate-limit.test.ts`) exercita o 429.
2. **Cookie `Secure`** — `secure: env.NODE_ENV === "production"` no `setSessionCookie` (HTTP local/testes permanecem sem o flag).
3. **CSRF** — mantido via `SameSite=Lax` (o navegador não envia o cookie em POST cross-site). Sem token CSRF dedicado — "quando aplicável" é atendido pelo `SameSite=Lax`.
4. **Error handler** — passou a respeitar o `statusCode` carregado por erros do Fastify/plugins (429 do rate-limit, 404 de rota inexistente), em vez de assumir 500.

## Justificativa

Endurece a API sem dependências novas além do rate-limit; preserva o fluxo de sessão já existente.
