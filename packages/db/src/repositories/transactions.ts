import { and, eq, gte, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";

import {
  InvariantViolationError,
  Money,
  asCompetence,
  asISODate,
  asId,
  newId,
  toDateTimeString,
} from "@oncontrol/domain-types";
import type {
  AccountId,
  CategoryId,
  Competence,
  CreditCardId,
  CreditCardInvoiceId,
  ISODateString,
  IncomeSourceId,
  PaymentInstrumentId,
  RecurringRuleId,
  SplitType,
  Transaction,
  TransactionId,
  TransactionNature,
  TransactionSplit,
  TransactionStatus,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { paymentInstruments, transactionSplits, transactions, transfers } from "../schema";

type TransactionRow = typeof transactions.$inferSelect;
type SplitRow = typeof transactionSplits.$inferSelect;

/** Mapeia uma linha de `transactions` para a entidade de domínio {@link Transaction}. */
function mapTransactionRow(row: TransactionRow): Transaction {
  return {
    id: asId<"TransactionId">(row.id),
    userId: asId<"UserId">(row.userId),
    nature: row.nature as TransactionNature,
    description: row.description,
    amount: Money.fromDecimal(row.amount),
    transactionDate: asISODate(row.transactionDate),
    competenceDate: asCompetence(row.competenceDate),
    dueDate: row.dueDate === null ? null : asISODate(row.dueDate),
    settledAt: row.settledAt === null ? null : toDateTimeString(row.settledAt),
    status: row.status as TransactionStatus,
    accountId: row.accountId === null ? null : asId<"AccountId">(row.accountId),
    incomeSourceId: row.incomeSourceId === null ? null : asId<"IncomeSourceId">(row.incomeSourceId),
    paymentInstrumentId:
      row.paymentInstrumentId === null
        ? null
        : asId<"PaymentInstrumentId">(row.paymentInstrumentId),
    categoryId: row.categoryId === null ? null : asId<"CategoryId">(row.categoryId),
    isEssential: row.isEssential,
    isCostOfLiving: row.isCostOfLiving,
    isPlanned: row.isPlanned,
    recurringRuleId:
      row.recurringRuleId === null ? null : asId<"RecurringRuleId">(row.recurringRuleId),
    installmentId: row.installmentId === null ? null : asId<"InstallmentId">(row.installmentId),
    invoiceId: row.invoiceId === null ? null : asId<"CreditCardInvoiceId">(row.invoiceId),
    tags: row.tags,
    notes: row.notes,
    reversalOfId: row.reversalOfId === null ? null : asId<"TransactionId">(row.reversalOfId),
    createdAt: toDateTimeString(row.createdAt),
    updatedAt: toDateTimeString(row.updatedAt),
  };
}

/** Mapeia uma linha de `transaction_splits` para a entidade {@link TransactionSplit}. */
function mapSplitRow(row: SplitRow): TransactionSplit {
  return {
    id: asId<"TransactionId">(row.id),
    transactionId: asId<"TransactionId">(row.transactionId),
    splitType: row.splitType as SplitType,
    categoryId: row.categoryId === null ? null : asId<"CategoryId">(row.categoryId),
    paymentInstrumentId:
      row.paymentInstrumentId === null
        ? null
        : asId<"PaymentInstrumentId">(row.paymentInstrumentId),
    amount: Money.fromDecimal(row.amount),
  };
}

export interface CreateTransactionSplitInput {
  splitType: SplitType;
  categoryId: CategoryId | null;
  paymentInstrumentId: PaymentInstrumentId | null;
  amount: Money;
}

export interface CreateTransactionInput {
  userId: UserId;
  nature: TransactionNature;
  description: string;
  amount: Money;
  transactionDate: ISODateString;
  competenceDate: Competence;
  dueDate: ISODateString | null;
  settledAt: Date | null;
  status: TransactionStatus;
  accountId: AccountId | null;
  incomeSourceId: IncomeSourceId | null;
  paymentInstrumentId: PaymentInstrumentId | null;
  categoryId: CategoryId | null;
  isEssential: boolean;
  isCostOfLiving: boolean;
  isPlanned: boolean;
  tags: string[];
  notes: string | null;
  reversalOfId: TransactionId | null;
  invoiceId: CreditCardInvoiceId | null;
  recurringRuleId: RecurringRuleId | null;
  recurrenceKey: string | null;
  splits: CreateTransactionSplitInput[];
}

export interface TransactionFilters {
  nature?: TransactionNature;
  accountId?: AccountId;
  incomeSourceId?: IncomeSourceId;
  categoryId?: CategoryId;
  paymentInstrumentId?: PaymentInstrumentId;
  creditCardId?: CreditCardId;
  invoiceId?: CreditCardInvoiceId;
  isEssential?: boolean;
  isCostOfLiving?: boolean;
  isPlanned?: boolean;
  recurring?: boolean;
  installment?: boolean;
  status?: TransactionStatus;
  startDate?: ISODateString;
  endDate?: ISODateString;
  limit?: number;
}

/** Cria uma transação e seus splits em uma única transação SQL. */
export async function createTransaction(
  db: Db,
  input: CreateTransactionInput,
): Promise<Transaction> {
  const id = newId<"TransactionId">();
  return db.transaction(async (tx) => {
    const rows = await tx
      .insert(transactions)
      .values({
        id,
        userId: input.userId,
        nature: input.nature,
        description: input.description,
        amount: input.amount.toDecimal(),
        transactionDate: input.transactionDate,
        competenceDate: input.competenceDate,
        dueDate: input.dueDate,
        settledAt: input.settledAt,
        status: input.status,
        accountId: input.accountId,
        incomeSourceId: input.incomeSourceId,
        paymentInstrumentId: input.paymentInstrumentId,
        categoryId: input.categoryId,
        isEssential: input.isEssential,
        isCostOfLiving: input.isCostOfLiving,
        isPlanned: input.isPlanned,
        tags: input.tags,
        notes: input.notes,
        reversalOfId: input.reversalOfId,
        invoiceId: input.invoiceId,
        recurringRuleId: input.recurringRuleId,
        recurrenceKey: input.recurrenceKey,
      })
      .returning();
    const row = rows[0];
    if (row === undefined) {
      throw new InvariantViolationError(
        "DB_EMPTY_RESULT",
        "INSERT de transação não retornou linha",
      );
    }

    if (input.splits.length > 0) {
      await tx.insert(transactionSplits).values(
        input.splits.map((split) => ({
          id: newId<"TransactionId">(),
          transactionId: id,
          splitType: split.splitType,
          categoryId: split.categoryId,
          paymentInstrumentId: split.paymentInstrumentId,
          amount: split.amount.toDecimal(),
        })),
      );
    }

    return mapTransactionRow(row);
  });
}

/** Busca uma transação pelo id, apenas se pertencer ao usuário. */
export async function findTransactionByIdForUser(
  db: Db,
  userId: UserId,
  id: TransactionId,
): Promise<Transaction | null> {
  const rows = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.id, id)));
  const row = rows[0];
  return row ? mapTransactionRow(row) : null;
}

