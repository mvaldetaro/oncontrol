---
titulo: DEC-011 — Transporte de autenticação: cookie HttpOnly + CORS credenciado
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-011) em 2026-12-20"
---

# DEC-011 — Transporte de autenticação: cookie HttpOnly + CORS credenciado

## Contexto

Web (3001) e API (3000) são processos distintos; o JWT já é registrado via `@fastify/jwt` + cookie na Etapa 0.

## Decisão

JWT curto (15m) em cookie `HttpOnly`, `sameSite: "lax"` (localhost:3000 e :3001 são same-site, portas distintas), sem assinatura de cookie (o JWT já é assinado). Habilitar `@fastify/cors` com `origin: WEB_ORIGIN` e `credentials: true` para o cliente web. Autorização owner-based resolvida por `request.user.sub` (userId) em toda rota de recurso.
