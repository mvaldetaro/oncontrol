import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface IdDto {
  id: string;
}

interface DashboardDto {
  period: string;
  view: string;
  incomeRealized: string;
  incomePlanned: string;
  consumptionExpenses: string;
  costOfLiving: string;
  essentialExpenses: string;
  nonEssentialExpenses: string;
  allocatedToGoalsInvestments: string;
  invoicesDue: string;
  automaticDebits: string;
  freeBalance: string;
  projectedSurplus: string;
  realizedSurplus: string;
  allocationRate: string;
}

interface AnnualDto {
  year: string;
  months: Array<{
    period: string;
    incomeRealized: string;
    consumptionExpenses: string;
    costOfLiving: string;
    realizedSurplus: string;
  }>;
}

interface FutureCommitmentsDto {
  totalCommitted: string;
  items: Array<{ id: string; amount: string; competenceDate: string; status: string }>;
}

interface PaymentMethodsDto {
  period: string;
  total: string;
  breakdown: Array<{ method: string; amount: string; percent: string }>;
}

interface BenefitsDto {
  period: string;
  accounts: Array<{
    accountId: string;
    name: string;
    creditReceived: string;
    spent: string;
    currentBalance: string;
    percentUsed: string;
  }>;
}

interface CashNeedsDto {
  accounts: Array<{
    accountId: string;
    balance: string;
    reservedBalance: string;
    freeBalance: string;
  }>;
}

