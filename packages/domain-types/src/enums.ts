/**
 * Enumerations e constantes do domínio financeiro.
 *
 * O padrão usado aqui (`as const` + união derivada) garante um único ponto de
 * verdade para valores e tipos, sem dependência de framework.
 */

// ---------------------------------------------------------------------------
// Natureza financeira (SPEC §1.1)
// ---------------------------------------------------------------------------

export const TransactionNature = {
  INCOME: "INCOME",
  EXPENSE: "EXPENSE",
  TRANSFER: "TRANSFER",
  ALLOCATION: "ALLOCATION",
} as const;
export type TransactionNature = (typeof TransactionNature)[keyof typeof TransactionNature];
export const TRANSACTION_NATURES = Object.values(TransactionNature) as readonly TransactionNature[];

// ---------------------------------------------------------------------------
// Estados (SPEC §RF-034)
// ---------------------------------------------------------------------------

export const TransactionStatus = {
  PLANNED: "PLANNED",
  CONFIRMED: "CONFIRMED",
  REALIZED: "REALIZED",
  CANCELLED: "CANCELLED",
} as const;
export type TransactionStatus = (typeof TransactionStatus)[keyof typeof TransactionStatus];
export const TRANSACTION_STATUSES = Object.values(
  TransactionStatus,
) as readonly TransactionStatus[];

// ---------------------------------------------------------------------------
// Tipos de conta (SPEC §RF-001)
// ---------------------------------------------------------------------------

export const AccountType = {
  CHECKING: "CHECKING",
  SAVINGS: "SAVINGS",
  CASH: "CASH",
  BENEFIT: "BENEFIT",
  INVESTMENT: "INVESTMENT",
  OTHER: "OTHER",
} as const;
export type AccountType = (typeof AccountType)[keyof typeof AccountType];
export const ACCOUNT_TYPES = Object.values(AccountType) as readonly AccountType[];

// ---------------------------------------------------------------------------
// Tipos de instrumento de pagamento (SPEC §RF-005)
// ---------------------------------------------------------------------------

export const PaymentInstrumentType = {
  PIX: "PIX",
  DEBIT: "DEBIT",
  AUTOMATIC_DEBIT: "AUTOMATIC_DEBIT",
  CASH: "CASH",
  BOLETO: "BOLETO",
  CREDIT_CARD: "CREDIT_CARD",
  BENEFIT_CARD: "BENEFIT_CARD",
} as const;
export type PaymentInstrumentType =
  (typeof PaymentInstrumentType)[keyof typeof PaymentInstrumentType];
export const PAYMENT_INSTRUMENT_TYPES = Object.values(
  PaymentInstrumentType,
) as readonly PaymentInstrumentType[];

// ---------------------------------------------------------------------------
// Tipos de fonte de receita (SPEC §1.2)
// ---------------------------------------------------------------------------

export const IncomeSourceType = {
  SALARY: "SALARY",
  BENEFIT_FOOD: "BENEFIT_FOOD",
  BENEFIT_MEAL: "BENEFIT_MEAL",
  PROCEEDS: "PROCEEDS",
  EARNINGS: "EARNINGS",
  FREELANCE: "FREELANCE",
  BONUS: "BONUS",
  EXTRA: "EXTRA",
  OTHER: "OTHER",
} as const;
export type IncomeSourceType = (typeof IncomeSourceType)[keyof typeof IncomeSourceType];
export const INCOME_SOURCE_TYPES = Object.values(IncomeSourceType) as readonly IncomeSourceType[];

// ---------------------------------------------------------------------------
// Frequência de recorrência (SPEC §RF-017)
// ---------------------------------------------------------------------------

export const RecurringFrequency = {
  DAILY: "DAILY",
  WEEKLY: "WEEKLY",
  MONTHLY: "MONTHLY",
  QUARTERLY: "QUARTERLY",
  YEARLY: "YEARLY",
} as const;
export type RecurringFrequency = (typeof RecurringFrequency)[keyof typeof RecurringFrequency];
export const RECURRING_FREQUENCIES = Object.values(
  RecurringFrequency,
) as readonly RecurringFrequency[];

// ---------------------------------------------------------------------------
// Modo de valor recorrente (SPEC §RF-018)
// ---------------------------------------------------------------------------

export const AmountMode = {
  FIXED: "FIXED",
  VARIABLE: "VARIABLE",
} as const;
export type AmountMode = (typeof AmountMode)[keyof typeof AmountMode];

