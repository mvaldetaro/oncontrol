---
titulo: DEC-027 — Geração automática restrita a `MONTHLY` nesta etapa
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-027) em 2026-12-20"
---

# DEC-027 — Geração automática restrita a `MONTHLY` nesta etapa

## Contexto

O enum `RecurringFrequency` possui 5 valores, mas os critérios de aceite da Etapa 6 (CA-006, CA-007) são contas mensais (débito automático, energia). A ARCHITECTURE pede simplicidade ("Nenhuma funcionalidade além do que foi pedido").

## Decisão

`computeRecurringOccurrences` (domínio) materializa ocorrências apenas para `frequency === "MONTHLY"`; para as demais frequências retorna lista vazia. As regras de outras frequências são **persistidas** (CRUD completo), mas a materialização automática fica para etapa futura. O worker filtra `MONTHLY` e a janela padrão é a competência atual + a seguinte.

## Justificativa

Cobre integralmente os cenários de "saldo reservado" (contas mensais) sem especular intervalos de `DAILY`/`WEEKLY`/`QUARTERLY`/`YEARLY` que não possuem aceite nesta etapa.
