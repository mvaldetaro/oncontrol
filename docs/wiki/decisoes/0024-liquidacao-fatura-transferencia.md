---
titulo: DEC-024 — Liquidação de fatura como transferência de saída sem conta de destino (`to_account_id` anulável)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-024) em 2026-12-20"
---

# DEC-024 — Liquidação de fatura como transferência de saída sem conta de destino (`to_account_id` anulável)

## Contexto

RF-029/RN-002/CA-005 exigem que o pagamento da fatura reduza a conta corrente sem gerar nova despesa. O `getAccountBalance` (DEC-015) calcula o saldo como `inicial + receitas - despesas + transferências recebidas - transferências enviadas`; logo, a liquidação precisa aparecer como uma saída para reduzir o saldo. Porém `transfers.to_account_id` era `NOT NULL`, e o pagamento de fatura não tem conta de destino — o dinheiro liquida a obrigação do cartão, não vai para outra conta.

## Decisão

Tornar `transfers.to_account_id` anulável (migration `0004_clammy_naoko`) e modelar a liquidação como uma `Transfer` de saída com `toAccountId = null`, referenciada por `credit_card_invoices.settled_by_transfer_id`. A `Transfer` de liquidação é criada atomicamente com a marcação da fatura como `PAID` (`settleInvoice` usa `db.transaction`, RNF-002). O endpoint `POST /transfers` (transferência manual) continua exigindo contas de origem e destino distintas — `toAccountId` nulo só ocorre em liquidações.

## Justificativa

Reutiliza o ledger de transferências (e, portanto, o cálculo de saldo existente) sem duplicar regras; a saída reduz a conta corrente na visão de caixa sem criar despesa econômica (RN-002), e a distinção "transferência manual vs liquidação" fica explícita pelo `settled_by_transfer_id`.
