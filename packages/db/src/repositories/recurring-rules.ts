import { and, eq } from "drizzle-orm";

import { InvariantViolationError, Money, asISODate, asId, newId } from "@oncontrol/domain-types";
import type {
  AccountId,
  AmountMode,
  CategoryId,
  Competence,
  ISODateString,
  PaymentInstrumentId,
  RecurringFrequency,
  RecurringRule,
  RecurringRuleId,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { recurringRules, transactions } from "../schema";

type RecurringRuleRow = typeof recurringRules.$inferSelect;

function mapRecurringRuleRow(row: RecurringRuleRow): RecurringRule {
  return {
    id: asId<"RecurringRuleId">(row.id),
    userId: asId<"UserId">(row.userId),
    description: row.description,
    categoryId: row.categoryId === null ? null : asId<"CategoryId">(row.categoryId),
    frequency: row.frequency as RecurringFrequency,
    amountMode: row.amountMode as AmountMode,
    expectedAmount: Money.fromDecimal(row.expectedAmount),
    startDate: asISODate(row.startDate),
    endDate: row.endDate === null ? null : asISODate(row.endDate),
    dueDay: row.dueDay,
    paymentInstrumentId:
      row.paymentInstrumentId === null
        ? null
        : asId<"PaymentInstrumentId">(row.paymentInstrumentId),
    isEssential: row.isEssential,
    isCostOfLiving: row.isCostOfLiving,
    isActive: row.isActive,
  };
}

export interface CreateRecurringRuleInput {
  userId: UserId;
  description: string;
  categoryId: CategoryId | null;
  frequency: RecurringFrequency;
  amountMode: AmountMode;
  expectedAmount: Money;
  startDate: ISODateString;
  endDate: ISODateString | null;
  dueDay: number;
  paymentInstrumentId: PaymentInstrumentId | null;
  isEssential: boolean;
  isCostOfLiving: boolean;
}

export type RecurringRulePatch = Partial<Omit<CreateRecurringRuleInput, "userId">> & {
  isActive?: boolean;
};

export async function createRecurringRule(
  db: Db,
  input: CreateRecurringRuleInput,
): Promise<RecurringRule> {
  const id = newId<"RecurringRuleId">();
  const rows = await db
    .insert(recurringRules)
    .values({
      id,
      userId: input.userId,
      description: input.description,
      categoryId: input.categoryId,
      frequency: input.frequency,
      amountMode: input.amountMode,
      expectedAmount: input.expectedAmount.toDecimal(),
      startDate: input.startDate,
      endDate: input.endDate,
      dueDay: input.dueDay,
      paymentInstrumentId: input.paymentInstrumentId,
      isEssential: input.isEssential,
      isCostOfLiving: input.isCostOfLiving,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError(
      "DB_EMPTY_RESULT",
      "INSERT de recorrência não retornou linha",
    );
  }
  return mapRecurringRuleRow(row);
}

export async function findRecurringRuleByIdForUser(
  db: Db,
  userId: UserId,
  id: RecurringRuleId,
): Promise<RecurringRule | null> {
  const rows = await db
    .select()
    .from(recurringRules)
    .where(and(eq(recurringRules.userId, userId), eq(recurringRules.id, id)));
  const row = rows[0];
  return row ? mapRecurringRuleRow(row) : null;
}

export async function listRecurringRulesByUser(db: Db, userId: UserId): Promise<RecurringRule[]> {
  const rows = await db.select().from(recurringRules).where(eq(recurringRules.userId, userId));
  return rows.map(mapRecurringRuleRow);
}

export async function updateRecurringRule(
  db: Db,
  userId: UserId,
  id: RecurringRuleId,
  patch: RecurringRulePatch,
): Promise<RecurringRule | null> {
  const set: Partial<typeof recurringRules.$inferInsert> = {};
  if (patch.description !== undefined) set.description = patch.description;
  if (patch.categoryId !== undefined) set.categoryId = patch.categoryId;
  if (patch.frequency !== undefined) set.frequency = patch.frequency;
  if (patch.amountMode !== undefined) set.amountMode = patch.amountMode;
  if (patch.expectedAmount !== undefined) set.expectedAmount = patch.expectedAmount.toDecimal();
  if (patch.startDate !== undefined) set.startDate = patch.startDate;
  if (patch.endDate !== undefined) set.endDate = patch.endDate;
  if (patch.dueDay !== undefined) set.dueDay = patch.dueDay;
  if (patch.paymentInstrumentId !== undefined) set.paymentInstrumentId = patch.paymentInstrumentId;
  if (patch.isEssential !== undefined) set.isEssential = patch.isEssential;
  if (patch.isCostOfLiving !== undefined) set.isCostOfLiving = patch.isCostOfLiving;
  if (patch.isActive !== undefined) set.isActive = patch.isActive;

  if (Object.keys(set).length === 0) {
    return findRecurringRuleByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(recurringRules)
    .set(set)
    .where(and(eq(recurringRules.userId, userId), eq(recurringRules.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapRecurringRuleRow(row) : null;
}

/** Lista todas as regras ativas (de todos os usuários) para o job do worker. */
export async function listActiveRecurringRules(db: Db): Promise<RecurringRule[]> {
  const rows = await db.select().from(recurringRules).where(eq(recurringRules.isActive, true));
  return rows.map(mapRecurringRuleRow);
}

export interface RecurringOccurrenceInput {
  recurrenceKey: string;
  competenceDate: Competence;
  dueDate: ISODateString;
}

/**
 * Materializa as ocorrências de uma regra como transações de despesa.
 *
 * Idempotente (RNF-010): usa `ON CONFLICT DO NOTHING` sobre o índice único
 * parcial `(recurring_rule_id, recurrence_key)`, de modo que reexecuções da
 * mesma janela não criam lançamentos duplicados. Ocorrências de valor fixo são
 * geradas como `CONFIRMED` (reservam saldo); as de valor variável como
 * `PLANNED` (previsão, sem reserva — CA-007).
 */
export async function generateRecurringOccurrences(
  db: Db,
  rule: RecurringRule,
  occurrences: RecurringOccurrenceInput[],
  accountId: AccountId | null,
): Promise<number> {
  if (occurrences.length === 0) {
    return 0;
  }
  const status = rule.amountMode === "FIXED" ? "CONFIRMED" : "PLANNED";

  const rows = await db
    .insert(transactions)
    .values(
      occurrences.map((occ) => ({
        id: newId<"TransactionId">(),
        userId: rule.userId,
        nature: "EXPENSE",
        description: rule.description,
        amount: rule.expectedAmount.toDecimal(),
        transactionDate: occ.dueDate,
        competenceDate: occ.competenceDate,
        dueDate: occ.dueDate,
        settledAt: null,
        status,
        accountId,
        incomeSourceId: null,
        paymentInstrumentId: rule.paymentInstrumentId,
        categoryId: rule.categoryId,
        isEssential: rule.isEssential,
        isCostOfLiving: rule.isCostOfLiving,
        isPlanned: true,
        recurringRuleId: rule.id,
        recurrenceKey: occ.recurrenceKey,
        invoiceId: null,
        notes: null,
      })),
    )
    .onConflictDoNothing()
    .returning();

  return rows.length;
}