export interface TransactionPatch {
  description?: string;
  amount?: Money;
  transactionDate?: ISODateString;
  competenceDate?: Competence;
  dueDate?: ISODateString | null;
  settledAt?: Date | null;
  status?: TransactionStatus;
  accountId?: AccountId | null;
  incomeSourceId?: IncomeSourceId | null;
  paymentInstrumentId?: PaymentInstrumentId | null;
  categoryId?: CategoryId | null;
  isEssential?: boolean;
  isCostOfLiving?: boolean;
  isPlanned?: boolean;
  tags?: string[];
  notes?: string | null;
  invoiceId?: CreditCardInvoiceId | null;
}

/** Atualiza campos de uma transação. Retorna `null` se não existir ou não pertencer ao usuário. */
export async function updateTransaction(
  db: Db,
  userId: UserId,
  id: TransactionId,
  patch: TransactionPatch,
): Promise<Transaction | null> {
  const set: Partial<typeof transactions.$inferInsert> = {};
  if (patch.description !== undefined) set.description = patch.description;
  if (patch.amount !== undefined) set.amount = patch.amount.toDecimal();
  if (patch.transactionDate !== undefined) set.transactionDate = patch.transactionDate;
  if (patch.competenceDate !== undefined) set.competenceDate = patch.competenceDate;
  if (patch.dueDate !== undefined) set.dueDate = patch.dueDate;
  if (patch.settledAt !== undefined) set.settledAt = patch.settledAt;
  if (patch.status !== undefined) set.status = patch.status;
  if (patch.accountId !== undefined) set.accountId = patch.accountId;
  if (patch.incomeSourceId !== undefined) set.incomeSourceId = patch.incomeSourceId;
  if (patch.paymentInstrumentId !== undefined) set.paymentInstrumentId = patch.paymentInstrumentId;
  if (patch.categoryId !== undefined) set.categoryId = patch.categoryId;
  if (patch.isEssential !== undefined) set.isEssential = patch.isEssential;
  if (patch.isCostOfLiving !== undefined) set.isCostOfLiving = patch.isCostOfLiving;
  if (patch.isPlanned !== undefined) set.isPlanned = patch.isPlanned;
  if (patch.tags !== undefined) set.tags = patch.tags;
  if (patch.notes !== undefined) set.notes = patch.notes;
  if (patch.invoiceId !== undefined) set.invoiceId = patch.invoiceId;

  if (Object.keys(set).length === 0) {
    return findTransactionByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(transactions)
    .set(set)
    .where(and(eq(transactions.userId, userId), eq(transactions.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapTransactionRow(row) : null;
}

/** Cancela (soft delete) uma transação marcando `status = CANCELLED`. */
export async function cancelTransaction(
  db: Db,
  userId: UserId,
  id: TransactionId,
): Promise<Transaction | null> {
  return updateTransaction(db, userId, id, { status: "CANCELLED" });
}

/** Lista as transações do usuário aplicando os filtros informados. */
export async function listTransactionsByUser(
  db: Db,
  userId: UserId,
  filters: TransactionFilters = {},
): Promise<Transaction[]> {
  const conditions = [eq(transactions.userId, userId)];
  if (filters.nature !== undefined) conditions.push(eq(transactions.nature, filters.nature));
  if (filters.accountId !== undefined) {
    conditions.push(eq(transactions.accountId, filters.accountId));
  }
  if (filters.incomeSourceId !== undefined) {
    conditions.push(eq(transactions.incomeSourceId, filters.incomeSourceId));
  }
  if (filters.categoryId !== undefined) {
    conditions.push(eq(transactions.categoryId, filters.categoryId));
  }
  if (filters.paymentInstrumentId !== undefined) {
    conditions.push(eq(transactions.paymentInstrumentId, filters.paymentInstrumentId));
  }
  if (filters.creditCardId !== undefined) {
    // RF-036 (cartão): filtra pelas transações cujo instrumento pertence ao cartão.
    const instrumentIds = db
      .select({ id: paymentInstruments.id })
      .from(paymentInstruments)
      .where(eq(paymentInstruments.creditCardId, filters.creditCardId));
    conditions.push(inArray(transactions.paymentInstrumentId, instrumentIds));
  }
  if (filters.invoiceId !== undefined) {
    conditions.push(eq(transactions.invoiceId, filters.invoiceId));
  }
  if (filters.isEssential !== undefined) {
    conditions.push(eq(transactions.isEssential, filters.isEssential));
  }
  if (filters.isCostOfLiving !== undefined) {
    conditions.push(eq(transactions.isCostOfLiving, filters.isCostOfLiving));
  }
  if (filters.isPlanned !== undefined) {
    conditions.push(eq(transactions.isPlanned, filters.isPlanned));
  }
  if (filters.recurring !== undefined) {
    // RF-036 (recorrência): presença do vínculo `recurringRuleId`.
    conditions.push(
      filters.recurring
        ? isNotNull(transactions.recurringRuleId)
        : isNull(transactions.recurringRuleId),
    );
  }
  if (filters.installment !== undefined) {
    // RF-036 (parcelamento): presença do vínculo `installmentId`.
    conditions.push(
      filters.installment
        ? isNotNull(transactions.installmentId)
        : isNull(transactions.installmentId),
    );
  }
  if (filters.status !== undefined) conditions.push(eq(transactions.status, filters.status));
  if (filters.startDate !== undefined) {
    conditions.push(gte(transactions.transactionDate, filters.startDate));
  }
  if (filters.endDate !== undefined) {
    conditions.push(lte(transactions.transactionDate, filters.endDate));
  }

  const rows = await db
    .select()
    .from(transactions)
    .where(and(...conditions))
    .limit(filters.limit ?? 50);
  return rows.map(mapTransactionRow);
}

/** Lista os splits de um conjunto de transações (para montar o DTO de resposta). */
export async function listSplitsByTransactionIds(
  db: Db,
  transactionIds: TransactionId[],
): Promise<TransactionSplit[]> {
  if (transactionIds.length === 0) return [];
  const rows = await db
    .select()
    .from(transactionSplits)
    .where(inArray(transactionSplits.transactionId, transactionIds));
  return rows.map(mapSplitRow);
}

/** Busca o estorno já registrado para uma transação original (impede estorno duplo). */
export async function findReversalOfTransaction(
  db: Db,
  userId: UserId,
  originalId: TransactionId,
): Promise<Transaction | null> {
  const rows = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.userId, userId), eq(transactions.reversalOfId, originalId)));
  const row = rows[0];
  return row ? mapTransactionRow(row) : null;
}

function sumSql(column: typeof transactions.amount) {
  return sql<string>`coalesce(sum(${column}), 0)::text`;
}

/**
 * Calcula o saldo derivado de uma conta (SPEC §9.10 / RF-011).
 *
 * `saldo = saldo inicial + receitas realizadas - despesas realizadas
 *          + transferências recebidas - transferências enviadas (valor + taxa)`.
 * A taxa da transferência é deduzida da conta de origem e não entra como despesa.
 */
export async function getAccountBalance(
  db: Db,
  userId: UserId,
  accountId: AccountId,
  initialBalance: Money,
): Promise<Money> {
  const income = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.accountId, accountId),
        eq(transactions.nature, "INCOME"),
        eq(transactions.status, "REALIZED"),
      ),
    );

  const expense = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.accountId, accountId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
      ),
    );

  const transferIn = await db
    .select({ total: sql<string>`coalesce(sum(${transfers.amount}), 0)::text` })
    .from(transfers)
    .where(
      and(
        eq(transfers.userId, userId),
        eq(transfers.toAccountId, accountId),
        eq(transfers.status, "REALIZED"),
      ),
    );

  const transferOut = await db
    .select({
      total: sql<string>`coalesce(sum(${transfers.amount} + ${transfers.feeAmount}), 0)::text`,
    })
    .from(transfers)
    .where(
      and(
        eq(transfers.userId, userId),
        eq(transfers.fromAccountId, accountId),
        eq(transfers.status, "REALIZED"),
      ),
    );

  return initialBalance
    .add(Money.fromDecimal(income[0]?.total ?? "0"))
    .subtract(Money.fromDecimal(expense[0]?.total ?? "0"))
    .add(Money.fromDecimal(transferIn[0]?.total ?? "0"))
    .subtract(Money.fromDecimal(transferOut[0]?.total ?? "0"));
}

