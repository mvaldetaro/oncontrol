import { and, eq } from "drizzle-orm";

import {
  InvariantViolationError,
  Money,
  asISODate,
  asId,
  newId,
  toDateTimeString,
} from "@oncontrol/domain-types";
import type {
  Account,
  AccountCategoryRestriction,
  AccountId,
  AccountType,
  CategoryId,
  ISODateString,
  RestrictionMode,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { accountCategoryRestrictions, accounts } from "../schema";

type AccountRow = typeof accounts.$inferSelect;

/** Mapeia uma linha de `accounts` para a entidade de domínio {@link Account}. */
function mapAccountRow(row: AccountRow): Account {
  return {
    id: asId<"AccountId">(row.id),
    userId: asId<"UserId">(row.userId),
    name: row.name,
    type: row.type as AccountType,
    institution: row.institution,
    currency: row.currency,
    initialBalance: Money.fromDecimal(row.initialBalance),
    isRestricted: row.isRestricted,
    isActive: row.isActive,
    benefitPayingSource: row.benefitPayingSource,
    benefitCreditDay: row.benefitCreditDay,
    benefitExpiresAt: row.benefitExpiresAt === null ? null : asISODate(row.benefitExpiresAt),
    createdAt: toDateTimeString(row.createdAt),
    updatedAt: toDateTimeString(row.updatedAt),
  };
}

export interface CreateAccountInput {
  userId: UserId;
  name: string;
  type: AccountType;
  institution: string | null;
  currency: string;
  initialBalance: Money;
  isRestricted: boolean;
  benefitPayingSource: string | null;
  benefitCreditDay: number | null;
  benefitExpiresAt: ISODateString | null;
}

export type AccountPatch = Partial<Omit<CreateAccountInput, "userId">> & { isActive?: boolean };

/** Lista as contas do usuário. */
export async function listAccountsByUser(db: Db, userId: UserId): Promise<Account[]> {
  const rows = await db.select().from(accounts).where(eq(accounts.userId, userId));
  return rows.map(mapAccountRow);
}

/** Busca uma conta pelo id, apenas se pertencer ao usuário. */
export async function findAccountByIdForUser(
  db: Db,
  userId: UserId,
  id: AccountId,
): Promise<Account | null> {
  const rows = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.id, id)));
  const row = rows[0];
  return row ? mapAccountRow(row) : null;
}

/** Cria uma conta (incluindo campos de benefício, usados quando `type === "BENEFIT"`). */
export async function createAccount(db: Db, input: CreateAccountInput): Promise<Account> {
  const id = newId<"AccountId">();
  const rows = await db
    .insert(accounts)
    .values({
      id,
      userId: input.userId,
      name: input.name,
      type: input.type,
      institution: input.institution,
      currency: input.currency,
      initialBalance: input.initialBalance.toDecimal(),
      isRestricted: input.isRestricted,
      benefitPayingSource: input.benefitPayingSource,
      benefitCreditDay: input.benefitCreditDay,
      benefitExpiresAt: input.benefitExpiresAt,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError("DB_EMPTY_RESULT", "INSERT de conta não retornou linha");
  }
  return mapAccountRow(row);
}

/** Atualiza uma conta do usuário. Retorna `null` se a conta não existir ou não pertencer a ele. */
export async function updateAccount(
  db: Db,
  userId: UserId,
  id: AccountId,
  patch: AccountPatch,
): Promise<Account | null> {
  const set: Partial<typeof accounts.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.type !== undefined) set.type = patch.type;
  if (patch.institution !== undefined) set.institution = patch.institution;
  if (patch.currency !== undefined) set.currency = patch.currency;
  if (patch.initialBalance !== undefined) set.initialBalance = patch.initialBalance.toDecimal();
  if (patch.isRestricted !== undefined) set.isRestricted = patch.isRestricted;
  if (patch.isActive !== undefined) set.isActive = patch.isActive;
  if (patch.benefitPayingSource !== undefined) set.benefitPayingSource = patch.benefitPayingSource;
  if (patch.benefitCreditDay !== undefined) set.benefitCreditDay = patch.benefitCreditDay;
  if (patch.benefitExpiresAt !== undefined) set.benefitExpiresAt = patch.benefitExpiresAt;

  if (Object.keys(set).length === 0) {
    return findAccountByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(accounts)
    .set(set)
    .where(and(eq(accounts.userId, userId), eq(accounts.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapAccountRow(row) : null;
}

/** Lista as restrições por categoria de uma conta. */
export async function listAccountRestrictions(
  db: Db,
  accountId: AccountId,
): Promise<AccountCategoryRestriction[]> {
  const rows = await db
    .select()
    .from(accountCategoryRestrictions)
    .where(eq(accountCategoryRestrictions.accountId, accountId));
  return rows.map((row) => ({
    accountId: asId<"AccountId">(row.accountId),
    categoryId: asId<"CategoryId">(row.categoryId),
    mode: row.mode as RestrictionMode,
  }));
}

/** Substitui as restrições de categoria de uma conta em uma única transação. */
export async function setAccountRestrictions(
  db: Db,
  accountId: AccountId,
  restrictions: { categoryId: CategoryId; mode: RestrictionMode }[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(accountCategoryRestrictions)
      .where(eq(accountCategoryRestrictions.accountId, accountId));
    if (restrictions.length > 0) {
      await tx
        .insert(accountCategoryRestrictions)
        .values(restrictions.map((r) => ({ accountId, categoryId: r.categoryId, mode: r.mode })));
    }
  });
}
