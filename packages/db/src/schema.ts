import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Schema canônico do PostgreSQL (Drizzle ORM).
 *
 * Convenções:
 * - IDs são UUIDs em `text` (gerados pela camada de domínio via `newId`).
 * - Valores monetários usam `NUMERIC(19,4)` (precisão decimal exata — RNF-001).
 * - Datas econômicas (`transactionDate`, `dueDate`, `closingDate`, ...) usam `date`.
 * - Competências/períodos (`competenceDate`, `period`) usam `text` no formato `YYYY-MM`.
 * - Timestamps (`settledAt`, `createdAt`, `updatedAt`) usam `timestamp with time zone`.
 * - Toda tabela financeira é escopada por `userId` (autorização owner-based).
 */

/** Coluna monetária `NUMERIC(19,4)` (nunca float/double — RNF-001). */
const money = (name: string) => numeric(name, { precision: 19, scale: 4 }).notNull();

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ---------------------------------------------------------------------------
// Identidade
// ---------------------------------------------------------------------------

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------------------------
// Contas e restrições
// ---------------------------------------------------------------------------

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type").notNull(), // AccountType (CHECKING | SAVINGS | CASH | BENEFIT | INVESTMENT | OTHER)
    institution: text("institution"),
    currency: text("currency").notNull().default("BRL"),
    initialBalance: money("initial_balance"),
    isRestricted: boolean("is_restricted").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    // Campos exclusivos de contas de benefício (usados apenas quando type === 'BENEFIT' — RF-002).
    benefitPayingSource: text("benefit_paying_source"),
    benefitCreditDay: integer("benefit_credit_day"),
    benefitExpiresAt: date("benefit_expires_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("accounts_user_idx").on(t.userId),
    check(
      "accounts_type_check",
      sql`${t.type} IN ('CHECKING','SAVINGS','CASH','BENEFIT','INVESTMENT','OTHER')`,
    ),
  ],
);

export const accountCategoryRestrictions = pgTable(
  "account_category_restrictions",
  {
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references((): AnyPgColumn => categories.id, { onDelete: "cascade" }),
    mode: text("mode").notNull().default("ALLOW"), // RestrictionMode (ALLOW | DENY)
  },
  (t) => [primaryKey({ columns: [t.accountId, t.categoryId] })],
);

// ---------------------------------------------------------------------------
// Receita
// ---------------------------------------------------------------------------

