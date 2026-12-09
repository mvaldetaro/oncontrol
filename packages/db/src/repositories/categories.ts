import { and, eq } from "drizzle-orm";

import { InvariantViolationError, asId, newId } from "@oncontrol/domain-types";
import type { Category, CategoryId, UserId } from "@oncontrol/domain-types";

import type { Db } from "../client";
import { categories } from "../schema";

type CategoryRow = typeof categories.$inferSelect;

/** Mapeia uma linha de `categories` para a entidade de domínio {@link Category}. */
function mapCategoryRow(row: CategoryRow): Category {
  return {
    id: asId<"CategoryId">(row.id),
    userId: asId<"UserId">(row.userId),
    parentId: row.parentId ? asId<"CategoryId">(row.parentId) : null,
    name: row.name,
    type: row.type,
    isActive: row.isActive,
  };
}

export interface CreateCategoryInput {
  userId: UserId;
  name: string;
  parentId: CategoryId | null;
  type: string | null;
}

export interface CategoryPatch {
  name?: string;
  parentId?: CategoryId | null;
  type?: string | null;
  isActive?: boolean;
}

/** Lista as categorias do usuário. */
export async function listCategoriesByUser(db: Db, userId: UserId): Promise<Category[]> {
  const rows = await db.select().from(categories).where(eq(categories.userId, userId));
  return rows.map(mapCategoryRow);
}

/** Busca uma categoria pelo id, apenas se pertencer ao usuário. */
export async function findCategoryByIdForUser(
  db: Db,
  userId: UserId,
  id: CategoryId,
): Promise<Category | null> {
  const rows = await db
    .select()
    .from(categories)
    .where(and(eq(categories.userId, userId), eq(categories.id, id)));
  const row = rows[0];
  return row ? mapCategoryRow(row) : null;
}

/** Cria uma categoria. */
export async function createCategory(db: Db, input: CreateCategoryInput): Promise<Category> {
  const id = newId<"CategoryId">();
  const rows = await db
    .insert(categories)
    .values({
      id,
      userId: input.userId,
      name: input.name,
      parentId: input.parentId,
      type: input.type,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError("DB_EMPTY_RESULT", "INSERT de categoria não retornou linha");
  }
  return mapCategoryRow(row);
}

/** Atualiza uma categoria do usuário. Retorna `null` se não existir ou não pertencer a ele. */
export async function updateCategory(
  db: Db,
  userId: UserId,
  id: CategoryId,
  patch: CategoryPatch,
): Promise<Category | null> {
  const set: Partial<typeof categories.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.parentId !== undefined) set.parentId = patch.parentId;
  if (patch.type !== undefined) set.type = patch.type;
  if (patch.isActive !== undefined) set.isActive = patch.isActive;

  if (Object.keys(set).length === 0) {
    return findCategoryByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(categories)
    .set(set)
    .where(and(eq(categories.userId, userId), eq(categories.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapCategoryRow(row) : null;
}
