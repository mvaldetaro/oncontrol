---
titulo: DEC-018 — Build de produção dos apps com `tsup` (bundle ESM)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-018) em 2026-12-20"
---

# DEC-018 — Build de produção dos apps com `tsup` (bundle ESM)

## Contexto

`api`/`worker` rodavam em produção via `tsx` (transpilação em runtime) e os pacotes do workspace (`@oncontrol/*`) exportam fonte `.ts` diretamente (`main`/`exports` → `./src/index.ts`). Um `tsc` simples não resolve os imports `.ts` dos workspace packages em runtime.

## Decisão

Build de produção com `tsup` (esbuild), gerando `apps/{api,worker}/dist/index.js` (ESM, target `node22`). O bundle empacota o código do app, os workspace packages (`noExternal: [/@oncontrol\//]`) e as bibliotecas puras (`zod`, `drizzle-orm`, `postgres`). O stack do Fastify (`fastify`, `@fastify/*`, `fastify-plugin`) permanece **externo** (são dependências diretas do app, resolvidas pelo `node_modules`). `start` vira `node dist/index.js`; `dev` continua com `tsx watch`.

## Justificativa

Elimina transpilação em runtime e o `tsx` no container; resolve a resolução de fonte `.ts` dos workspace packages (bundled); mantém o Fastify externo para evitar os pitfalls conhecidos de bundlar o sistema de plugins do Fastify. `zod`/`drizzle-orm`/`postgres` são empacotados porque o pnpm não hoisteia dependências transitivas para `apps/*/node_modules`.
