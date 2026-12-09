import { and, eq } from "drizzle-orm";

import { InvariantViolationError, Money, asCompetence, asId, newId } from "@oncontrol/domain-types";
import type { Budget, BudgetId, CategoryId, Competence, UserId } from "@oncontrol/domain-types";

import type { Db } from "../client";
import { budgets } from "../schema";

type BudgetRow = typeof budgets.$inferSelect;

/** Mapeia uma linha de `budgets` para a entidade de domínio {@link Budget}. */
function mapBudgetRow(row: BudgetRow): Budget {
  return {
    id: asId<"BudgetId">(row.id),
    userId: asId<"UserId">(row.userId),
    period: asCompetence(row.period),
    categoryId: asId<"CategoryId">(row.categoryId),
    plannedAmount: Money.fromDecimal(row.plannedAmount),
  };
}

export interface CreateBudgetInput {
  userId: UserId;
  period: Competence;
  categoryId: CategoryId;
  plannedAmount: Money;
}

/**
 * Cria ou atualiza o orçamento de uma categoria em um período.
 *
 * A unicidade `(userId, period, categoryId)` garante um único orçamento por
 * categoria/mês; em conflito, o valor planejado é atualizado (upsert).
 */
export async function upsertBudget(db: Db, input: CreateBudgetInput): Promise<Budget> {
  const rows = await db
    .insert(budgets)
    .values({
      id: newId<"BudgetId">(),
      userId: input.userId,
      period: input.period,
      categoryId: input.categoryId,
      plannedAmount: input.plannedAmount.toDecimal(),
    })
    .onConflictDoUpdate({
      target: [budgets.userId, budgets.period, budgets.categoryId],
      set: { plannedAmount: input.plannedAmount.toDecimal() },
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError("DB_EMPTY_RESULT", "INSERT de orçamento não retornou linha");
  }
  return mapBudgetRow(row);
}

export interface BudgetFilters {
  period?: Competence;
}

/** Lista os orçamentos do usuário, filtrando por período quando informado. */
export async function listBudgetsByUser(
  db: Db,
  userId: UserId,
  filters: BudgetFilters = {},
): Promise<Budget[]> {
  const conditions = [eq(budgets.userId, userId)];
  if (filters.period !== undefined) {
    conditions.push(eq(budgets.period, filters.period));
  }
  const rows = await db
    .select()
    .from(budgets)
    .where(and(...conditions));
  return rows.map(mapBudgetRow);
}

/** Busca um orçamento pelo id, apenas se pertencer ao usuário. */
export async function findBudgetByIdForUser(
  db: Db,
  userId: UserId,
  id: BudgetId,
): Promise<Budget | null> {
  const rows = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.userId, userId), eq(budgets.id, id)));
  const row = rows[0];
  return row ? mapBudgetRow(row) : null;
}
