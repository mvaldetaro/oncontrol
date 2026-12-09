import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface InvoiceDto {
  id: string;
  creditCardId: string;
  period: string;
  closingDate: string;
  dueDate: string;
  totalAmount: string;
  status: string;
  settledByTransferId: string | null;
  transactions: Array<{ id: string; description: string; amount: string; nature: string }>;
}

interface BalanceDto {
  accountId: string;
  initialBalance: string;
  balance: string;
  currency: string;
}

/** Retorna o primeiro elemento, falhando de forma explícita se o array for vazio. */
function first<T>(items: T[]): T {
  const item = items[0];
  if (item === undefined) {
    throw new Error("Esperava ao menos um elemento");
  }
  return item;
}

describe("invoices", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function createAccount(cookie: string, name: string, type = "CHECKING") {
    const res = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name, type },
    });
    return res.json<{ id: string }>();
  }

  async function createCategory(cookie: string, name: string) {
    const res = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name },
    });
    return res.json<{ id: string }>();
  }

  async function createCreditCard(cookie: string, name: string, closingDay = 10, dueDay = 5) {
    const res = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie },
      payload: { name, limitAmount: "5000", closingDay, dueDay },
    });
    return res.json<{ id: string }>();
  }

  async function createCreditCardInstrument(cookie: string, name: string, creditCardId: string) {
    const res = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name, type: "CREDIT_CARD", creditCardId },
    });
    return res.json<{ id: string }>();
  }

  async function createExpense(
    cookie: string,
    input: {
      amount: string;
      transactionDate: string;
      categoryId: string;
      paymentInstrumentId: string;
      description: string;
    },
  ) {
    return app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: input.description,
        amount: input.amount,
        transactionDate: input.transactionDate,
        competenceDate: input.transactionDate.slice(0, 7),
        categoryId: input.categoryId,
        paymentInstrumentId: input.paymentInstrumentId,
      },
    });
  }

  async function listInvoices(cookie: string, creditCardId: string) {
    const res = await app.inject({
      method: "GET",
      url: `/credit-cards/${creditCardId}/invoices`,
      headers: { cookie },
    });
    return res.json<InvoiceDto[]>();
  }

  async function getBalance(cookie: string, accountId: string) {
    const res = await app.inject({
      method: "GET",
      url: `/accounts/${accountId}/balance`,
      headers: { cookie },
    });
    return res.json<BalanceDto>();
  }

  it("CA-004: compra no cartão gera despesa e aparece na fatura correspondente", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Mercado");
    const card = await createCreditCard(cookie, "Nubank", 10, 5);
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const res = await createExpense(cookie, {
      amount: "300",
      transactionDate: "2026-08-03",
      categoryId: category.id,
      paymentInstrumentId: instrument.id,
      description: "Compra no mercado",
    });
    expect(res.statusCode).toBe(201);

    const invoices = await listInvoices(cookie, card.id);
    expect(invoices).toHaveLength(1);
    const invoice = first(invoices);
    expect(invoice.period).toBe("2026-08");
    expect(invoice.closingDate).toBe("2026-08-10");
    expect(invoice.dueDate).toBe("2026-09-05");
    expect(invoice.totalAmount).toBe("300.0000");
    expect(invoice.status).toBe("OPEN");
    expect(invoice.transactions).toHaveLength(1);
    expect(invoice.transactions[0]?.description).toBe("Compra no mercado");
    expect(invoice.transactions[0]?.nature).toBe("EXPENSE");
  });

  it("CA-005/CA-014: pagar a fatura reduz a conta e não duplica a despesa", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Mercado");
    const card = await createCreditCard(cookie, "Nubank", 10, 5);
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
      },
    });

    await createExpense(cookie, {
      amount: "300",
      transactionDate: "2026-08-03",
      categoryId: category.id,
      paymentInstrumentId: instrument.id,
      description: "Compra no mercado",
    });

    const invoice = first(await listInvoices(cookie, card.id));

    const before = await getBalance(cookie, account.id);
    expect(before.balance).toBe("1000.0000");

    const settleRes = await app.inject({
      method: "POST",
      url: `/invoices/${invoice.id}/settle`,
      headers: { cookie },
      payload: { accountId: account.id, date: "2026-09-05" },
    });
    expect(settleRes.statusCode).toBe(200);
    expect(settleRes.json<InvoiceDto>().status).toBe("PAID");

    const after = await getBalance(cookie, account.id);
    expect(after.balance).toBe("700.0000");

    // Invariante financeiro: despesa total == valor da compra (não compra + fatura).
    const txs = await app.inject({ method: "GET", url: "/transactions", headers: { cookie } });
    const expenses = txs
      .json<Array<{ nature: string; amount: string }>>()
      .filter((tx) => tx.nature === "EXPENSE");
    const expenseTotal = expenses.reduce((sum, tx) => sum + Number(tx.amount), 0);
    expect(expenseTotal).toBe(300);
  });

  it("estorno de compra no cartão reduz o total da fatura", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Mercado");
    const card = await createCreditCard(cookie, "Nubank", 10, 5);
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const expenseRes = await createExpense(cookie, {
      amount: "300",
      transactionDate: "2026-08-03",
      categoryId: category.id,
      paymentInstrumentId: instrument.id,
      description: "Compra no mercado",
    });
    const expense = expenseRes.json<{ id: string }>();

    await app.inject({
      method: "POST",
      url: `/expenses/${expense.id}/reverse`,
      headers: { cookie },
    });

    const invoice = first(await listInvoices(cookie, card.id));
    expect(invoice.totalAmount).toBe("0.0000");
    expect(invoice.transactions).toHaveLength(2);
  });

  it("rejeita pagar uma fatura já paga (422 INVOICE_ALREADY_PAID)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Mercado");
    const card = await createCreditCard(cookie, "Nubank", 10, 5);
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    await createExpense(cookie, {
      amount: "300",
      transactionDate: "2026-08-03",
      categoryId: category.id,
      paymentInstrumentId: instrument.id,
      description: "Compra no mercado",
    });
    const invoice = first(await listInvoices(cookie, card.id));

    await app.inject({
      method: "POST",
      url: `/invoices/${invoice.id}/settle`,
      headers: { cookie },
      payload: { accountId: account.id, date: "2026-09-05" },
    });

    const res = await app.inject({
      method: "POST",
      url: `/invoices/${invoice.id}/settle`,
      headers: { cookie },
      payload: { accountId: account.id, date: "2026-09-05" },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json<{ code: string }>().code).toBe("INVOICE_ALREADY_PAID");
  });

  it("compra após o fechamento vai para a fatura do mês seguinte", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Mercado");
    const card = await createCreditCard(cookie, "Nubank", 10, 5);
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    await createExpense(cookie, {
      amount: "100",
      transactionDate: "2026-08-03",
      categoryId: category.id,
      paymentInstrumentId: instrument.id,
      description: "Antes do fechamento",
    });
    await createExpense(cookie, {
      amount: "200",
      transactionDate: "2026-08-15",
      categoryId: category.id,
      paymentInstrumentId: instrument.id,
      description: "Depois do fechamento",
    });

    const invoices = await listInvoices(cookie, card.id);
    expect(invoices).toHaveLength(2);
    const august = first(invoices);
    const september = first(invoices.slice(1));
    expect(august.period).toBe("2026-08");
    expect(august.totalAmount).toBe("100.0000");
    expect(september.period).toBe("2026-09");
    expect(september.totalAmount).toBe("200.0000");
  });

  it("retorna 404 ao listar faturas de cartão de outro usuário", async () => {
    const a = await registerUser(app, { email: "invoice-a@example.com" });
    const b = await registerUser(app, { email: "invoice-b@example.com" });
    const cardA = await createCreditCard(a.cookie, "Nubank A");

    const res = await app.inject({
      method: "GET",
      url: `/credit-cards/${cardA.id}/invoices`,
      headers: { cookie: b.cookie },
    });
    expect(res.statusCode).toBe(404);
  });

  it("retorna 404 ao pagar fatura de outro usuário", async () => {
    const a = await registerUser(app, { email: "settle-a@example.com" });
    const b = await registerUser(app, { email: "settle-b@example.com" });

    const accountA = await createAccount(a.cookie, "Conta A");
    const categoryA = await createCategory(a.cookie, "Mercado");
    const cardA = await createCreditCard(a.cookie, "Nubank A");
    const instrumentA = await createCreditCardInstrument(a.cookie, "Nubank A crédito", cardA.id);
    await createExpense(a.cookie, {
      amount: "300",
      transactionDate: "2026-08-03",
      categoryId: categoryA.id,
      paymentInstrumentId: instrumentA.id,
      description: "Compra",
    });

    const invoiceA = first(await listInvoices(a.cookie, cardA.id));

    const res = await app.inject({
      method: "POST",
      url: `/invoices/${invoiceA.id}/settle`,
      headers: { cookie: b.cookie },
      payload: { accountId: accountA.id, date: "2026-09-05" },
    });
    expect(res.statusCode).toBe(404);
  });
});