describe("reporting", () => {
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
  ) {
    const res = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name, type, initialBalance },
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
    categoryId: string,
    paymentInstrumentId: string,
    overrides: Record<string, unknown> = {},
  ) {
    return app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Despesa",
        amount,
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        categoryId,
        paymentInstrumentId,
        ...overrides,
      },
    });
  }

  it("consolida o dashboard mensal (competence) com os indicadores canônicos", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Moradia");
    const instrument = await createInstrument(cookie, "Pix");

    await app.inject({
      method: "POST",
      url: "/allocation-rules",
      headers: { cookie },
      payload: { targetType: "RESERVE", allocationType: "FIXED", allocationValue: "1000" },
    });

    await createIncome(cookie, "6000", account.id);

    await createExpense(cookie, "1000", category.id, instrument.id, {
      accountId: account.id,
      isEssential: true,
      isCostOfLiving: true,
      description: "Aluguel",
    });
    await createExpense(cookie, "500", category.id, instrument.id, {
      accountId: account.id,
      description: "Lazer",
    });

    const res = await app.inject({
      method: "GET",
      url: "/dashboard?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<DashboardDto>();

    expect(dto.incomeRealized).toBe("6000.0000");
    expect(dto.consumptionExpenses).toBe("1500.0000");
    expect(dto.costOfLiving).toBe("1000.0000");
    expect(dto.essentialExpenses).toBe("1000.0000");
    expect(dto.nonEssentialExpenses).toBe("500.0000");
    expect(dto.allocatedToGoalsInvestments).toBe("1000.0000");
    expect(dto.realizedSurplus).toBe("4500.0000");
    expect(dto.allocationRate).toBe("16.66");
  });

  it("distingue visão de competência da visão de caixa (RN-018)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");

    await createIncome(cookie, "3000", account.id, {
      transactionDate: "2026-08-10",
      competenceDate: "2026-07",
    });

    const competence = await app.inject({
      method: "GET",
      url: "/dashboard?period=2026-07&view=competence",
      headers: { cookie },
    });
    expect(competence.json<DashboardDto>().incomeRealized).toBe("3000.0000");

    const cash = await app.inject({
      method: "GET",
      url: "/dashboard?period=2026-08&view=cash",
      headers: { cookie },
    });
    expect(cash.json<DashboardDto>().incomeRealized).toBe("3000.0000");

    const cashWrongPeriod = await app.inject({
      method: "GET",
      url: "/dashboard?period=2026-07&view=cash",
      headers: { cookie },
    });
    expect(cashWrongPeriod.json<DashboardDto>().incomeRealized).toBe("0.0000");
  });

  it("consolida a visão anual por mês (RF-038)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Moradia");
    const instrument = await createInstrument(cookie, "Pix");

    await createIncome(cookie, "5000", account.id);
    await createExpense(cookie, "800", category.id, instrument.id, {
      accountId: account.id,
      isCostOfLiving: true,
    });

    const res = await app.inject({
      method: "GET",
      url: "/reports/annual?year=2026",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<AnnualDto>();

    expect(dto.months).toHaveLength(12);
    const august = dto.months.find((month) => month.period === "2026-08");
    expect(august?.incomeRealized).toBe("5000.0000");
    expect(august?.consumptionExpenses).toBe("800.0000");
    expect(august?.costOfLiving).toBe("800.0000");
    expect(august?.realizedSurplus).toBe("4200.0000");
  });

  it("lista compromissos futuros a partir de uma competência (RF-039)", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Eletrônicos");
    const instrument = await createInstrument(cookie, "Pix");

    await app.inject({
      method: "POST",
      url: "/installment-plans",
      headers: { cookie },
      payload: {
        description: "TV",
        categoryId: category.id,
        totalAmount: "1200",
        purchaseDate: "2026-08-01",
        startDate: "2026-08-01",
        legs: [
          {
            paymentInstrumentId: instrument.id,
            financedAmount: "1200",
            installmentCount: 12,
            firstCompetenceDate: "2026-08",
            firstDueDate: "2026-08-10",
          },
        ],
      },
    });

    const res = await app.inject({
      method: "GET",
      url: "/reports/future-commitments?from=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<FutureCommitmentsDto>();

    expect(dto.items).toHaveLength(12);
    expect(dto.totalCommitted).toBe("1200.0000");
    expect(dto.items.every((item) => item.status === "PLANNED")).toBe(true);
  });

  it("agrupa despesas por meio de pagamento (RF-040)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Alimentação");
    const pix = await createInstrument(cookie, "Pix");
    const debit = await createInstrument(cookie, "Débito", "DEBIT");

    await createExpense(cookie, "200", category.id, pix.id, { accountId: account.id });
    await createExpense(cookie, "300", category.id, debit.id, { accountId: account.id });

    const res = await app.inject({
      method: "GET",
      url: "/reports/payment-methods?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<PaymentMethodsDto>();

    expect(dto.total).toBe("500.0000");
    const byMethod = new Map(dto.breakdown.map((item) => [item.method, item.amount]));
    expect(byMethod.get("PIX")).toBe("200.0000");
    expect(byMethod.get("DEBITO")).toBe("300.0000");
  });

  it("reporta a utilização de benefício por conta (RF-041)", async () => {
    const { cookie } = await registerUser(app);
    const benefit = await createAccount(cookie, "Vale Alimentação", "BENEFIT");
    const category = await createCategory(cookie, "Mercado");
    const benefitCard = await createInstrument(cookie, "Cartão VA", "BENEFIT_CARD", {
      accountId: benefit.id,
    });

    await createIncome(cookie, "800", benefit.id, { description: "Crédito VA" });
    await createExpense(cookie, "120", category.id, benefitCard.id);

    const res = await app.inject({
      method: "GET",
      url: "/reports/benefits?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<BenefitsDto>();

    expect(dto.accounts).toHaveLength(1);
    const usage = dto.accounts[0];
    expect(usage?.creditReceived).toBe("800.0000");
    expect(usage?.spent).toBe("120.0000");
    expect(usage?.currentBalance).toBe("680.0000");
    expect(usage?.percentUsed).toBe("15.00");
  });

  it("calcula necessidade de caixa por conta (saldo livre — RF-030/RF-031/CA-015)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente", "CHECKING", "3000");
    const category = await createCategory(cookie, "Moradia");
    const instrument = await createInstrument(cookie, "Débito automático", "AUTOMATIC_DEBIT");

    await createExpense(cookie, "900", category.id, instrument.id, {
      accountId: account.id,
      status: "CONFIRMED",
    });

    const res = await app.inject({
      method: "GET",
      url: "/reports/cash-needs",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const dto = res.json<CashNeedsDto>();

    expect(dto.accounts).toHaveLength(1);
    const needs = dto.accounts[0];
    expect(needs?.balance).toBe("3000.0000");
    expect(needs?.reservedBalance).toBe("900.0000");
    expect(needs?.freeBalance).toBe("2100.0000");
  });

  it("exige o parâmetro period no dashboard (400)", async () => {
    const { cookie } = await registerUser(app);
    const res = await app.inject({ method: "GET", url: "/dashboard", headers: { cookie } });
    expect(res.statusCode).toBe(400);
  });
});
