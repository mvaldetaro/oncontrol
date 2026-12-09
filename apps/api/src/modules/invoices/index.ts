import type { FastifyPluginAsync } from "fastify";

import { settleInvoiceSchema } from "@oncontrol/contracts";
import {
  findAccountByIdForUser,
  findCreditCardByIdForUser,
  findInvoiceByIdForUser,
  listInvoicesByCreditCard,
  listSplitsByTransactionIds,
  listTransactionsByUser,
  settleInvoice,
} from "@oncontrol/db";
import type { Db } from "@oncontrol/db";
import { InvariantViolationError, NotFoundError, asISODate, asId } from "@oncontrol/domain-types";
import type { CreditCardInvoice, UserId } from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";
import { groupSplitsByTransaction, toTransactionDto } from "../../shared/transaction-dto";

function toInvoiceDto(invoice: CreditCardInvoice) {
  return {
    id: invoice.id,
    creditCardId: invoice.creditCardId,
    period: invoice.period,
    closingDate: invoice.closingDate,
    dueDate: invoice.dueDate,
    totalAmount: invoice.totalAmount.toDecimal(),
    status: invoice.status,
    settledByTransferId: invoice.settledByTransferId,
  };
}

/** Monta o DTO da fatura com a composição de lançamentos (RF-028). */
async function toInvoiceDtoWithTransactions(db: Db, userId: UserId, invoice: CreditCardInvoice) {
  const transactions = await listTransactionsByUser(db, userId, {
    invoiceId: invoice.id,
    limit: 100,
  });
  const splits = await listSplitsByTransactionIds(
    db,
    transactions.map((tx) => tx.id),
  );
  const splitsByTx = groupSplitsByTransaction(splits);
  return {
    ...toInvoiceDto(invoice),
    transactions: transactions.map((tx) => toTransactionDto(tx, splitsByTx.get(tx.id) ?? [])),
  };
}

/**
 * Módulo de faturas de cartão de crédito.
 *
 * Expõe a listagem de faturas por cartão (RF-028) e a liquidação da fatura
 * (RF-029 / RN-002): o pagamento é registrado como transferência de saída e
 * nunca como nova despesa.
 */
export const invoicesModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.get<{ Params: { id: string } }>("/credit-cards/:id/invoices", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const creditCardId = asId<"CreditCardId">(request.params.id);

    const card = await findCreditCardByIdForUser(app.db, userId, creditCardId);
    if (card === null) {
      throw new NotFoundError("Cartão de crédito não encontrado");
    }

    const invoices = await listInvoicesByCreditCard(app.db, creditCardId);
    const result = [];
    for (const invoice of invoices) {
      result.push(await toInvoiceDtoWithTransactions(app.db, userId, invoice));
    }
    return result;
  });

  app.post<{ Params: { id: string } }>("/invoices/:id/settle", async (request) => {
    const parsed = settleInvoiceSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);
    const invoiceId = asId<"CreditCardInvoiceId">(request.params.id);

    const invoice = await findInvoiceByIdForUser(app.db, userId, invoiceId);
    if (invoice === null) {
      throw new NotFoundError("Fatura não encontrada");
    }
    if (invoice.status === "PAID") {
      throw new InvariantViolationError("INVOICE_ALREADY_PAID", "Fatura já paga");
    }
    if (invoice.status === "CANCELLED") {
      throw new InvariantViolationError("INVOICE_CANCELLED", "Fatura cancelada não pode ser paga");
    }
    if (invoice.settledByTransferId !== null) {
      throw new InvariantViolationError("INVOICE_ALREADY_SETTLED", "Fatura já liquidada");
    }
    if (!invoice.totalAmount.isPositive()) {
      throw new InvariantViolationError("INVOICE_NOTHING_TO_SETTLE", "Fatura sem valor a pagar");
    }

    const accountId = asId<"AccountId">(body.accountId);
    const account = await findAccountByIdForUser(app.db, userId, accountId);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }

    const { invoice: settledInvoice } = await settleInvoice(app.db, {
      userId,
      invoiceId,
      fromAccountId: accountId,
      amount: invoice.totalAmount,
      date: asISODate(body.date),
      description: `Pagamento da fatura ${invoice.period}`,
    });

    await auditMutation(app, request, {
      entityType: "invoice",
      entityId: settledInvoice.id,
      action: "SETTLE",
      previousValue: { status: "OPEN" },
      newValue: { status: "PAID" },
    });

    return toInvoiceDtoWithTransactions(app.db, userId, settledInvoice);
  });
};
