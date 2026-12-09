import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface IdDto {
  id: string;
}

interface GoalDto {
  id: string;
  name: string;
  targetAmount: string;
  targetDate: string | null;
  linkedAccountId: string | null;
  status: string;
  contributedAmount: string;
  remainingAmount: string;
  progressPercent: string;
}

interface TransactionDto {
  id: string;
  nature: string;
}

describe("goals", () => {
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
    return res.json<IdDto>();
  }

  it("cria e lista metas com progresso zerado", async () => {
    const { cookie } = await registerUser(app);

    const res = await app.inject({
      method: "POST",
      url: "/goals",
      headers: { cookie },
      payload: { name: "Reserva de emergência", targetAmount: "10000" },
    });

    expect(res.statusCode).toBe(201);
    const goal = res.json<GoalDto>();
    expect(goal.name).toBe("Reserva de emergência");
    expect(goal.targetAmount).toBe("10000.0000");
    expect(goal.status).toBe("ACTIVE");
    expect(goal.contributedAmount).toBe("0.0000");
    expect(goal.remainingAmount).toBe("10000.0000");

    const list = await app.inject({ method: "GET", url: "/goals", headers: { cookie } });
    expect(list.json<GoalDto[]>()).toHaveLength(1);
  });

  it("atualiza o status da meta", async () => {
    const { cookie } = await registerUser(app);
    const created = await app.inject({
      method: "POST",
      url: "/goals",
      headers: { cookie },
      payload: { name: "Viagem", targetAmount: "5000" },
    });
    const goalId = created.json<GoalDto>().id;

    const res = await app.inject({
      method: "PATCH",
      url: `/goals/${goalId}`,
      headers: { cookie },
      payload: { status: "COMPLETED" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json<GoalDto>().status).toBe("COMPLETED");
  });

  it("aporte em investimento via transferência não vira despesa (CA-012)", async () => {
    const { cookie } = await registerUser(app);
    const checking = await createAccount(cookie, "Conta corrente");
    const investment = await createAccount(cookie, "Investimentos", "INVESTMENT");

    // Meta vinculada à conta de investimento.
    const created = await app.inject({
      method: "POST",
      url: "/goals",
      headers: { cookie },
      payload: {
        name: "Carteira de investimentos",
        targetAmount: "10000",
        linkedAccountId: investment.id,
      },
    });
    const goalId = created.json<GoalDto>().id;

    // Salário de 1000 na conta corrente.
    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: checking.id,
      },
    });

    // Transferência de 500 da conta corrente para a conta de investimento.
    const transfer = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: {
        fromAccountId: checking.id,
        toAccountId: investment.id,
        amount: "500",
        date: "2026-08-10",
      },
    });

    // Contribuição de 500 vinculada à transferência.
    const contribution = await app.inject({
      method: "POST",
      url: `/goals/${goalId}/contributions`,
      headers: { cookie },
      payload: { amount: "500", period: "2026-08", transferId: transfer.json<IdDto>().id },
    });
    expect(contribution.statusCode).toBe(201);
    const goal = contribution.json<GoalDto>();
    expect(goal.contributedAmount).toBe("500.0000");
    expect(goal.remainingAmount).toBe("9500.0000");

    // O aporte não gera despesa de consumo.
    const transactions = await app.inject({
      method: "GET",
      url: "/transactions",
      headers: { cookie },
    });
    const txs = transactions.json<TransactionDto[]>();
    expect(txs.filter((tx) => tx.nature === "EXPENSE")).toHaveLength(0);
    expect(txs.filter((tx) => tx.nature === "INCOME")).toHaveLength(1);
  });

  it("contribuição sem origem (transferência ou receita) é rejeitada", async () => {
    const { cookie } = await registerUser(app);
    const created = await app.inject({
      method: "POST",
      url: "/goals",
      headers: { cookie },
      payload: { name: "Caixa de férias", targetAmount: "3000" },
    });
    const goalId = created.json<GoalDto>().id;

    const res = await app.inject({
      method: "POST",
      url: `/goals/${goalId}/contributions`,
      headers: { cookie },
      payload: { amount: "300", period: "2026-08" },
    });

    expect(res.statusCode).toBe(400);
  });

  it("retorna 404 ao contribuir para meta de outro usuário", async () => {
    const a = await registerUser(app, { email: "goal-a@example.com" });
    const b = await registerUser(app, { email: "goal-b@example.com" });

    const created = await app.inject({
      method: "POST",
      url: "/goals",
      headers: { cookie: a.cookie },
      payload: { name: "Meta A", targetAmount: "1000" },
    });
    const goalId = created.json<GoalDto>().id;

    const account = await createAccount(b.cookie, "Conta B");
    const res = await app.inject({
      method: "POST",
      url: `/goals/${goalId}/contributions`,
      headers: { cookie: b.cookie },
      payload: {
        amount: "100",
        period: "2026-08",
        sourceTransactionId: "00000000-0000-0000-0000-000000000000",
      },
    });

    expect(res.statusCode).toBe(404);
    expect(account.id).toBeTruthy();
  });
});
