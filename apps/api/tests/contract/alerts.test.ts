import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { asId } from "@oncontrol/domain-types";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface IdDto {
  id: string;
}

interface AlertDto {
  id: string;
  type: string;
  severity: string;
  title: string;
  message: string;
  accountId: string | null;
  creditCardId: string | null;
  categoryId: string | null;
  installmentPlanId: string | null;
  recurringRuleId: string | null;
  period: string | null;
  amount: string | null;
  percent: string | null;
}

interface AlertsResponseDto {
  period: string;
  alerts: AlertDto[];
}

describe("alerts", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function createCategory(cookie: string, name: string) {
    const res = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name },
    });
    return res.json<IdDto>();
  }

  async function createAccount(
    cookie: string,
    name: string,
    type = "CHECKING",
    initialBalance = "0",
    extra: Record<string, unknown> = {},
  ) {
    const res = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name, type, initialBalance, ...extra },
    });
    return res.json<IdDto>();
  }

  async function createCreditCard(cookie: string, name: string, limitAmount: string) {
    const res = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie },
      payload: { name, limitAmount, closingDay: 5, dueDay: 15 },
    });
    return res.json<IdDto>();
  }

  async function createInstrument(
    cookie: string,
    name: string,
    type = "PIX",
    extra: { accountId?: string; creditCardId?: string } = {},
  ) {
    const res = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name, type, ...extra },
    });
    return res.json<IdDto>();
  }

  async function createIncome(
    cookie: string,
    amount: string,
    accountId: string,
    overrides: Record<string, unknown> = {},
  ) {
    return app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount,
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        accountId,
        ...overrides,
      },
    });
  }

  async function createExpense(
    cookie: string,
    amount: string,
    body: {
      categoryId?: string;
      paymentInstrumentId?: string;
      accountId?: string;
      status?: string;
      competenceDate?: string;
      transactionDate?: string;
      description?: string;
      recurringRuleId?: string;
    },
  ) {
    return app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: body.description ?? "Despesa",
        amount,
        transactionDate: body.transactionDate ?? "2026-08-15",
        competenceDate: body.competenceDate ?? "2026-08",
        status: body.status ?? "REALIZED",
        categoryId: body.categoryId ?? null,
        paymentInstrumentId: body.paymentInstrumentId ?? null,
        accountId: body.accountId ?? null,
        ...(body.recurringRuleId !== undefined ? { recurringRuleId: body.recurringRuleId } : {}),
      },
    });
  }

  it("AL-001: emite INSUFFICIENT_BALANCE CRITICAL quando reservas excedem o saldo", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente", "CHECKING", "0");
    const category = await createCategory(cookie, "Moradia");
    const instrument = await createInstrument(cookie, "Débito", "AUTOMATIC_DEBIT", {
      accountId: account.id,
    });

    await createExpense(cookie, "500", {
      categoryId: category.id,
      paymentInstrumentId: instrument.id,
      accountId: account.id,
      status: "CONFIRMED",
    });

    const res = await app.inject({
      method: "GET",
      url: "/alerts?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<AlertsResponseDto>();
    const alert = dto.alerts.find((a) => a.type === "INSUFFICIENT_BALANCE");
    expect(alert).toBeDefined();
    expect(alert?.severity).toBe("CRITICAL");
    expect(alert?.accountId).toBe(account.id);
    expect(alert?.amount).toBe("-500.0000");
  });

  it("AL-002: emite INVOICE_OVER_LIMIT quando a fatura aberta excede o limite do cartão", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Cartão", "1000");
    const cardInstrument = await createInstrument(cookie, "Cartão Visa", "CREDIT_CARD", {
      creditCardId: card.id,
    });
    const category = await createCategory(cookie, "Eletrônicos");

    await createExpense(cookie, "1200", {
      categoryId: category.id,
      paymentInstrumentId: cardInstrument.id,
      transactionDate: "2026-08-03",
      competenceDate: "2026-08",
    });

    const res = await app.inject({
      method: "GET",
      url: "/alerts?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<AlertsResponseDto>();
    const alert = dto.alerts.find((a) => a.type === "INVOICE_OVER_LIMIT");
    expect(alert).toBeDefined();
    expect(alert?.severity).toBe("WARNING");
    expect(alert?.creditCardId).toBe(card.id);
    expect(alert?.amount).toBe("1200.0000");
  });

  it("AL-003: emite OVER_ALLOCATION quando alocações FIXED excedem a receita", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");

    await app.inject({
      method: "POST",
      url: "/allocation-rules",
      headers: { cookie },
      payload: { targetType: "RESERVE", allocationType: "FIXED", allocationValue: "1500" },
    });

    await createIncome(cookie, "1000", account.id);

    const res = await app.inject({
      method: "GET",
      url: "/alerts?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<AlertsResponseDto>();
    const alert = dto.alerts.find((a) => a.type === "OVER_ALLOCATION");
    expect(alert).toBeDefined();
    expect(alert?.severity).toBe("WARNING");
    expect(alert?.period).toBe("2026-08");
    expect(alert?.amount).toBe("500.0000");
  });

  it("AL-004: emite BUDGET_THRESHOLD WARNING/CRITICAL conforme o consumo da categoria", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const categoryWarning = await createCategory(cookie, "Lazer");
    const categoryCritical = await createCategory(cookie, "Mercado");
    const instrument = await createInstrument(cookie, "Pix", "PIX", {
      accountId: account.id,
    });

    // Orçamento WARNING: 100 planejado, 85 realizado (85%).
    await app.inject({
      method: "POST",
      url: "/budgets",
      headers: { cookie },
      payload: { period: "2026-08", categoryId: categoryWarning.id, plannedAmount: "100" },
    });
    await createExpense(cookie, "85", {
      categoryId: categoryWarning.id,
      paymentInstrumentId: instrument.id,
      accountId: account.id,
    });

    // Orçamento CRITICAL: 100 planejado, 100 realizado (100%).
    await app.inject({
      method: "POST",
      url: "/budgets",
      headers: { cookie },
      payload: { period: "2026-08", categoryId: categoryCritical.id, plannedAmount: "100" },
    });
    await createExpense(cookie, "100", {
      categoryId: categoryCritical.id,
      paymentInstrumentId: instrument.id,
      accountId: account.id,
    });

    const res = await app.inject({
      method: "GET",
      url: "/alerts?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<AlertsResponseDto>();

    const warningAlert = dto.alerts.find(
      (a) => a.type === "BUDGET_THRESHOLD" && a.categoryId === categoryWarning.id,
    );
    expect(warningAlert?.severity).toBe("WARNING");
    expect(warningAlert?.percent).toBe("85.00");

    const criticalAlert = dto.alerts.find(
      (a) => a.type === "BUDGET_THRESHOLD" && a.categoryId === categoryCritical.id,
    );
    expect(criticalAlert?.severity).toBe("CRITICAL");
    expect(criticalAlert?.percent).toBe("100.00");
  });

  it("AL-005: emite BENEFIT_ACCELERATED_SPENDING quando saldo de benefício zera com gasto no mês", async () => {
    const { cookie } = await registerUser(app);
    const benefit = await createAccount(cookie, "Vale Alimentação", "BENEFIT", "0", {
      benefitCreditDay: 1,
    });
    const category = await createCategory(cookie, "Mercado");
    const benefitCard = await createInstrument(cookie, "Cartão VA", "BENEFIT_CARD", {
      accountId: benefit.id,
    });

    // Creditou 100 e gastou 100 no mesmo período → saldo 0, ritmo de gasto > 0.
    await createIncome(cookie, "100", benefit.id, { description: "Crédito VA" });
    await createExpense(cookie, "100", {
      categoryId: category.id,
      paymentInstrumentId: benefitCard.id,
    });

    const res = await app.inject({
      method: "GET",
      url: "/alerts?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<AlertsResponseDto>();
    const alert = dto.alerts.find((a) => a.type === "BENEFIT_ACCELERATED_SPENDING");
    expect(alert).toBeDefined();
    expect(alert?.severity).toBe("WARNING");
    expect(alert?.accountId).toBe(benefit.id);
  });

  it("AL-006: emite INSTALLMENT_ENDING quando um plano termina dentro de 2 meses", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Eletrônicos");
    const instrument = await createInstrument(cookie, "Pix", "PIX", {
      accountId: (await createAccount(cookie, "Conta")).id,
    });

    await app.inject({
      method: "POST",
      url: "/installment-plans",
      headers: { cookie },
      payload: {
        description: "TV avista",
        categoryId: category.id,
        totalAmount: "100",
        purchaseDate: "2026-08-01",
        startDate: "2026-08-01",
        legs: [
          {
            paymentInstrumentId: instrument.id,
            financedAmount: "100",
            installmentCount: 1,
            firstCompetenceDate: "2026-08",
            firstDueDate: "2026-08-10",
          },
        ],
      },
    });

    const res = await app.inject({
      method: "GET",
      url: "/alerts?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<AlertsResponseDto>();
    const alert = dto.alerts.find((a) => a.type === "INSTALLMENT_ENDING");
    expect(alert).toBeDefined();
    expect(alert?.severity).toBe("INFO");
    expect(alert?.installmentPlanId).not.toBeNull();
    expect(alert?.period).toBe("2026-08");
  });

  it("AL-007: emite RECURRING_COST_INCREASE quando regra VARIABLE sobe > 20% vs mês anterior", async () => {
    const { cookie, user } = await registerUser(app);
    const category = await createCategory(cookie, "Serviços");
    const instrument = await createInstrument(cookie, "Pix", "PIX", {
      accountId: (await createAccount(cookie, "Conta")).id,
    });

    const ruleRes = await app.inject({
      method: "POST",
      url: "/recurring-rules",
      headers: { cookie },
      payload: {
        description: "Internet",
        categoryId: category.id,
        frequency: "MONTHLY",
        amountMode: "VARIABLE",
        expectedAmount: "100",
        startDate: "2026-07-01",
        dueDay: 10,
        paymentInstrumentId: instrument.id,
      },
    });
    expect(ruleRes.statusCode).toBe(201);
    const rule = ruleRes.json<IdDto>();

    // Insere transações REALIZED diretamente (esquema bruto) para evitar dependência
    // do worker de recorrência — a regra existe, mas só a materialização manual
    // cria lançamentos com o vínculo `recurringRuleId`.
    await app.db.insert((await import("@oncontrol/db")).transactions).values([
      {
        id: crypto.randomUUID(),
        userId: user.id,
        nature: "EXPENSE",
        description: "Internet",
        amount: "80",
        transactionDate: "2026-07-10",
        competenceDate: "2026-07",
        dueDate: "2026-07-10",
        settledAt: new Date(),
        status: "REALIZED",
        accountId: null,
        incomeSourceId: null,
        paymentInstrumentId: instrument.id,
        categoryId: category.id,
        isEssential: false,
        isCostOfLiving: false,
        isPlanned: false,
        tags: [],
        notes: null,
        reversalOfId: null,
        invoiceId: null,
        recurringRuleId: asId<"RecurringRuleId">(rule.id),
        installmentId: null,
        recurrenceKey: "2026-07",
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        nature: "EXPENSE",
        description: "Internet",
        amount: "120",
        transactionDate: "2026-08-10",
        competenceDate: "2026-08",
        dueDate: "2026-08-10",
        settledAt: new Date(),
        status: "REALIZED",
        accountId: null,
        incomeSourceId: null,
        paymentInstrumentId: instrument.id,
        categoryId: category.id,
        isEssential: false,
        isCostOfLiving: false,
        isPlanned: false,
        tags: [],
        notes: null,
        reversalOfId: null,
        invoiceId: null,
        recurringRuleId: asId<"RecurringRuleId">(rule.id),
        installmentId: null,
        recurrenceKey: "2026-08",
      },
    ]);

    const res = await app.inject({
      method: "GET",
      url: "/alerts?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<AlertsResponseDto>();
    const alert = dto.alerts.find((a) => a.type === "RECURRING_COST_INCREASE");
    expect(alert).toBeDefined();
    expect(alert?.severity).toBe("WARNING");
    expect(alert?.recurringRuleId).toBe(rule.id);
    expect(alert?.amount).toBe("40.0000");
  });

  it("exige autenticação (401 sem cookie)", async () => {
    const res = await app.inject({ method: "GET", url: "/alerts?period=2026-08" });
    expect(res.statusCode).toBe(401);
  });
});
