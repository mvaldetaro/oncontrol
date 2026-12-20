---
titulo: DEC-017 — Frontend da Etapa 2: categoria e instrumento únicos; splits só na API
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-017) em 2026-12-20"
---

# DEC-017 — Frontend da Etapa 2: categoria e instrumento únicos; splits só na API

## Contexto

RF-009/RF-010 exigem splits, mas um editor dinâmico de splits aumenta muito a complexidade da UI.

## Decisão

O frontend registra despesas com uma única categoria e um único instrumento (caso mais comum). Splits são totalmente suportados e testados na API/domínio (integração). A UI de splits fica como pendência para a Etapa 8 (reporting/movimentações) ou etapa futura.

## Justificativa

Mantém a UI enxuta (Simplicidade) sem reduzir a capacidade do backend canônico.
