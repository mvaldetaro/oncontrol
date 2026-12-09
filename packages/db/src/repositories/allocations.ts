import { and, eq, sql } from "drizzle-orm";

import { InvariantViolationError, Money, asCompetence, asId, newId } from "@oncontrol/domain-types";
import type {
  Allocation,
  AllocationId,
  AllocationTargetType,
  Competence,
  TransactionId,
  TransferId,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { allocations } from "../schema";

type AllocationRow = typeof allocations.$inferSelect;

/** Mapeia uma linha de `allocations` para a entidade de domínio {@link Allocation}. */
function mapAllocationRow(row: AllocationRow): Allocation {
  return {
    id: asId<"AllocationId">(row.id),
    userId: asId<"UserId">(row.userId),
    sourceTransactionId:
      row.sourceTransactionId === null ? null : asId<"TransactionId">(row.sourceTransactionId),
    targetType: row.targetType as AllocationTargetType,
    targetId: row.targetId,
    amount: Money.fromDecimal(row.amount),
    period: asCompetence(row.period),
    transferId: row.transferId === null ? null : asId<"TransferId">(row.transferId),
  };
}

export interface AllocationInsert {
  targetType: AllocationTargetType;
  targetId: string | null;
  amount: Money;
}

export interface CreateAllocationInput {
  userId: UserId;
  sourceTransactionId: TransactionId | null;
  transferId: TransferId | null;
  targetType: AllocationTargetType;
  targetId: string | null;
  amount: Money;
  period: Competence;
}

/**
 * Persiste as alocações derivadas de uma receita (idempotente).
 *
 * Remove as alocações anteriores daquela receita e insere as novas em uma única
 * transação, garantindo que reexecuções não dupliquem alocações (ARCHITECTURE §6.1).
 */
export async function createAllocationsForIncome(
  db: Db,
  userId: UserId,
  sourceTransactionId: TransactionId,
  period: Competence,
  items: AllocationInsert[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(allocations)
      .where(
        and(
          eq(allocations.userId, userId),
          eq(allocations.sourceTransactionId, sourceTransactionId),
        ),
      );
    if (items.length > 0) {
      await tx.insert(allocations).values(
        items.map((item) => ({
          id: newId<"AllocationId">(),
          userId,
          sourceTransactionId,
          targetType: item.targetType,
          targetId: item.targetId,
          amount: item.amount.toDecimal(),
          period,
          transferId: null,
        })),
      );
    }
  });
}

/** Cria uma alocação avulsa (ex.: contribuição para meta vinculada a uma transferência). */
export async function createAllocation(db: Db, input: CreateAllocationInput): Promise<Allocation> {
  const id = newId<"AllocationId">();
  const rows = await db
    .insert(allocations)
    .values({
      id,
      userId: input.userId,
      sourceTransactionId: input.sourceTransactionId,
      transferId: input.transferId,
      targetType: input.targetType,
      targetId: input.targetId,
      amount: input.amount.toDecimal(),
      period: input.period,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError("DB_EMPTY_RESULT", "INSERT de alocação não retornou linha");
  }
  return mapAllocationRow(row);
}

export interface AllocationFilters {
  period?: Competence;
}

/** Lista as alocações do usuário, filtrando por período quando informado. */
export async function listAllocationsByUser(
  db: Db,
  userId: UserId,
  filters: AllocationFilters = {},
): Promise<Allocation[]> {
  const conditions = [eq(allocations.userId, userId)];
  if (filters.period !== undefined) {
    conditions.push(eq(allocations.period, filters.period));
  }
  const rows = await db
    .select()
    .from(allocations)
    .where(and(...conditions));
  return rows.map(mapAllocationRow);
}

/** Soma das alocações do usuário em um período (para o resumo alocado x não alocado). */
export async function sumAllocatedByPeriod(
  db: Db,
  userId: UserId,
  period: Competence,
): Promise<Money> {
  const rows = await db
    .select({ total: sql<string>`coalesce(sum(${allocations.amount}), 0)::text` })
    .from(allocations)
    .where(and(eq(allocations.userId, userId), eq(allocations.period, period)));
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Busca uma alocação pelo id, apenas se pertencer ao usuário. */
export async function findAllocationByIdForUser(
  db: Db,
  userId: UserId,
  id: AllocationId,
): Promise<Allocation | null> {
  const rows = await db
    .select()
    .from(allocations)
    .where(and(eq(allocations.userId, userId), eq(allocations.id, id)));
  const row = rows[0];
  return row ? mapAllocationRow(row) : null;
}

export interface AllocationPatch {
  sourceTransactionId?: TransactionId | null;
  transferId?: TransferId | null;
  targetType?: AllocationTargetType;
  targetId?: string | null;
  amount?: Money;
  period?: Competence;
}

/** Atualiza campos de uma alocação. Retorna `null` se não existir ou não pertencer ao usuário. */
export async function updateAllocation(
  db: Db,
  userId: UserId,
  id: AllocationId,
  patch: AllocationPatch,
): Promise<Allocation | null> {
  const set: Partial<typeof allocations.$inferInsert> = {};
  if (patch.sourceTransactionId !== undefined) set.sourceTransactionId = patch.sourceTransactionId;
  if (patch.transferId !== undefined) set.transferId = patch.transferId;
  if (patch.targetType !== undefined) set.targetType = patch.targetType;
  if (patch.targetId !== undefined) set.targetId = patch.targetId;
  if (patch.amount !== undefined) set.amount = patch.amount.toDecimal();
  if (patch.period !== undefined) set.period = patch.period;

  if (Object.keys(set).length === 0) {
    return findAllocationByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(allocations)
    .set(set)
    .where(and(eq(allocations.userId, userId), eq(allocations.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapAllocationRow(row) : null;
}

/** Remove (hard delete) uma alocação. Retorna `true` se removeu, `false` se não pertencia ao usuário. */
export async function deleteAllocation(db: Db, userId: UserId, id: AllocationId): Promise<boolean> {
  const rows = await db
    .delete(allocations)
    .where(and(eq(allocations.userId, userId), eq(allocations.id, id)))
    .returning({ id: allocations.id });
  return rows.length > 0;
}

/** Remove todas as alocações derivadas de uma receita (usado ao cancelar/editar a receita). */
export async function removeAllocationsForIncome(
  db: Db,
  userId: UserId,
  sourceTransactionId: TransactionId,
): Promise<void> {
  await db
    .delete(allocations)
    .where(
      and(eq(allocations.userId, userId), eq(allocations.sourceTransactionId, sourceTransactionId)),
    );
}
