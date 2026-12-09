import { type SQL, and, eq, gte, lte, or } from "drizzle-orm";

import { InvariantViolationError, Money, asISODate, asId, newId } from "@oncontrol/domain-types";
import type {
  AccountId,
  ISODateString,
  TransactionStatus,
  Transfer,
  TransferId,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { transfers } from "../schema";

type TransferRow = typeof transfers.$inferSelect;

/** Mapeia uma linha de `transfers` para a entidade de domínio {@link Transfer}. */
export function mapTransferRow(row: TransferRow): Transfer {
  return {
    id: asId<"TransferId">(row.id),
    userId: asId<"UserId">(row.userId),
    fromAccountId: asId<"AccountId">(row.fromAccountId),
    toAccountId: row.toAccountId === null ? null : asId<"AccountId">(row.toAccountId),
    amount: Money.fromDecimal(row.amount),
    feeAmount: Money.fromDecimal(row.feeAmount),
    date: asISODate(row.date),
    status: row.status as TransactionStatus,
    description: row.description,
  };
}

export interface CreateTransferInput {
  userId: UserId;
  fromAccountId: AccountId;
  /** Nulo em liquidações de fatura (DEC-024). */
  toAccountId: AccountId | null;
  amount: Money;
  feeAmount: Money;
  date: ISODateString;
  status: TransactionStatus;
  description: string | null;
}

export interface TransferFilters {
  accountId?: AccountId;
  startDate?: ISODateString;
  endDate?: ISODateString;
  limit?: number;
}

/** Cria uma transferência entre contas próprias. */
export async function createTransfer(db: Db, input: CreateTransferInput): Promise<Transfer> {
  const id = newId<"TransferId">();
  const rows = await db
    .insert(transfers)
    .values({
      id,
      userId: input.userId,
      fromAccountId: input.fromAccountId,
      toAccountId: input.toAccountId,
      amount: input.amount.toDecimal(),
      feeAmount: input.feeAmount.toDecimal(),
      date: input.date,
      status: input.status,
      description: input.description,
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError(
      "DB_EMPTY_RESULT",
      "INSERT de transferência não retornou linha",
    );
  }
  return mapTransferRow(row);
}

/** Busca uma transferência pelo id, apenas se pertencer ao usuário. */
export async function findTransferByIdForUser(
  db: Db,
  userId: UserId,
  id: TransferId,
): Promise<Transfer | null> {
  const rows = await db
    .select()
    .from(transfers)
    .where(and(eq(transfers.userId, userId), eq(transfers.id, id)));
  const row = rows[0];
  return row ? mapTransferRow(row) : null;
}

/** Lista as transferências do usuário, filtrando por conta (origem ou destino) e período. */
export async function listTransfersByUser(
  db: Db,
  userId: UserId,
  filters: TransferFilters = {},
): Promise<Transfer[]> {
  const conditions: Array<SQL | undefined> = [eq(transfers.userId, userId)];
  if (filters.accountId !== undefined) {
    conditions.push(
      or(
        eq(transfers.fromAccountId, filters.accountId),
        eq(transfers.toAccountId, filters.accountId),
      ),
    );
  }
  if (filters.startDate !== undefined) conditions.push(gte(transfers.date, filters.startDate));
  if (filters.endDate !== undefined) conditions.push(lte(transfers.date, filters.endDate));

  const rows = await db
    .select()
    .from(transfers)
    .where(and(...conditions))
    .limit(filters.limit ?? 50);
  return rows.map(mapTransferRow);
}

export interface TransferPatch {
  fromAccountId?: AccountId;
  toAccountId?: AccountId | null;
  amount?: Money;
  feeAmount?: Money;
  date?: ISODateString;
  status?: TransactionStatus;
  description?: string | null;
}

/** Atualiza campos de uma transferência. Retorna `null` se não existir ou não pertencer ao usuário. */
export async function updateTransfer(
  db: Db,
  userId: UserId,
  id: TransferId,
  patch: TransferPatch,
): Promise<Transfer | null> {
  const set: Partial<typeof transfers.$inferInsert> = {};
  if (patch.fromAccountId !== undefined) set.fromAccountId = patch.fromAccountId;
  if (patch.toAccountId !== undefined) set.toAccountId = patch.toAccountId;
  if (patch.amount !== undefined) set.amount = patch.amount.toDecimal();
  if (patch.feeAmount !== undefined) set.feeAmount = patch.feeAmount.toDecimal();
  if (patch.date !== undefined) set.date = patch.date;
  if (patch.status !== undefined) set.status = patch.status;
  if (patch.description !== undefined) set.description = patch.description;

  if (Object.keys(set).length === 0) {
    return findTransferByIdForUser(db, userId, id);
  }

  const rows = await db
    .update(transfers)
    .set(set)
    .where(and(eq(transfers.userId, userId), eq(transfers.id, id)))
    .returning();
  const row = rows[0];
  return row ? mapTransferRow(row) : null;
}

/** Cancela (soft delete) uma transferência marcando `status = CANCELLED`. */
export async function cancelTransfer(
  db: Db,
  userId: UserId,
  id: TransferId,
): Promise<Transfer | null> {
  return updateTransfer(db, userId, id, { status: "CANCELLED" });
}
