import { and, eq } from "drizzle-orm";

import { InvariantViolationError, Money, asISODate, asId, newId } from "@oncontrol/domain-types";
import type {
  AccountId,
  AllocationRule,
  AllocationRuleId,
  AllocationTargetType,
  AllocationType,
  ISODateString,
  IncomeSourceId,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { allocationRules } from "../schema";

type AllocationRuleRow = typeof allocationRules.$inferSelect;

/** Mapeia uma linha de `allocation_rules` para a entidade {@link AllocationRule}. */
function mapAllocationRuleRow(row: AllocationRuleRow): AllocationRule {
  return {
    id: asId<"AllocationRuleId">(row.id),
    userId: asId<"UserId">(row.userId),
    incomeSourceId: row.incomeSourceId === null ? null : asId<"IncomeSourceId">(row.incomeSourceId),
    sourceAccountId: row.sourceAccountId === null ? null : asId<"AccountId">(row.sourceAccountId),
    targetType: row.targetType as AllocationTargetType,
    targetId: row.targetId,
    allocationType: row.allocationType as AllocationType,
    allocationValue: Money.fromDecimal(row.allocationValue),
    priority: row.priority,
    startsAt: row.startsAt === null ? null : asISODate(row.startsAt),
    endsAt: row.endsAt === null ? null : asISODate(row.endsAt),
    isActive: row.isActive,
  };
}

export interface CreateAllocationRuleInput {
  userId: UserId;
  incomeSourceId: IncomeSourceId | null;
  sourceAccountId: AccountId | null;
  targetType: AllocationTargetType;
  targetId: string | null;
  allocationType: AllocationType;
  allocationValue: Money;
  priority: number;
  startsAt: ISODateString | null;
  endsAt: ISODateString | null;
}

/** Cria uma regra de alocação de receita. */
export async function createAllocationRule(
  db: Db,
  input: CreateAllocationRuleInput,
): Promise<AllocationRule> {
  const id = newId<"AllocationRuleId">();
  const rows = await db
    .insert(allocationRules)
    .values({
      id,
      userId: input.userId,
      incomeSourceId: input.incomeSourceId,
      sourceAccountId: input.sourceAccountId,
      targetType: input.targetType,
      targetId: input.targetId,
      allocationType: input.allocationType,
      allocationValue: input.allocationValue.toDecimal(),
      priority: input.priority,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError(
      "DB_EMPTY_RESULT",
      "INSERT de regra de alocação não retornou linha",
    );
  }
  return mapAllocationRuleRow(row);
}

/** Lista as regras de alocação do usuário. */
export async function listAllocationRulesByUser(db: Db, userId: UserId): Promise<AllocationRule[]> {
  const rows = await db.select().from(allocationRules).where(eq(allocationRules.userId, userId));
  return rows.map(mapAllocationRuleRow);
}

/** Busca uma regra de alocação pelo id, apenas se pertencer ao usuário. */
export async function findAllocationRuleByIdForUser(
  db: Db,
  userId: UserId,
  id: AllocationRuleId,
): Promise<AllocationRule | null> {
  const rows = await db
    .select()
    .from(allocationRules)
    .where(and(eq(allocationRules.userId, userId), eq(allocationRules.id, id)));
  const row = rows[0];
  return row ? mapAllocationRuleRow(row) : null;
}

export interface AllocationRulePatch {
  incomeSourceId?: IncomeSourceId | null;
  sourceAccountId?: AccountId | null;
  targetType?: AllocationTargetType;
  targetId?: string | null;
  allocationType?: AllocationType;
  allocationValue?: Money;
  priority?: number;
  startsAt?: ISODateString | null;
  endsAt?: ISODateString | null;
  isActive?: boolean;
}

/** Atualiza campos de uma regra de alocação. Retorna `null` se não existir ou não pertencer ao usuário. */
export async function updateAllocationRule(
  db: Db,
  userId: UserId,
  id: AllocationRuleId,
  patch: AllocationRulePatch,
): Promise<AllocationRule | null> {
  const set: Partial<typeof allocationRules.$inferInsert> = {};
  if (patch.incomeSourceId !== undefined) set.incomeSourceId = patch.incomeSourceId;
  if (patch.sourceAccountId !== undefined) set.sourceAccountId = patch.sourceAccountId;
  if (patch.targetType !== undefined) set.targetType = patch.targetType;
  if (patch.targetId !== undefined) set.targetId = patch.targetId;
  if (patch.allocationType !== undefined) set.allocationType = patch.allocationType;
  if (patch.allocationValue !== undefined) set.allocationValue = patch.allocationValue.toDecimal();
  if (patch.priority !== undefined) set.priority = patch.priority;
  if (patch.startsAt !== undefined) set.startsAt = patch.startsAt;
  if (patch.endsAt !== undefined) set.endsAt = patch.endsAt;
  if (patch.isActive !== undefined) set.isActive = patch.isActive;

  if (Object.keys(set).length === 0) {
    return findAllocationRuleByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(allocationRules)
    .set(set)
    .where(and(eq(allocationRules.userId, userId), eq(allocationRules.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapAllocationRuleRow(row) : null;
}
