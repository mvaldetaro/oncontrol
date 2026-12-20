---
titulo: DEC-032 — Filtros RF-036 completos e helper compartilhado `buildTransactionFilters`
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-032) em 2026-12-20"
---

# DEC-032 — Filtros RF-036 completos e helper compartilhado `buildTransactionFilters`

## Contexto

A SPEC RF-036 lista 13 dimensões de filtro; o `transactionFilterSchema` da Etapa 2 cobria ~9. Faltavam cartão, planejamento, recorrência e parcelamento.

## Decisão

Adicionar ao schema e ao `TransactionFilters`:

- `creditCardId` — subquery em `payment_instruments` (`creditCardId = ?`) aplicada via `inArray` sobre `transactions.paymentInstrumentId` (filtra o instrumento principal; splits de pagamento por cartão seguem adiados, coerente com DEC-017/DEC-020);
- `isPlanned` — coluna direta;
- `recurring`/`installment` — booleanos que filtram pela **presença** do vínculo (`recurringRuleId`/`installmentId` IS [NOT] NULL), não por id específico.

O mapeamento query→filtros foi extraído para `apps/api/src/shared/transaction-filters.ts` (`buildTransactionFilters`) para reuso entre `GET /transactions` e `GET /export/transactions` (sem duplicação — diretriz do AGENTS.md).

## Justificativa

Completa o RF-036 com o mínimo de mudanças no repositório; a subquery por cartão mantém o filtro no nível SQL (indexável) em vez de trazer todos os instrumentos para a memória.
