import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface IdDto {
  id: string;
}

interface AllocationRuleDto {
  id: string;
  incomeSourceId: string | null;
  sourceAccountId: string | null;
  targetType: string;
  targetId: string | null;
  allocationType: "FIXED" | "PERCENTAGE";
  allocationValue: string;
  priority: number;
  isActive: boolean;
}

interface AllocationDto {
  id: string;
  sourceTransactionId: string | null;
  transferId: string | null;
  targetType: string;
  targetId: string | null;
  amount: string;
  period: string;
}

interface SummaryDto {
  period: string;
  totalIncome: string;
  totalAllocated: string;
  unallocated: string;
  allocatedPercent: string;
  isOverAllocated: boolean;
}

describe("allocations", () => {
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

  async function createIncomeSource(cookie: string, name: string) {
    const res = await app.inject({
      method: "POST",
      url: "/income-sources",
      headers: { cookie },
      payload: { name, type: "SALARY" },
    });
    return res.json<IdDto>();
  }

  function createRule(cookie: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/allocation-rules",
      headers: { cookie },
      payload,
    });
  }

  it("cria e lista regras de alocação", async () => {
    const { cookie } = await registerUser(app);

    const res = await createRule(cookie, {
      targetType: "RESERVE",
      allocationType: "PERCENTAGE",
      allocationValue: "10",
    });

    expect(res.statusCode).toBe(201);
    const rule = res.json<AllocationRuleDto>();
    expect(rule.targetType).toBe("RESERVE");
    expect(rule.allocationType).toBe("PERCENTAGE");
    expect(rule.allocationValue).toBe("10.0000");
    expect(rule.isActive).toBe(true);

    const list = await app.inject({ method: "GET", url: "/allocation-rules", headers: { cookie } });
    expect(list.statusCode).toBe(200);
    expect(list.json<AllocationRuleDto[]>()).toHaveLength(1);
  });

  it("rejeita percentual fora do intervalo 0..100 (422)", async () => {
    const { cookie } = await registerUser(app);

    const res = await createRule(cookie, {
      targetType: "RESERVE",
      allocationType: "PERCENTAGE",
      allocationValue: "150",
    });

    expect(res.statusCode).toBe(422);
    expect(res.json<{ code: string }>().code).toBe("ALLOCATION_VALUE_INVALID");
  });

  it("dispara alocações derivadas ao registrar uma receita (CA-001)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const source = await createIncomeSource(cookie, "Salário");

    await createRule(cookie, {
      incomeSourceId: source.id,
      targetType: "RESERVE",
      allocationType: "FIXED",
      allocationValue: "1500",
    });
    await createRule(cookie, {
      incomeSourceId: source.id,
      targetType: "INVESTMENT",
      allocationType: "PERCENTAGE",
      allocationValue: "10",
    });

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "6000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
        incomeSourceId: source.id,
      },
    });

    const list = await app.inject({
      method: "GET",
      url: "/allocations?period=2026-08",
      headers: { cookie },
    });
    expect(list.statusCode).toBe(200);
    const allocations = list.json<AllocationDto[]>();
    expect(allocations).toHaveLength(2);

    const reserve = allocations.find((a) => a.targetType === "RESERVE");
    const investment = allocations.find((a) => a.targetType === "INVESTMENT");
    expect(reserve?.amount).toBe("1500.0000");
    expect(investment?.amount).toBe("600.0000");
  });

  it("ignora regras de outra fonte de receita", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const salary = await createIncomeSource(cookie, "Salário");
    const extra = await createIncomeSource(cookie, "Extra");

    await createRule(cookie, {
      incomeSourceId: salary.id,
      targetType: "RESERVE",
      allocationType: "FIXED",
      allocationValue: "500",
    });

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Freela",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
        incomeSourceId: extra.id,
      },
    });

    const list = await app.inject({
      method: "GET",
      url: "/allocations?period=2026-08",
      headers: { cookie },
    });
    expect(list.json<AllocationDto[]>()).toHaveLength(0);
  });

  it("resumo calcula receita alocada e não alocada (RF-015)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");

    await createRule(cookie, {
      targetType: "RESERVE",
      allocationType: "FIXED",
      allocationValue: "500",
    });
    await createRule(cookie, {
      targetType: "LEISURE",
      allocationType: "PERCENTAGE",
      allocationValue: "10",
    });

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "6000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
      },
    });

    const res = await app.inject({
      method: "GET",
      url: "/allocations/summary?period=2026-08",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    const summary = res.json<SummaryDto>();
    expect(summary.totalIncome).toBe("6000.0000");
    expect(summary.totalAllocated).toBe("1100.0000");
    expect(summary.unallocated).toBe("4900.0000");
    expect(summary.isOverAllocated).toBe(false);
  });

  it("sinaliza sobrealocação quando as regras excedem a receita (RN-024)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");

    await createRule(cookie, {
      targetType: "RESERVE",
      allocationType: "FIXED",
      allocationValue: "1500",
    });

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

    const res = await app.inject({
      method: "GET",
      url: "/allocations/summary?period=2026-08",
      headers: { cookie },
    });
    const summary = res.json<SummaryDto>();
    expect(summary.isOverAllocated).toBe(true);
    expect(summary.unallocated).toBe("-500.0000");
  });

  it("cria alocação avulsa vinculada a uma transferência", async () => {
    const { cookie } = await registerUser(app);
    const from = await createAccount(cookie, "Conta corrente");
    const to = await createAccount(cookie, "Investimento", "INVESTMENT");

    const transfer = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: { fromAccountId: from.id, toAccountId: to.id, amount: "500", date: "2026-08-10" },
    });

    const res = await app.inject({
      method: "POST",
      url: "/allocations",
      headers: { cookie },
      payload: {
        transferId: transfer.json<IdDto>().id,
        targetType: "INVESTMENT",
        amount: "500",
        period: "2026-08",
      },
    });

    expect(res.statusCode).toBe(201);
    const allocation = res.json<AllocationDto>();
    expect(allocation.targetType).toBe("INVESTMENT");
    expect(allocation.transferId).toBe(transfer.json<IdDto>().id);
    expect(allocation.sourceTransactionId).toBeNull();
  });

  it("GET/PATCH/DELETE regra de alocação", async () => {
    const { cookie } = await registerUser(app);

    const createRes = await createRule(cookie, {
      targetType: "RESERVE",
      allocationType: "FIXED",
      allocationValue: "500",
    });
    const rule = createRes.json<AllocationRuleDto>();

    const get = await app.inject({
      method: "GET",
      url: `/allocation-rules/${rule.id}`,
      headers: { cookie },
    });
    expect(get.statusCode).toBe(200);
    expect(get.json<AllocationRuleDto>().allocationValue).toBe("500.0000");

    const patched = await app.inject({
      method: "PATCH",
      url: `/allocation-rules/${rule.id}`,
      headers: { cookie },
      payload: { allocationValue: "750", targetType: "INVESTMENT" },
    });
    expect(patched.statusCode).toBe(200);
    const updated = patched.json<AllocationRuleDto>();
    expect(updated.allocationValue).toBe("750.0000");
    expect(updated.targetType).toBe("INVESTMENT");

    const del = await app.inject({
      method: "DELETE",
      url: `/allocation-rules/${rule.id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const after = await app.inject({
      method: "GET",
      url: `/allocation-rules/${rule.id}`,
      headers: { cookie },
    });
    expect(after.json<AllocationRuleDto>().isActive).toBe(false);
  });

  it("DELETE regra de alocação retorna 404 para outro usuário", async () => {
    const a = await registerUser(app, { email: "alloc-rule-a@example.com" });
    const b = await registerUser(app, { email: "alloc-rule-b@example.com" });

    const createRes = await createRule(a.cookie, {
      targetType: "RESERVE",
      allocationType: "FIXED",
      allocationValue: "500",
    });
    const rule = createRes.json<AllocationRuleDto>();

    const del = await app.inject({
      method: "DELETE",
      url: `/allocation-rules/${rule.id}`,
      headers: { cookie: b.cookie },
    });
    expect(del.statusCode).toBe(404);
  });

  it("GET/PATCH/DELETE alocação avulsa", async () => {
    const { cookie } = await registerUser(app);
    const from = await createAccount(cookie, "Conta corrente");
    const to = await createAccount(cookie, "Investimento", "INVESTMENT");

    const transfer = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: { fromAccountId: from.id, toAccountId: to.id, amount: "500", date: "2026-08-10" },
    });

    const createRes = await app.inject({
      method: "POST",
      url: "/allocations",
      headers: { cookie },
      payload: {
        transferId: transfer.json<IdDto>().id,
        targetType: "INVESTMENT",
        amount: "500",
        period: "2026-08",
      },
    });
    const allocation = createRes.json<AllocationDto>();

    const get = await app.inject({
      method: "GET",
      url: `/allocations/${allocation.id}`,
      headers: { cookie },
    });
    expect(get.statusCode).toBe(200);

    const patched = await app.inject({
      method: "PATCH",
      url: `/allocations/${allocation.id}`,
      headers: { cookie },
      payload: { amount: "600" },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json<AllocationDto>().amount).toBe("600.0000");

    const del = await app.inject({
      method: "DELETE",
      url: `/allocations/${allocation.id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const getAfter = await app.inject({
      method: "GET",
      url: `/allocations/${allocation.id}`,
      headers: { cookie },
    });
    expect(getAfter.statusCode).toBe(404);
  });
});
