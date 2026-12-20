---
titulo: DEC-025 — Resolução de fatura por ciclo de fechamento (`computeInvoiceDates`)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-025) em 2026-12-20"
---

# DEC-025 — Resolução de fatura por ciclo de fechamento (`computeInvoiceDates`)

## Contexto

RF-027 exige agrupar despesas de cartão em faturas conforme as regras de fechamento/vencimento do cartão (`closingDay`/`dueDay`). Era preciso definir uma regra determinística, pura e testável para o período, o fechamento e o vencimento de cada fatura.

## Decisão

Função pura `computeInvoiceDates({ closingDay, dueDay, purchaseDate })` em `packages/domain-types/src/invoices.ts`, com a convenção:

- compra em dia estritamente anterior ao `closingDay` fecha no próprio mês;
- compra em dia igual ou posterior ao `closingDay` fecha no mês seguinte;
- `period` = competência (YYYY-MM) do mês de fechamento — garante unicidade pela constraint `credit_card_invoices (credit_card_id, period)`;
- `dueDate` = `dueDay` do mês seguinte ao fechamento;
- dias inexistentes (ex.: fechamento dia 31 em mês de 30 dias) são limitados ao último dia do mês.

## Justificativa

Mantém a regra no domínio (pura e testável, sem framework); permite que a API resolva/abra faturas de forma idempotente — a fatura de um período é criada uma única vez e reutilizada nas compras seguintes, com o `totalAmount` recomputado como a soma das transações vinculadas (compras + estornos negativos).
