---
titulo: DEC-005 — Stack web: TanStack Start atual (Vite 8 + Nitro 3 beta + Tailwind v4 + React 19.2)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-005) em 2026-12-20"
---

# DEC-005 — Stack web: TanStack Start atual (Vite 8 + Nitro 3 beta + Tailwind v4 + React 19.2)

## Contexto

A ARCHITECTURE menciona "TanStack Start + React" e "Tailwind CSS + shadcn/ui", sem versões.

## Decisão

Usar o template oficial atual do TanStack Start (scaffold via `@tanstack/create-start`), que usa Vite 8, Nitro 3 (beta), Tailwind CSS v4 e React 19.2, com entry points auto-gerados (sem `client.tsx`/`server.ts` manuais) e `routeTree.gen.ts` gerado por `tsr generate`.

## Justificativa

Estrutura atual e oficial do framework; evita patterns legados.

## Impacto/pendência

Diverge do "Tailwind v3 + shadcn/ui". O shadcn/ui será reconciliado na Etapa 1 (suporta Tailwind v4). Nitro 3 está em beta — reavaliar na Etapa 10 (hardening/deploy).
