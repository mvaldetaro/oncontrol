import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { listAuditLogsByUser } from "@oncontrol/db";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

/**
 * Auditoria (RNF-004 — Etapa 10).
 *
 * Verifica que as mutações relevantes gravam entradas em `audit_logs` com o
 * usuário, a entidade, a ação, a origem e o id de request.
 */
describe("audit (RNF-004)", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("registra trilha de auditoria ao criar conta e despesa", async () => {
    const { cookie, user } = await registerUser(app);

    const accountRes = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name: "Conta corrente", type: "CHECKING" },
    });
    expect(accountRes.statusCode).toBe(201);
    const account = accountRes.json<{ id: string }>();

    const categoryRes = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name: "Mercado" },
    });
    expect(categoryRes.statusCode).toBe(201);
    const category = categoryRes.json<{ id: string }>();

    const instrumentRes = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name: "Pix", type: "PIX", accountId: account.id },
    });
    expect(instrumentRes.statusCode).toBe(201);
    const instrument = instrumentRes.json<{ id: string }>();

    const expenseRes = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Compra",
        amount: "100",
        transactionDate: "2026-08-10",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
        accountId: account.id,
      },
    });
    expect(expenseRes.statusCode).toBe(201);

    const logs = await listAuditLogsByUser(app.db, user.id);
    const actions = logs.map((log) => `${log.entityType}:${log.action}`);

    expect(actions).toContain("account:CREATE");
    expect(actions).toContain("category:CREATE");
    expect(actions).toContain("transaction:CREATE");

    const accountLog = logs.find((log) => log.entityType === "account");
    expect(accountLog?.userId).toBe(user.id);
    expect(accountLog?.origin).toBe("api");
    expect(accountLog?.requestId).toBeTruthy();
    expect(accountLog?.newValue).toContain("CHECKING");
  });

  it("registra a liquidação de fatura com valor anterior e novo", async () => {
    const { cookie, user } = await registerUser(app);

    const account = await app
      .inject({
        method: "POST",
        url: "/accounts",
        headers: { cookie },
        payload: { name: "Conta corrente", type: "CHECKING" },
      })
      .then((r) => r.json<{ id: string }>());

    const category = await app
      .inject({
        method: "POST",
        url: "/categories",
        headers: { cookie },
        payload: { name: "Mercado" },
      })
      .then((r) => r.json<{ id: string }>());

    const card = await app
      .inject({
        method: "POST",
        url: "/credit-cards",
        headers: { cookie },
        payload: { name: "Nubank", limitAmount: "5000", closingDay: 10, dueDay: 5 },
      })
      .then((r) => r.json<{ id: string }>());

    const instrument = await app
      .inject({
        method: "POST",
        url: "/payment-instruments",
        headers: { cookie },
        payload: { name: "Nubank crédito", type: "CREDIT_CARD", creditCardId: card.id },
      })
      .then((r) => r.json<{ id: string }>());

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

    await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Compra",
        amount: "300",
        transactionDate: "2026-08-03",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
      },
    });

    const invoices = await app
      .inject({ method: "GET", url: `/credit-cards/${card.id}/invoices`, headers: { cookie } })
      .then((r) => r.json<Array<{ id: string }>>());
    const invoice = invoices[0];
    if (invoice === undefined) {
      throw new Error("Fatura ausente");
    }

    const settleRes = await app.inject({
      method: "POST",
      url: `/invoices/${invoice.id}/settle`,
      headers: { cookie },
      payload: { accountId: account.id, date: "2026-09-05" },
    });
    expect(settleRes.statusCode).toBe(200);

    const logs = await listAuditLogsByUser(app.db, user.id);
    const settle = logs.find((log) => log.entityType === "invoice" && log.action === "SETTLE");
    expect(settle).toBeDefined();
    expect(settle?.previousValue).toContain("OPEN");
    expect(settle?.newValue).toContain("PAID");
  });
});
