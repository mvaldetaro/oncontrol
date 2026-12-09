import { and, eq } from "drizzle-orm";

import { InvariantViolationError, Money, asId, newId } from "@oncontrol/domain-types";
import type { AccountId, CreditCard, CreditCardId, UserId } from "@oncontrol/domain-types";

import type { Db } from "../client";
import { creditCards } from "../schema";

type CreditCardRow = typeof creditCards.$inferSelect;

/** Mapeia uma linha de `credit_cards` para a entidade de domínio {@link CreditCard}. */
function mapCreditCardRow(row: CreditCardRow): CreditCard {
  return {
    id: asId<"CreditCardId">(row.id),
    userId: asId<"UserId">(row.userId),
    name: row.name,
    institution: row.institution,
    limitAmount: Money.fromDecimal(row.limitAmount),
    closingDay: row.closingDay,
    dueDay: row.dueDay,
    defaultSettlementAccountId: row.defaultSettlementAccountId
      ? asId<"AccountId">(row.defaultSettlementAccountId)
      : null,
    isActive: row.isActive,
  };
}

export interface CreateCreditCardInput {
  userId: UserId;
  name: string;
  institution: string | null;
  limitAmount: Money;
  closingDay: number;
  dueDay: number;
  defaultSettlementAccountId: AccountId | null;
}

export interface CreditCardPatch {
  name?: string;
  institution?: string | null;
  limitAmount?: Money;
  closingDay?: number;
  dueDay?: number;
  defaultSettlementAccountId?: AccountId | null;
  isActive?: boolean;
}

/** Lista os cartões de crédito do usuário. */
export async function listCreditCardsByUser(db: Db, userId: UserId): Promise<CreditCard[]> {
  const rows = await db.select().from(creditCards).where(eq(creditCards.userId, userId));
  return rows.map(mapCreditCardRow);
}

/** Busca um cartão de crédito pelo id, apenas se pertencer ao usuário. */
export async function findCreditCardByIdForUser(
  db: Db,
  userId: UserId,
  id: CreditCardId,
): Promise<CreditCard | null> {
  const rows = await db
    .select()
    .from(creditCards)
    .where(and(eq(creditCards.userId, userId), eq(creditCards.id, id)));
  const row = rows[0];
  return row ? mapCreditCardRow(row) : null;
}

/** Cria um cartão de crédito. */
export async function createCreditCard(db: Db, input: CreateCreditCardInput): Promise<CreditCard> {
  const id = newId<"CreditCardId">();
  const rows = await db
    .insert(creditCards)
    .values({
      id,
      userId: input.userId,
      name: input.name,
      institution: input.institution,
      limitAmount: input.limitAmount.toDecimal(),
      closingDay: input.closingDay,
      dueDay: input.dueDay,
      defaultSettlementAccountId: input.defaultSettlementAccountId,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError("DB_EMPTY_RESULT", "INSERT de cartão não retornou linha");
  }
  return mapCreditCardRow(row);
}

/** Atualiza um cartão de crédito. Retorna `null` se não existir ou não pertencer ao usuário. */
export async function updateCreditCard(
  db: Db,
  userId: UserId,
  id: CreditCardId,
  patch: CreditCardPatch,
): Promise<CreditCard | null> {
  const set: Partial<typeof creditCards.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.institution !== undefined) set.institution = patch.institution;
  if (patch.limitAmount !== undefined) set.limitAmount = patch.limitAmount.toDecimal();
  if (patch.closingDay !== undefined) set.closingDay = patch.closingDay;
  if (patch.dueDay !== undefined) set.dueDay = patch.dueDay;
  if (patch.defaultSettlementAccountId !== undefined) {
    set.defaultSettlementAccountId = patch.defaultSettlementAccountId;
  }
  if (patch.isActive !== undefined) set.isActive = patch.isActive;

  if (Object.keys(set).length === 0) {
    return findCreditCardByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(creditCards)
    .set(set)
    .where(and(eq(creditCards.userId, userId), eq(creditCards.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapCreditCardRow(row) : null;
}
