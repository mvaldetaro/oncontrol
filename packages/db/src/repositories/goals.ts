import { and, eq, sql } from "drizzle-orm";

import { InvariantViolationError, Money, asISODate, asId, newId } from "@oncontrol/domain-types";
import type {
  AccountId,
  Goal,
  GoalId,
  GoalStatus,
  ISODateString,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { allocations, goals } from "../schema";

type GoalRow = typeof goals.$inferSelect;

/** Mapeia uma linha de `goals` para a entidade de domínio {@link Goal}. */
function mapGoalRow(row: GoalRow): Goal {
  return {
    id: asId<"GoalId">(row.id),
    userId: asId<"UserId">(row.userId),
    name: row.name,
    targetAmount: Money.fromDecimal(row.targetAmount),
    targetDate: row.targetDate === null ? null : asISODate(row.targetDate),
    linkedAccountId: row.linkedAccountId === null ? null : asId<"AccountId">(row.linkedAccountId),
    status: row.status as GoalStatus,
  };
}

export interface CreateGoalInput {
  userId: UserId;
  name: string;
  targetAmount: Money;
  targetDate: ISODateString | null;
  linkedAccountId: AccountId | null;
}

/** Cria uma meta/objetivo financeiro. */
export async function createGoal(db: Db, input: CreateGoalInput): Promise<Goal> {
  const id = newId<"GoalId">();
  const rows = await db
    .insert(goals)
    .values({
      id,
      userId: input.userId,
      name: input.name,
      targetAmount: input.targetAmount.toDecimal(),
      targetDate: input.targetDate,
      linkedAccountId: input.linkedAccountId,
      status: "ACTIVE",
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError("DB_EMPTY_RESULT", "INSERT de meta não retornou linha");
  }
  return mapGoalRow(row);
}

/** Lista as metas do usuário. */
export async function listGoalsByUser(db: Db, userId: UserId): Promise<Goal[]> {
  const rows = await db.select().from(goals).where(eq(goals.userId, userId));
  return rows.map(mapGoalRow);
}

/** Busca uma meta pelo id, apenas se pertencer ao usuário. */
export async function findGoalByIdForUser(
  db: Db,
  userId: UserId,
  id: GoalId,
): Promise<Goal | null> {
  const rows = await db
    .select()
    .from(goals)
    .where(and(eq(goals.userId, userId), eq(goals.id, id)));
  const row = rows[0];
  return row ? mapGoalRow(row) : null;
}

/** Atualiza o status de uma meta. Retorna `null` se não existir ou não pertencer ao usuário. */
export async function updateGoalStatus(
  db: Db,
  userId: UserId,
  id: GoalId,
  status: GoalStatus,
): Promise<Goal | null> {
  const rows = await db
    .update(goals)
    .set({ status })
    .where(and(eq(goals.userId, userId), eq(goals.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapGoalRow(row) : null;
}

/** Total já contribuído para uma meta (soma das alocações com `targetType = GOAL`). */
export async function sumContributedToGoal(db: Db, goalId: GoalId): Promise<Money> {
  const rows = await db
    .select({ total: sql<string>`coalesce(sum(${allocations.amount}), 0)::text` })
    .from(allocations)
    .where(and(eq(allocations.targetType, "GOAL"), eq(allocations.targetId, goalId)));
  return Money.fromDecimal(rows[0]?.total ?? "0");
}
