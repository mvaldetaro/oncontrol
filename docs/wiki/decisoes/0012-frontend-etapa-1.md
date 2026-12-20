---
titulo: DEC-012 — Frontend da Etapa 1: `fetch` + estado local, sem TanStack Query/shadcn/ui
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-012) em 2026-12-20"
---

# DEC-012 — Frontend da Etapa 1: `fetch` + estado local, sem TanStack Query/shadcn/ui

## Contexto

A ARCHITECTURE cita TanStack Query e shadcn/ui; o DESIGN.md define os tokens visuais. A Etapa 1 exige apenas cadastros (CRUD de baixa frequência) e autenticação.

## Decisão

Frontend com `fetch` + `credentials:"include"` e estado local (`useState`/`useEffect`), sem TanStack Query nem shadcn/ui. Tokens de cor/fonte do DESIGN.md aplicados via `@theme` do Tailwind v4 (sem arquivo de tema extra). Cookie `HttpOnly` transportado pelo navegador (não acessível ao JS).

## Justificativa

Evita o setup de SSR + QueryClient (dehydrate/hydrate) e a instalação do shadcn/ui sem necessidade no CRUD de cadastros. Reavaliar TanStack Query na Etapa 8 (reporting/dashboard) quando server-state e cache se tornarem relevantes.
