import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface IdDto {
  id: string;
}

interface BudgetDto {
  id: string;
  period: string;
  categoryId: string;
  plannedAmount: string;
  realizedAmount: string;
  difference: string;
  consumedPercent: string;
}

describe("budgets", () => {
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

  async function createAccount(cookie: string, name: string) {
    const res = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name, type: "CHECKING" },
    });
    return res.json<IdDto>();
  }

  async function createInstrument(cookie: string, name: string) {
    const res = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name, type: "PIX" },
    });
    return res.json<IdDto>();
  }

  it("cria e atualiza o orçamento da mesma categoria/período (upsert)", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Moradia");

    const first = await app.inject({
      method: "POST",
      url: "/budgets",
      headers: { cookie },
      payload: { period: "2026-08", categoryId: category.id, plannedAmount: "600" },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST",
      url: "/budgets",
      headers: { cookie },
      payload: { period: "2026-08", categoryId: category.id, plannedAmount: "800" },
    });
    expect(second.statusCode).toBe(201);
    expect(second.json<BudgetDto>().plannedAmount).toBe("800.0000");

    const list = await app.inject({
      method: "GET",
      url: "/budgets?period=2026-08",
      headers: { cookie },
    });
    const budgets = list.json<BudgetDto[]>();
    expect(budgets).toHaveLength(1);
    expect(budgets[0]?.plannedAmount).toBe("800.0000");
  });

  it("compara planejado x realizado por categoria (CA-013)", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Lazer");
    const account = await createAccount(cookie, "Conta corrente");
    const instrument = await createInstrument(cookie, "Pix");

    await app.inject({
      method: "POST",
      url: "/budgets",
      headers: { cookie },
      payload: { period: "2026-08", categoryId: category.id, plannedAmount: "600" },
    });

    // Despesa realizada de 450 na categoria do orçamento.
    await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Cinema",
        amount: "450",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
        accountId: account.id,
      },
    });

    const res = await app.inject({
      method: "GET",
      url: "/budgets?period=2026-08",
      headers: { cookie },
    });
    const budget = res.json<BudgetDto[]>()[0];
    expect(budget?.plannedAmount).toBe("600.0000");
    expect(budget?.realizedAmount).toBe("450.0000");
    expect(budget?.difference).toBe("150.0000");
    expect(budget?.consumedPercent).toBe("75.00");
  });

  it("exige o parâmetro period (400)", async () => {
    const { cookie } = await registerUser(app);
    const res = await app.inject({ method: "GET", url: "/budgets", headers: { cookie } });
    expect(res.statusCode).toBe(400);
  });
});
