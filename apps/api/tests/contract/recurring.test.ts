import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  findPaymentInstrumentByIdForUser,
  findRecurringRuleByIdForUser,
  generateRecurringOccurrences,
} from "@oncontrol/db";
import { asCompetence, asId, computeRecurringOccurrences } from "@oncontrol/domain-types";
import type { Competence } from "@oncontrol/domain-types";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface RecurringRuleDto {
  id: string;
  description: string;
  categoryId: string | null;
  frequency: string;
  amountMode: string;
  expectedAmount: string;
  startDate: string;
  endDate: string | null;
  dueDay: number;
  paymentInstrumentId: string | null;
  isEssential: boolean;
  isCostOfLiving: boolean;
  isActive: boolean;
}

interface BalanceDto {
  accountId: string;
  initialBalance: string;
  balance: string;
  reservedBalance: string;
  freeBalance: string;
  currency: string;
}

function first<T>(items: T[]): T {
  const item = items[0];
  if (item === undefined) {
    throw new Error("Esperava ao menos um elemento");
  }
  return item;
}

describe("recurring", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function createAccount(cookie: string, name: string, initialBalance = "0") {
    const res = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name, type: "CHECKING", initialBalance },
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

  async function createAutomaticDebitInstrument(cookie: string, accountId: string) {
    const res = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name: "Débito automático Itaú", type: "AUTOMATIC_DEBIT", accountId },
    });
    return res.json<{ id: string }>();
  }

  async function createRecurringRule(cookie: string, payload: Record<string, unknown>) {
    const res = await app.inject({
      method: "POST",
      url: "/recurring-rules",
      headers: { cookie },
      payload,
    });
    return res;
  }

  async function listRecurringRules(cookie: string) {
    const res = await app.inject({
      method: "GET",
      url: "/recurring-rules",
      headers: { cookie },
    });
    return res.json<RecurringRuleDto[]>();
  }

  async function getBalance(cookie: string, accountId: string) {
    const res = await app.inject({
      method: "GET",
      url: `/accounts/${accountId}/balance`,
      headers: { cookie },
    });
    return res.json<BalanceDto>();
  }

  async function generateForRule(
    userId: string,
    ruleId: string,
    fromCompetence: Competence,
    toCompetence: Competence,
  ): Promise<number> {
    const rule = await findRecurringRuleByIdForUser(
      app.db,
      asId<"UserId">(userId),
      asId<"RecurringRuleId">(ruleId),
    );
    if (rule === null) {
      throw new Error("Regra não encontrada");
    }
    let accountId = null;
    if (rule.paymentInstrumentId !== null) {
      const instrument = await findPaymentInstrumentByIdForUser(
        app.db,
        rule.userId,
        rule.paymentInstrumentId,
      );
      accountId = instrument?.accountId ?? null;
    }
    const occurrences = computeRecurringOccurrences(rule, { fromCompetence, toCompetence });
    return generateRecurringOccurrences(app.db, rule, occurrences, accountId);
  }

  it("CRUD: cria, lista, busca e edita uma despesa recorrente", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Assinaturas");

    const createRes = await createRecurringRule(cookie, {
      description: "Internet",
      categoryId: category.id,
      frequency: "MONTHLY",
      amountMode: "FIXED",
      expectedAmount: "120",
      startDate: "2026-01-01",
      dueDay: 20,
      isEssential: true,
      isCostOfLiving: true,
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.json<RecurringRuleDto>();
    expect(created.description).toBe("Internet");
    expect(created.amountMode).toBe("FIXED");
    expect(created.expectedAmount).toBe("120.0000");
    expect(created.isActive).toBe(true);

    const listed = await listRecurringRules(cookie);
    expect(listed).toHaveLength(1);

    const getRes = await app.inject({
      method: "GET",
      url: `/recurring-rules/${created.id}`,
      headers: { cookie },
    });
    expect(getRes.statusCode).toBe(200);

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/recurring-rules/${created.id}`,
      headers: { cookie },
      payload: { isActive: false },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json<RecurringRuleDto>().isActive).toBe(false);
  });

  it("CA-006/CA-015: débito automático confirmado reserva saldo e reduz o saldo livre", async () => {
    const { cookie, user } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente", "3000");
    const category = await createCategory(cookie, "Assinaturas");
    const instrument = await createAutomaticDebitInstrument(cookie, account.id);

    const createRes = await createRecurringRule(cookie, {
      description: "Internet",
      categoryId: category.id,
      frequency: "MONTHLY",
      amountMode: "FIXED",
      expectedAmount: "120",
      startDate: "2026-01-01",
      dueDay: 20,
      paymentInstrumentId: instrument.id,
      isEssential: true,
      isCostOfLiving: true,
    });
    const rule = createRes.json<RecurringRuleDto>();

    const generated = await generateForRule(
      user.id,
      rule.id,
      asCompetence("2026-08"),
      asCompetence("2026-08"),
    );
    expect(generated).toBe(1);

    const balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("3000.0000");
    expect(balance.reservedBalance).toBe("120.0000");
    expect(balance.freeBalance).toBe("2880.0000");
  });

  it("RNF-010: a geração é idempotente — reexecutar não duplica lançamentos", async () => {
    const { cookie, user } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente", "3000");
    const category = await createCategory(cookie, "Assinaturas");
    const instrument = await createAutomaticDebitInstrument(cookie, account.id);

    const createRes = await createRecurringRule(cookie, {
      description: "Internet",
      categoryId: category.id,
      frequency: "MONTHLY",
      amountMode: "FIXED",
      expectedAmount: "120",
      startDate: "2026-01-01",
      dueDay: 20,
      paymentInstrumentId: instrument.id,
    });
    const rule = createRes.json<RecurringRuleDto>();
    const window = { from: asCompetence("2026-08"), to: asCompetence("2026-09") };

    const firstRun = await generateForRule(user.id, rule.id, window.from, window.to);
    const secondRun = await generateForRule(user.id, rule.id, window.from, window.to);

    expect(firstRun).toBe(2);
    expect(secondRun).toBe(0);

    const txs = await app.inject({ method: "GET", url: "/transactions", headers: { cookie } });
    const expenses = txs.json<Array<{ nature: string }>>().filter((tx) => tx.nature === "EXPENSE");
    expect(expenses).toHaveLength(2);
  });

  it("CA-007: recorrência variável gera ocorrência PLANNED sem reservar saldo", async () => {
    const { cookie, user } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente", "3000");
    const category = await createCategory(cookie, "Moradia");
    const instrument = await createAutomaticDebitInstrument(cookie, account.id);

    const createRes = await createRecurringRule(cookie, {
      description: "Conta de energia",
      categoryId: category.id,
      frequency: "MONTHLY",
      amountMode: "VARIABLE",
      expectedAmount: "200",
      startDate: "2026-01-01",
      dueDay: 10,
      paymentInstrumentId: instrument.id,
    });
    const rule = createRes.json<RecurringRuleDto>();

    const generated = await generateForRule(
      user.id,
      rule.id,
      asCompetence("2026-08"),
      asCompetence("2026-08"),
    );
    expect(generated).toBe(1);

    const txs = await app.inject({ method: "GET", url: "/transactions", headers: { cookie } });
    const expense = first(
      txs.json<Array<{ nature: string; status: string }>>().filter((tx) => tx.nature === "EXPENSE"),
    );
    expect(expense.status).toBe("PLANNED");

    const balance = await getBalance(cookie, account.id);
    expect(balance.reservedBalance).toBe("0.0000");
    expect(balance.freeBalance).toBe("3000.0000");
  });

  it("retorna 404 ao buscar recorrência de outro usuário", async () => {
    const a = await registerUser(app, { email: "rec-a@example.com" });
    const b = await registerUser(app, { email: "rec-b@example.com" });

    const createRes = await createRecurringRule(a.cookie, {
      description: "Internet",
      frequency: "MONTHLY",
      amountMode: "FIXED",
      expectedAmount: "120",
      startDate: "2026-01-01",
      dueDay: 20,
    });
    const rule = createRes.json<RecurringRuleDto>();

    const res = await app.inject({
      method: "GET",
      url: `/recurring-rules/${rule.id}`,
      headers: { cookie: b.cookie },
    });
    expect(res.statusCode).toBe(404);
  });

  it("DELETE desativa uma despesa recorrente (soft delete)", async () => {
    const { cookie } = await registerUser(app);

    const createRes = await createRecurringRule(cookie, {
      description: "Internet",
      frequency: "MONTHLY",
      amountMode: "FIXED",
      expectedAmount: "120",
      startDate: "2026-01-01",
      dueDay: 20,
    });
    const rule = createRes.json<RecurringRuleDto>();

    const del = await app.inject({
      method: "DELETE",
      url: `/recurring-rules/${rule.id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const get = await app.inject({
      method: "GET",
      url: `/recurring-rules/${rule.id}`,
      headers: { cookie },
    });
    expect(get.json<RecurringRuleDto>().isActive).toBe(false);
  });

  it("DELETE retorna 404 para recorrência de outro usuário", async () => {
    const a = await registerUser(app, { email: "rec-del-a@example.com" });
    const b = await registerUser(app, { email: "rec-del-b@example.com" });

    const createRes = await createRecurringRule(a.cookie, {
      description: "Internet",
      frequency: "MONTHLY",
      amountMode: "FIXED",
      expectedAmount: "120",
      startDate: "2026-01-01",
      dueDay: 20,
    });
    const rule = createRes.json<RecurringRuleDto>();

    const del = await app.inject({
      method: "DELETE",
      url: `/recurring-rules/${rule.id}`,
      headers: { cookie: b.cookie },
    });
    expect(del.statusCode).toBe(404);
  });
});