// ---------------------------------------------------------------------------
// Alocações (SPEC §RF-013 / §RF-014)
// ---------------------------------------------------------------------------

export const AllocationType = {
  FIXED: "FIXED",
  PERCENTAGE: "PERCENTAGE",
} as const;
export type AllocationType = (typeof AllocationType)[keyof typeof AllocationType];

export const AllocationTargetType = {
  CATEGORY_BUDGET: "CATEGORY_BUDGET",
  COST_OF_LIVING: "COST_OF_LIVING",
  RESERVE: "RESERVE",
  GOAL: "GOAL",
  INVESTMENT: "INVESTMENT",
  LEISURE: "LEISURE",
  UNALLOCATED: "UNALLOCATED",
} as const;
export type AllocationTargetType = (typeof AllocationTargetType)[keyof typeof AllocationTargetType];
export const ALLOCATION_TARGET_TYPES = Object.values(
  AllocationTargetType,
) as readonly AllocationTargetType[];

// ---------------------------------------------------------------------------
// Tipo de split de transação (SPEC §RF-009 / §RF-010)
// ---------------------------------------------------------------------------

export const SplitType = {
  CATEGORY: "CATEGORY",
  PAYMENT: "PAYMENT",
} as const;
export type SplitType = (typeof SplitType)[keyof typeof SplitType];

// ---------------------------------------------------------------------------
// Fatura de cartão (SPEC §RF-027)
// ---------------------------------------------------------------------------

export const InvoiceStatus = {
  OPEN: "OPEN",
  CLOSED: "CLOSED",
  PARTIALLY_PAID: "PARTIALLY_PAID",
  PAID: "PAID",
  CANCELLED: "CANCELLED",
} as const;
export type InvoiceStatus = (typeof InvoiceStatus)[keyof typeof InvoiceStatus];

// ---------------------------------------------------------------------------
// Meta / objetivo (SPEC §RF-032)
// ---------------------------------------------------------------------------

export const GoalStatus = {
  ACTIVE: "ACTIVE",
  COMPLETED: "COMPLETED",
  ARCHIVED: "ARCHIVED",
} as const;
export type GoalStatus = (typeof GoalStatus)[keyof typeof GoalStatus];

// ---------------------------------------------------------------------------
// Modo de restrição de conta de benefício (SPEC §RN-007)
// ---------------------------------------------------------------------------

export const RestrictionMode = {
  ALLOW: "ALLOW",
  DENY: "DENY",
} as const;
export type RestrictionMode = (typeof RestrictionMode)[keyof typeof RestrictionMode];
export const RESTRICTION_MODES = Object.values(RestrictionMode) as readonly RestrictionMode[];

export const AMOUNT_MODES = Object.values(AmountMode) as readonly AmountMode[];
export const ALLOCATION_TYPES = Object.values(AllocationType) as readonly AllocationType[];
export const SPLIT_TYPES = Object.values(SplitType) as readonly SplitType[];
export const INVOICE_STATUSES = Object.values(InvoiceStatus) as readonly InvoiceStatus[];
export const GOAL_STATUSES = Object.values(GoalStatus) as readonly GoalStatus[];

// ---------------------------------------------------------------------------
// Alertas operacionais (Etapa 9)
// ---------------------------------------------------------------------------

export const AlertType = {
  INSUFFICIENT_BALANCE: "INSUFFICIENT_BALANCE",
  INVOICE_OVER_LIMIT: "INVOICE_OVER_LIMIT",
  OVER_ALLOCATION: "OVER_ALLOCATION",
  BUDGET_THRESHOLD: "BUDGET_THRESHOLD",
  BENEFIT_ACCELERATED_SPENDING: "BENEFIT_ACCELERATED_SPENDING",
  INSTALLMENT_ENDING: "INSTALLMENT_ENDING",
  RECURRING_COST_INCREASE: "RECURRING_COST_INCREASE",
} as const;
export type AlertType = (typeof AlertType)[keyof typeof AlertType];
export const ALERT_TYPES = Object.values(AlertType) as readonly AlertType[];

export const AlertSeverity = {
  INFO: "INFO",
  WARNING: "WARNING",
  CRITICAL: "CRITICAL",
} as const;
export type AlertSeverity = (typeof AlertSeverity)[keyof typeof AlertSeverity];
export const ALERT_SEVERITIES = Object.values(AlertSeverity) as readonly AlertSeverity[];