/**
 * Soma das despesas CONFIRMADAS e ainda não liquidadas de uma conta
 * (saldo reservado — RN-019 / CA-006). Apenas obrigações confirmadas reservam
 * saldo; ocorrências `PLANNED` (previsão de valor variável) não reservam.
 */
export async function getReservedBalance(
  db: Db,
  userId: UserId,
  accountId: AccountId,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.accountId, accountId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "CONFIRMED"),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Soma das receitas realizadas do usuário em um período (competência). */
export async function sumIncomeByPeriod(
  db: Db,
  userId: UserId,
  period: Competence,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "INCOME"),
        eq(transactions.status, "REALIZED"),
        eq(transactions.competenceDate, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/**
 * Soma das despesas realizadas por categoria em um período (competência).
 *
 * Usada para comparar o realizado de cada categoria com o orçamento planejado.
 * Considera apenas a categoria principal (`categoryId`); splits de categoria são
 * tratados na Etapa 8 (reporting), coerente com a DEC-017.
 */
export async function sumExpensesByCategoryForPeriod(
  db: Db,
  userId: UserId,
  period: Competence,
): Promise<Map<CategoryId, Money>> {
  const rows = await db
    .select({
      categoryId: transactions.categoryId,
      total: sumSql(transactions.amount),
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        eq(transactions.competenceDate, period),
        isNotNull(transactions.categoryId),
      ),
    )
    .groupBy(transactions.categoryId);

  const result = new Map<CategoryId, Money>();
  for (const row of rows) {
    if (row.categoryId !== null) {
      result.set(asId<"CategoryId">(row.categoryId), Money.fromDecimal(row.total));
    }
  }
  return result;
}
