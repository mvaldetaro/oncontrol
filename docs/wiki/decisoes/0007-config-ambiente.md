---
titulo: DEC-007 — `packages/config` como config de ambiente (não duplica tooling)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-007) em 2026-12-20"
---

# DEC-007 — `packages/config` como config de ambiente (não duplica tooling)

## Contexto

ARCHITECTURE lista `packages/config` como "Configuração TS/ESLint compartilhável".

## Decisão

O tooling canônico (tsconfig/biome/eslint) vive na raiz (fonte única). `packages/config` concentra apenas a configuração de ambiente (Zod) e constantes compartilhadas entre api/worker, evitando duplicação.
