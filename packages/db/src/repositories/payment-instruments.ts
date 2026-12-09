import { and, eq } from "drizzle-orm";

import { InvariantViolationError, asId, newId } from "@oncontrol/domain-types";
import type {
  AccountId,
  CreditCardId,
  PaymentInstrument,
  PaymentInstrumentId,
  PaymentInstrumentType,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { paymentInstruments } from "../schema";

type PaymentInstrumentRow = typeof paymentInstruments.$inferSelect;

/** Mapeia uma linha de `payment_instruments` para a entidade {@link PaymentInstrument}. */
function mapPaymentInstrumentRow(row: PaymentInstrumentRow): PaymentInstrument {
  return {
    id: asId<"PaymentInstrumentId">(row.id),
    userId: asId<"UserId">(row.userId),
    name: row.name,
    type: row.type as PaymentInstrumentType,
    accountId: row.accountId ? asId<"AccountId">(row.accountId) : null,
    creditCardId: row.creditCardId ? asId<"CreditCardId">(row.creditCardId) : null,
    isActive: row.isActive,
  };
}

export interface CreatePaymentInstrumentInput {
  userId: UserId;
  name: string;
  type: PaymentInstrumentType;
  accountId: AccountId | null;
  creditCardId: CreditCardId | null;
}

export interface PaymentInstrumentPatch {
  name?: string;
  accountId?: AccountId | null;
  creditCardId?: CreditCardId | null;
  isActive?: boolean;
}

/** Lista os instrumentos de pagamento do usuário. */
export async function listPaymentInstrumentsByUser(
  db: Db,
  userId: UserId,
): Promise<PaymentInstrument[]> {
  const rows = await db
    .select()
    .from(paymentInstruments)
    .where(eq(paymentInstruments.userId, userId));
  return rows.map(mapPaymentInstrumentRow);
}

/** Busca um instrumento de pagamento pelo id, apenas se pertencer ao usuário. */
export async function findPaymentInstrumentByIdForUser(
  db: Db,
  userId: UserId,
  id: PaymentInstrumentId,
): Promise<PaymentInstrument | null> {
  const rows = await db
    .select()
    .from(paymentInstruments)
    .where(and(eq(paymentInstruments.userId, userId), eq(paymentInstruments.id, id)));
  const row = rows[0];
  return row ? mapPaymentInstrumentRow(row) : null;
}

/** Cria um instrumento de pagamento. */
export async function createPaymentInstrument(
  db: Db,
  input: CreatePaymentInstrumentInput,
): Promise<PaymentInstrument> {
  const id = newId<"PaymentInstrumentId">();
  const rows = await db
    .insert(paymentInstruments)
    .values({
      id,
      userId: input.userId,
      name: input.name,
      type: input.type,
      accountId: input.accountId,
      creditCardId: input.creditCardId,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError(
      "DB_EMPTY_RESULT",
      "INSERT de instrumento não retornou linha",
    );
  }
  return mapPaymentInstrumentRow(row);
}

/** Atualiza um instrumento de pagamento. Retorna `null` se não existir ou não pertencer ao usuário. */
export async function updatePaymentInstrument(
  db: Db,
  userId: UserId,
  id: PaymentInstrumentId,
  patch: PaymentInstrumentPatch,
): Promise<PaymentInstrument | null> {
  const set: Partial<typeof paymentInstruments.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.accountId !== undefined) set.accountId = patch.accountId;
  if (patch.creditCardId !== undefined) set.creditCardId = patch.creditCardId;
  if (patch.isActive !== undefined) set.isActive = patch.isActive;

  if (Object.keys(set).length === 0) {
    return findPaymentInstrumentByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(paymentInstruments)
    .set(set)
    .where(and(eq(paymentInstruments.userId, userId), eq(paymentInstruments.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapPaymentInstrumentRow(row) : null;
}
