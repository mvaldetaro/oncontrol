/**
 * Eventos de domínio (SPEC/ARCHITECTURE §8.1).
 *
 * Eventos são usados para separar o evento primário dos efeitos derivados
 * (alocações, projeções, alertas). No MVP são processados em processo único,
 * mas a interface permite evolução posterior para transactional outbox.
 */

export interface DomainEvent {
  readonly eventId: string;
  readonly eventType: DomainEventType;
  readonly aggregateId: string;
  readonly occurredAt: string;
  readonly payload: unknown;
}

export const DomainEventType = {
  INCOME_RECORDED: "IncomeRecorded",
  EXPENSE_RECORDED: "ExpenseRecorded",
  TRANSACTION_REALIZED: "TransactionRealized",
  TRANSACTION_REVERSED: "TransactionReversed",
  TRANSFER_COMPLETED: "TransferCompleted",
  ALLOCATION_CREATED: "AllocationCreated",
  RECURRING_OCCURRENCE_GENERATED: "RecurringOccurrenceGenerated",
  INSTALLMENT_PLAN_CREATED: "InstallmentPlanCreated",
  INSTALLMENT_GENERATED: "InstallmentGenerated",
  INVOICE_PROJECTED: "InvoiceProjected",
  INVOICE_CLOSED: "InvoiceClosed",
  INVOICE_SETTLED: "InvoiceSettled",
  BENEFIT_BALANCE_CHANGED: "BenefitBalanceChanged",
  BUDGET_THRESHOLD_REACHED: "BudgetThresholdReached",
} as const;
export type DomainEventType = (typeof DomainEventType)[keyof typeof DomainEventType];

/** Handler de eventos de domínio (registrado na camada de aplicação). */
export type DomainEventHandler<E extends DomainEvent = DomainEvent> = (
  event: E,
) => void | Promise<void>;
