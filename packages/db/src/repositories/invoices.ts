import { and, asc, eq, ne, sql } from "drizzle-orm";

import {
  InvariantViolationError,
  Money,
  asCompetence,
  asISODate,
  asId,
  newId,
} from "@oncontrol/domain-types";
import type {
  AccountId,
  Competence,
  CreditCardId,
  CreditCardInvoice,
  CreditCardInvoiceId,
  ISODateString,
  InvoiceStatus,
  Transfer,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { creditCardInvoices, creditCards, transactions, transfers } from "../schema";
import { mapTransferRow } from "./transfers";

type InvoiceRow = typeof creditCardInvoices.$inferSelect;

/** Mapeia uma linha de `credit_card_invoices` para a entidade {@link CreditCardInvoice}. */
function mapInvoiceRow(row: InvoiceRow): CreditCardInvoice {
  return {
    id: asId<"CreditCardInvoiceId">(row.id),
    creditCardId: asId<"CreditCardId">(row.creditCardId),
    period: asCompetence(row.period),
    closingDate: asISODate(row.closingDate),
    dueDate: asISODate(row.dueDate),
    totalAmount: Money.fromDecimal(row.totalAmount),
    status: row.status as InvoiceStatus,
    settledByTransferId:
      row.settledByTransferId === null ? null : asId<"TransferId">(row.settledByTransferId),
  };
}

export interface CreateInvoiceInput {
  creditCardId: CreditCardId;
  period: Competence;
  closingDate: ISODateString;
  dueDate: ISODateString;
}

/** Cria uma fatura aberta com total zero (o total é recomputado conforme as compras). */
export async function createInvoice(db: Db, input: CreateInvoiceInput): Promise<CreditCardInvoice> {
  const id = newId<"CreditCardInvoiceId">();
  const rows = await db
    .insert(creditCardInvoices)
    .values({
      id,
      creditCardId: input.creditCardId,
      period: input.period,
      closingDate: input.closingDate,
      dueDate: input.dueDate,
      totalAmount: "0.0000",
      status: "OPEN",
    })
    .returning();
  const row = rows[0];
  if (row === undefined) {
    throw new InvariantViolationError("DB_EMPTY_RESULT", "INSERT de fatura não retornou linha");
  }
  return mapInvoiceRow(row);
}

/** Busca a fatura de um cartão para um período (competência de fechamento). */
export async function findInvoiceByCardAndPeriod(
  db: Db,
  creditCardId: CreditCardId,
  period: Competence,
): Promise<CreditCardInvoice | null> {
  const rows = await db
    .select()
    .from(creditCardInvoices)
    .where(
      and(eq(creditCardInvoices.creditCardId, creditCardId), eq(creditCardInvoices.period, period)),
    );
  const row = rows[0];
  return row ? mapInvoiceRow(row) : null;
}

/** Busca uma fatura pelo id, apenas se o cartão pertencer ao usuário. */
export async function findInvoiceByIdForUser(
  db: Db,
  userId: UserId,
  id: CreditCardInvoiceId,
): Promise<CreditCardInvoice | null> {
  const rows = await db
    .select({ invoice: creditCardInvoices })
    .from(creditCardInvoices)
    .innerJoin(creditCards, eq(creditCardInvoices.creditCardId, creditCards.id))
    .where(and(eq(creditCards.userId, userId), eq(creditCardInvoices.id, id)));
  const row = rows[0];
  return row ? mapInvoiceRow(row.invoice) : null;
}

/** Lista as faturas de um cartão em ordem cronológica de período. */
export async function listInvoicesByCreditCard(
  db: Db,
  creditCardId: CreditCardId,
): Promise<CreditCardInvoice[]> {
  const rows = await db
    .select()
    .from(creditCardInvoices)
    .where(eq(creditCardInvoices.creditCardId, creditCardId))
    .orderBy(asc(creditCardInvoices.period));
  return rows.map(mapInvoiceRow);
}

/**
 * Recalcula o total da fatura como a soma das transações vinculadas
 * (incluindo estornos negativos) e persiste o valor no campo `total_amount`.
 * Transações canceladas (soft delete) não compõem o total.
 */
export async function recomputeInvoiceTotal(
  db: Db,
  invoiceId: CreditCardInvoiceId,
): Promise<Money> {
  const rows = await db
    .select({ total: sql<string>`coalesce(sum(${transactions.amount}), 0)::text` })
    .from(transactions)
    .where(and(eq(transactions.invoiceId, invoiceId), ne(transactions.status, "CANCELLED")));
  const total = Money.fromDecimal(rows[0]?.total ?? "0");
  await db
    .update(creditCardInvoices)
    .set({ totalAmount: total.toDecimal() })
    .where(eq(creditCardInvoices.id, invoiceId));
  return total;
}

export interface SettleInvoiceInput {
  userId: UserId;
  invoiceId: CreditCardInvoiceId;
  fromAccountId: AccountId;
  amount: Money;
  date: ISODateString;
  description: string;
}

/**
 * Liquida a fatura de forma atômica (RNF-002): cria a transferência de saída
 * (sem conta de destino — DEC-024) e marca a fatura como `PAID`.
 */
export async function settleInvoice(
  db: Db,
  input: SettleInvoiceInput,
): Promise<{ transfer: Transfer; invoice: CreditCardInvoice }> {
  const transferId = newId<"TransferId">();
  return db.transaction(async (tx) => {
    const transferRows = await tx
      .insert(transfers)
      .values({
        id: transferId,
        userId: input.userId,
        fromAccountId: input.fromAccountId,
        toAccountId: null,
        amount: input.amount.toDecimal(),
        feeAmount: "0.0000",
        date: input.date,
        status: "REALIZED",
        description: input.description,
      })
      .returning();
    const transferRow = transferRows[0];
    if (transferRow === undefined) {
      throw new InvariantViolationError(
        "DB_EMPTY_RESULT",
        "INSERT de transferência não retornou linha",
      );
    }

    const invoiceRows = await tx
      .update(creditCardInvoices)
      .set({ status: "PAID", settledByTransferId: transferId })
      .where(eq(creditCardInvoices.id, input.invoiceId))
      .returning();
    const invoiceRow = invoiceRows[0];
    if (invoiceRow === undefined) {
      throw new InvariantViolationError("DB_EMPTY_RESULT", "UPDATE de fatura não retornou linha");
    }

    return { transfer: mapTransferRow(transferRow), invoice: mapInvoiceRow(invoiceRow) };
  });
}
