---
titulo: DEC-023 — Alocações derivadas síncronas e idempotentes no registro de receita
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-023) em 2026-12-20"
---

# DEC-023 — Alocações derivadas síncronas e idempotentes no registro de receita

## Contexto

CA-001 exige que o salário dispare as regras de alocação; ARCHITECTURE §6.1 permite alocações derivadas síncronas "desde que não sejam duplicadas".

## Decisão

`POST /incomes` calcula as regras aplicáveis (predicado puro `isAllocationRuleApplicable`) e persiste as alocações via `createAllocationsForIncome`, que **remove as alocações anteriores daquela receita e insere as novas em uma única transação** (idempotente). A alocação não altera saldo (RN-021), então a consistência de saldo da receita não depende das alocações.

## Justificativa

Mantém o registro da receita e seus efeitos de saldo atômicos (via `createTransaction`) e trata as alocações derivadas como efeito secundário idempotente, sem duplicação em reexecuções.
