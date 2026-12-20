---
titulo: DEC-022 — `allocations.source_transaction_id` anulável + CHECK de origem (migration `0003`)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-022) em 2026-12-20"
---

# DEC-022 — `allocations.source_transaction_id` anulável + CHECK de origem (migration `0003`)

## Contexto

O schema da Etapa 0 exigia `source_transaction_id NOT NULL` (a receita que financiou a alocação), mas RN-022/CA-012/RF-033 preveem alocações vinculadas a transferência (aporte em investimento/reserva) sem uma receita específica associada.

## Decisão

Tornar `source_transaction_id` anulável e adicionar `CHECK (source_transaction_id IS NOT NULL OR transfer_id IS NOT NULL)` — uma alocação precisa de ao menos uma origem: uma receita (`sourceTransactionId`) ou uma transferência real (`transferId`). Ambas podem coexistir (receita financiou e transferência moveu).

## Justificativa

Modela "alocação puramente orçamentária" (fonte = receita) versus "alocação vinculada a transferência" (RN-022) sem alterar as demais tabelas; o CHECK protege contra alocações sem origem.
