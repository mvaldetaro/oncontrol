import { and, eq } from "drizzle-orm";

import { InvariantViolationError, asId, newId } from "@oncontrol/domain-types";
import type {
  AccountId,
  IncomeSource,
  IncomeSourceId,
  IncomeSourceType,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { incomeSources } from "../schema";

type IncomeSourceRow = typeof incomeSources.$inferSelect;

/** Mapeia uma linha de `income_sources` para a entidade de domínio {@link IncomeSource}. */
function mapIncomeSourceRow(row: IncomeSourceRow): IncomeSource {
  return {
    id: asId<"IncomeSourceId">(row.id),
    userId: asId<"UserId">(row.userId),
    name: row.name,
    type: row.type as IncomeSourceType,
    defaultAccountId: row.defaultAccountId ? asId<"AccountId">(row.defaultAccountId) : null,
    isActive: row.isActive,
  };
}

export interface CreateIncomeSourceInput {
  userId: UserId;
  name: string;
  type: IncomeSourceType;
  defaultAccountId: AccountId | null;
}

export type IncomeSourcePatch = Partial<Omit<CreateIncomeSourceInput, "userId">> & {
  isActive?: boolean;
};

/** Lista as fontes de receita do usuário. */
export async function listIncomeSourcesByUser(db: Db, userId: UserId): Promise<IncomeSource[]> {
  const rows = await db.select().from(incomeSources).where(eq(incomeSources.userId, userId));
  return rows.map(mapIncomeSourceRow);
}

/** Busca uma fonte de receita pelo id, apenas se pertencer ao usuário. */
export async function findIncomeSourceByIdForUser(
  db: Db,
  userId: UserId,
  id: IncomeSourceId,
): Promise<IncomeSource | null> {
  const rows = await db
    .select()
    .from(incomeSources)
    .where(and(eq(incomeSources.userId, userId), eq(incomeSources.id, id)));
  const row = rows[0];
  return row ? mapIncomeSourceRow(row) : null;
}

/** Cria uma fonte de receita. */
export async function createIncomeSource(
  db: Db,
  input: CreateIncomeSourceInput,
): Promise<IncomeSource> {
  const id = newId<"IncomeSourceId">();
  const rows = await db
    .insert(incomeSources)
    .values({
      id,
      userId: input.userId,
      name: input.name,
      type: input.type,
      defaultAccountId: input.defaultAccountId,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError(
      "DB_EMPTY_RESULT",
      "INSERT de fonte de receita não retornou linha",
    );
  }
  return mapIncomeSourceRow(row);
}

/** Atualiza uma fonte de receita do usuário. Retorna `null` se não existir ou não pertencer a ele. */
export async function updateIncomeSource(
  db: Db,
  userId: UserId,
  id: IncomeSourceId,
  patch: IncomeSourcePatch,
): Promise<IncomeSource | null> {
  const set: Partial<typeof incomeSources.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.type !== undefined) set.type = patch.type;
  if (patch.defaultAccountId !== undefined) set.defaultAccountId = patch.defaultAccountId;
  if (patch.isActive !== undefined) set.isActive = patch.isActive;

  if (Object.keys(set).length === 0) {
    return findIncomeSourceByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(incomeSources)
    .set(set)
    .where(and(eq(incomeSources.userId, userId), eq(incomeSources.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapIncomeSourceRow(row) : null;
}
