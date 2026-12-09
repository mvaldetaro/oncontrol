import type { Transaction, TransactionId, TransactionSplit } from "@oncontrol/domain-types";

/**
 * Serialização compartilhada de transações (DTO de resposta da API).
 *
 * Centraliza a conversão `Transaction`/`TransactionSplit` → DTO para reuso entre
 * os módulos de transações e de faturas sem duplicar o mapeamento.
 */

export function toSplitDto(split: TransactionSplit) {
  return {
    id: split.id,
    splitType: split.splitType,
    categoryId: split.categoryId,
    paymentInstrumentId: split.paymentInstrumentId,
    amount: split.amount.toDecimal(),
  };
}

export function toTransactionDto(tx: Transaction, splits: TransactionSplit[] = []) {
  return {
    id: tx.id,
    nature: tx.nature,
    description: tx.description,
    amount: tx.amount.toDecimal(),
    transactionDate: tx.transactionDate,
    competenceDate: tx.competenceDate,
    dueDate: tx.dueDate,
    settledAt: tx.settledAt,
    status: tx.status,
    accountId: tx.accountId,
    incomeSourceId: tx.incomeSourceId,
    paymentInstrumentId: tx.paymentInstrumentId,
    categoryId: tx.categoryId,
    invoiceId: tx.invoiceId,
    isEssential: tx.isEssential,
    isCostOfLiving: tx.isCostOfLiving,
    isPlanned: tx.isPlanned,
    tags: tx.tags,
    notes: tx.notes,
    reversalOfId: tx.reversalOfId,
    splits: splits.map(toSplitDto),
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
  };
}

export function groupSplitsByTransaction(
  splits: TransactionSplit[],
): Map<TransactionId, TransactionSplit[]> {
  const map = new Map<TransactionId, TransactionSplit[]>();
  for (const split of splits) {
    const existing = map.get(split.transactionId) ?? [];
    existing.push(split);
    map.set(split.transactionId, existing);
  }
  return map;
}
