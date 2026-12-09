import type { DomainError } from "@oncontrol/domain-types";

/**
 * Mapeia códigos de erro de domínio para códigos de status HTTP estáveis.
 * Códigos não mapeados assumem `400 Bad Request`.
 */

const STATUS_BY_CODE: Record<string, number> = {
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  CONFLICT: 409,
  MONEY_INVALID: 400,
  DATE_INVALID: 400,
  MONEY_DIVISION: 400,
  MONEY_ALLOCATION: 400,
  MONEY_CURRENCY_MISMATCH: 400,
  TRANSACTION_ALREADY_REVERSED: 409,
  TRANSFER_SETTLEMENT_LOCKED: 422,
  TRANSFER_TO_ACCOUNT_REQUIRED: 422,
};

export function httpStatusFor(error: DomainError): number {
  const explicit = STATUS_BY_CODE[error.code];
  if (explicit !== undefined) {
    return explicit;
  }
  if (
    error.code.startsWith("ALLOCATION_") ||
    error.code.startsWith("BENEFIT_") ||
    error.code.startsWith("BUDGET_") ||
    error.code.startsWith("GOAL_") ||
    error.code.startsWith("INSTALLMENT_") ||
    error.code.startsWith("INVOICE_") ||
    error.code.startsWith("RECURRING_") ||
    error.code.startsWith("SPLIT_") ||
    error.code.startsWith("TRANSACTION_")
  ) {
    return 422;
  }
  return 400;
}
