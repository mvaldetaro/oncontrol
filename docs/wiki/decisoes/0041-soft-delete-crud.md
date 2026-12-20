---
titulo: DEC-041 — Soft delete em todo o CRUD (arquivar/cancelar, nunca apagar)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-041) em 2026-12-20"
---

# DEC-041 — Soft delete em todo o CRUD (arquivar/cancelar, nunca apagar)

## Contexto (validado com o usuário)

O MVP (Etapas 0–10) entregou Create/Read para os lançamentos e Create/Read/Update para os cadastros. O usuário pediu "CRUD completo" para 8 entidades (Categorias, Cartões, Receitas, Despesas, Transferências, Alocação, Despesas Recorrentes, Prestações). A SPEC exige auditoria (RNF-004) e trilha histórica, e os invariantes financeiros (não duplicação de fatura/transferência/parcelamento) dependem de o ledger não ser apagado.

## Decisão

1. **Exclusão = soft delete.** Nenhum registro financeiro é removido fisicamente:
   - cadastros (categorias, cartões, regras de alocação, recorrências) → `isActive = false`;
   - lançamentos (receitas, despesas, transferências, prestações) → `status = CANCELLED`;
   - alocações avulsas (sem coluna de estado, e sem efeito de saldo — RN-021) → `DELETE` físico, com auditoria.
   - Todos os `DELETE` retornam `204` e são **idempotentes** (repetir não muda nada).
2. **Edição completa com re-derivação.** `PATCH` altera os campos econômicos e re-deriva os efeitos derivados de forma consistente:
   - receita editada → re-deriva alocações (`createAllocationsForIncome` idempotente);
   - despesa editada/cancelada com cartão de crédito → re-resolve a fatura (`computeInvoiceDates`) e recomputa o total; `recomputeInvoiceTotal` passa a ignorar `CANCELLED`;
   - receita cancelada → remove as alocações derivadas (`removeAllocationsForIncome`), para não desbalancear o resumo alocado × não alocado.
3. **Guards de integridade:** transferências de liquidação de fatura (`toAccountId = null`, DEC-024) são bloqueadas para PATCH/DELETE (`TRANSFER_SETTLEMENT_LOCKED`); alterar `amount` de transação com splits é rejeitado (`TRANSACTION_SPLIT_AMOUNT_LOCKED`, RN-025); prestações `REALIZED` não são canceláveis (`INSTALLMENT_REALIZED_LOCKED`); estornos (`reversalOfId`) não são editáveis nem canceláveis.
4. **Mapeamento de erros:** reordenado `httpStatusFor` para que códigos explícitos (ex.: `TRANSACTION_ALREADY_REVERSED` → 409) precedam os prefixos (ex.: `TRANSACTION_` → 422). `TRANSFER_SETTLEMENT_LOCKED`/`TRANSFER_TO_ACCOUNT_REQUIRED` mapeados explicitamente para 422.

## Justificativa

Preserva auditoria e invariantes de não-duplicação; a re-derivação mantém saldos, faturas e resumos consistentes após edição/cancelamento; os guards evitam estados financeiramente inválidos.