export const incomeSources = pgTable(
  "income_sources",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type").notNull(), // IncomeSourceType
    defaultAccountId: text("default_account_id").references(() => accounts.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("income_sources_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export const categories = pgTable(
  "categories",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentId: text("parent_id").references((): AnyPgColumn => categories.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    type: text("type"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("categories_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Cartões de crédito
// ---------------------------------------------------------------------------

export const creditCards = pgTable(
  "credit_cards",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    institution: text("institution"),
    limitAmount: money("limit_amount"),
    closingDay: integer("closing_day").notNull(),
    dueDay: integer("due_day").notNull(),
    defaultSettlementAccountId: text("default_settlement_account_id").references(
      () => accounts.id,
      { onDelete: "set null" },
    ),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("credit_cards_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Instrumentos de pagamento
// ---------------------------------------------------------------------------

export const paymentInstruments = pgTable(
  "payment_instruments",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: text("type").notNull(), // PaymentInstrumentType
    accountId: text("account_id").references(() => accounts.id, { onDelete: "set null" }),
    creditCardId: text("credit_card_id").references(() => creditCards.id, {
      onDelete: "set null",
    }),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [
    index("payment_instruments_user_idx").on(t.userId),
    check(
      "payment_instruments_type_check",
      sql`${t.type} IN ('PIX','DEBIT','AUTOMATIC_DEBIT','CASH','BOLETO','CREDIT_CARD','BENEFIT_CARD')`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Transações e splits
// ---------------------------------------------------------------------------

export const transactions = pgTable(
  "transactions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    nature: text("nature").notNull(), // TransactionNature
    description: text("description").notNull(),
    amount: money("amount"),
    transactionDate: date("transaction_date").notNull(),
    competenceDate: text("competence_date").notNull(), // YYYY-MM
    dueDate: date("due_date"),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    status: text("status").notNull(), // TransactionStatus
    accountId: text("account_id").references(() => accounts.id, { onDelete: "set null" }),
    incomeSourceId: text("income_source_id").references(() => incomeSources.id, {
      onDelete: "set null",
    }),
    paymentInstrumentId: text("payment_instrument_id").references(() => paymentInstruments.id, {
      onDelete: "set null",
    }),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    isEssential: boolean("is_essential").notNull().default(false),
    isCostOfLiving: boolean("is_cost_of_living").notNull().default(false),
    isPlanned: boolean("is_planned").notNull().default(false),
    recurringRuleId: text("recurring_rule_id").references((): AnyPgColumn => recurringRules.id, {
      onDelete: "set null",
    }),
    installmentId: text("installment_id").references((): AnyPgColumn => installments.id, {
      onDelete: "set null",
    }),
    invoiceId: text("invoice_id").references((): AnyPgColumn => creditCardInvoices.id, {
      onDelete: "set null",
    }),
    tags: text("tags").array().notNull().default(sql`ARRAY[]::text[]`),
    notes: text("notes"),
    reversalOfId: text("reversal_of_id").references((): AnyPgColumn => transactions.id, {
      onDelete: "set null",
    }),
    // Chave de idempotência da geração recorrente (ex.: competência `YYYY-MM`
    // para frequência MONTHLY). Ver DEC-026.
    recurrenceKey: text("recurrence_key"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("transactions_user_competence_idx").on(t.userId, t.competenceDate, t.status),
    index("transactions_user_date_idx").on(t.userId, t.transactionDate, t.status),
    index("transactions_user_account_idx").on(t.userId, t.accountId, t.settledAt),
    index("transactions_user_category_idx").on(t.userId, t.categoryId, t.competenceDate),
    index("transactions_user_instrument_idx").on(t.userId, t.paymentInstrumentId, t.competenceDate),
    uniqueIndex("transactions_recurrence_unique")
      .on(t.recurringRuleId, t.recurrenceKey)
      .where(sql`${t.recurringRuleId} IS NOT NULL AND ${t.recurrenceKey} IS NOT NULL`),
    check(
      "transactions_nature_check",
      sql`${t.nature} IN ('INCOME','EXPENSE','TRANSFER','ALLOCATION')`,
    ),
    check(
      "transactions_status_check",
      sql`${t.status} IN ('PLANNED','CONFIRMED','REALIZED','CANCELLED')`,
    ),
  ],
);

export const transactionSplits = pgTable(
  "transaction_splits",
  {
    id: text("id").primaryKey(),
    transactionId: text("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    splitType: text("split_type").notNull(), // SplitType (CATEGORY | PAYMENT)
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    paymentInstrumentId: text("payment_instrument_id").references(() => paymentInstruments.id, {
      onDelete: "set null",
    }),
    amount: money("amount"),
  },
  (t) => [index("transaction_splits_tx_idx").on(t.transactionId)],
);

// ---------------------------------------------------------------------------
// Transferências
// ---------------------------------------------------------------------------

export const transfers = pgTable(
  "transfers",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fromAccountId: text("from_account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    // Nulo apenas em liquidações de fatura (Transfer de saída sem conta de
    // destino — o dinheiro sai da conta e liquida a obrigação do cartão). Ver DEC-024.
    toAccountId: text("to_account_id").references(() => accounts.id, { onDelete: "restrict" }),
    amount: money("amount"),
    feeAmount: money("fee_amount"),
    date: date("date").notNull(),
    status: text("status").notNull(), // TransactionStatus
    description: text("description"),
  },
  (t) => [index("transfers_user_idx").on(t.userId, t.date)],
);

// ---------------------------------------------------------------------------
// Alocações, orçamento e metas
// ---------------------------------------------------------------------------

export const allocationRules = pgTable(
  "allocation_rules",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    incomeSourceId: text("income_source_id").references(() => incomeSources.id, {
      onDelete: "set null",
    }),
    sourceAccountId: text("source_account_id").references(() => accounts.id, {
      onDelete: "set null",
    }),
    targetType: text("target_type").notNull(), // AllocationTargetType
    targetId: text("target_id"),
    allocationType: text("allocation_type").notNull(), // AllocationType (FIXED | PERCENTAGE)
    allocationValue: money("allocation_value"),
    priority: integer("priority").notNull().default(0),
    startsAt: date("starts_at"),
    endsAt: date("ends_at"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("allocation_rules_user_idx").on(t.userId)],
);

export const allocations = pgTable(
  "allocations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sourceTransactionId: text("source_transaction_id").references(() => transactions.id, {
      onDelete: "cascade",
    }),
    targetType: text("target_type").notNull(), // AllocationTargetType
    targetId: text("target_id"),
    amount: money("amount"),
    period: text("period").notNull(), // YYYY-MM
    transferId: text("transfer_id").references(() => transfers.id, { onDelete: "set null" }),
  },
  (t) => [
    index("allocations_user_period_idx").on(t.userId, t.period),
    check(
      "allocations_source_check",
      sql`${t.sourceTransactionId} IS NOT NULL OR ${t.transferId} IS NOT NULL`,
    ),
  ],
);

export const budgets = pgTable(
  "budgets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    period: text("period").notNull(), // YYYY-MM
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    plannedAmount: money("planned_amount"),
  },
  (t) => [uniqueIndex("budgets_user_period_category_unique").on(t.userId, t.period, t.categoryId)],
);

export const goals = pgTable(
  "goals",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    targetAmount: money("target_amount"),
    targetDate: date("target_date"),
    linkedAccountId: text("linked_account_id").references(() => accounts.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("ACTIVE"), // GoalStatus
  },
  (t) => [index("goals_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Recorrência
// ---------------------------------------------------------------------------

export const recurringRules = pgTable(
  "recurring_rules",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    frequency: text("frequency").notNull(), // RecurringFrequency
    amountMode: text("amount_mode").notNull(), // AmountMode (FIXED | VARIABLE)
    expectedAmount: money("expected_amount"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date"),
    dueDay: integer("due_day").notNull(),
    paymentInstrumentId: text("payment_instrument_id").references(() => paymentInstruments.id, {
      onDelete: "set null",
    }),
    isEssential: boolean("is_essential").notNull().default(false),
    isCostOfLiving: boolean("is_cost_of_living").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [index("recurring_rules_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Parcelamentos (compromissos)
// ---------------------------------------------------------------------------

export const installmentPlans = pgTable(
  "installment_plans",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    categoryId: text("category_id").references(() => categories.id, { onDelete: "set null" }),
    totalAmount: money("total_amount"),
    purchaseDate: date("purchase_date").notNull(),
    startDate: date("start_date").notNull(),
    isEssential: boolean("is_essential").notNull().default(false),
    isCostOfLiving: boolean("is_cost_of_living").notNull().default(false),
    status: text("status").notNull(), // TransactionStatus
  },
  (t) => [index("installment_plans_user_idx").on(t.userId)],
);

export const installmentLegs = pgTable(
  "installment_legs",
  {
    id: text("id").primaryKey(),
    installmentPlanId: text("installment_plan_id")
      .notNull()
      .references(() => installmentPlans.id, { onDelete: "cascade" }),
    paymentInstrumentId: text("payment_instrument_id")
      .notNull()
      .references(() => paymentInstruments.id, { onDelete: "restrict" }),
    financedAmount: money("financed_amount"),
    installmentCount: integer("installment_count").notNull(),
    firstCompetenceDate: text("first_competence_date").notNull(), // YYYY-MM
    firstDueDate: date("first_due_date").notNull(),
  },
  (t) => [index("installment_legs_plan_idx").on(t.installmentPlanId)],
);

export const installments = pgTable(
  "installments",
  {
    id: text("id").primaryKey(),
    installmentLegId: text("installment_leg_id")
      .notNull()
      .references(() => installmentLegs.id, { onDelete: "cascade" }),
    sequence: integer("sequence").notNull(),
    amount: money("amount"),
    competenceDate: text("competence_date").notNull(), // YYYY-MM
    dueDate: date("due_date").notNull(),
    status: text("status").notNull(), // TransactionStatus
    invoiceId: text("invoice_id").references((): AnyPgColumn => creditCardInvoices.id, {
      onDelete: "set null",
    }),
    transactionId: text("transaction_id").references((): AnyPgColumn => transactions.id, {
      onDelete: "set null",
    }),
  },
  (t) => [uniqueIndex("installments_leg_sequence_unique").on(t.installmentLegId, t.sequence)],
);

// ---------------------------------------------------------------------------
// Faturas de cartão
// ---------------------------------------------------------------------------

export const creditCardInvoices = pgTable(
  "credit_card_invoices",
  {
    id: text("id").primaryKey(),
    creditCardId: text("credit_card_id")
      .notNull()
      .references(() => creditCards.id, { onDelete: "cascade" }),
    period: text("period").notNull(), // YYYY-MM
    closingDate: date("closing_date").notNull(),
    dueDate: date("due_date").notNull(),
    totalAmount: money("total_amount"),
    status: text("status").notNull(), // InvoiceStatus
    settledByTransferId: text("settled_by_transfer_id").references(() => transfers.id, {
      onDelete: "set null",
    }),
  },
  (t) => [uniqueIndex("credit_card_invoices_card_period_unique").on(t.creditCardId, t.period)],
);

// ---------------------------------------------------------------------------
// Auditoria (RNF-004)
// ---------------------------------------------------------------------------

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    previousValue: text("previous_value"),
    newValue: text("new_value"),
    origin: text("origin"),
    requestId: text("request_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_logs_entity_idx").on(t.entityType, t.entityId)],
);
