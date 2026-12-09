import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface TransferDto {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amount: string;
  feeAmount: string;
  date: string;
  status: string;
  description: string | null;
}

interface BalanceDto {
  accountId: string;
  initialBalance: string;
  balance: string;
  currency: string;
}

describe("transfers", () => {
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

  async function getBalance(cookie: string, accountId: string) {
    const res = await app.inject({
      method: "GET",
      url: `/accounts/${accountId}/balance`,
      headers: { cookie },
    });
    return res.json<BalanceDto>();
  }

  it("move saldo entre contas próprias sem alterar resultado", async () => {
    const { cookie } = await registerUser(app);
    const from = await createAccount(cookie, "Conta corrente");
    const to = await createAccount(cookie, "Poupança");

    // Receita de 1000 na conta de origem para haver saldo a movimentar.
    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: from.id,
      },
    });

    const res = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: {
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: "300",
        date: "2026-08-10",
        description: "Aportar na poupança",
      },
    });

    expect(res.statusCode).toBe(201);
    const transfer = res.json<TransferDto>();
    expect(transfer.status).toBe("REALIZED");
    expect(transfer.amount).toBe("300.0000");
    expect(transfer.feeAmount).toBe("0.0000");
    expect(transfer.description).toBe("Aportar na poupança");

    const fromBalance = await getBalance(cookie, from.id);
    const toBalance = await getBalance(cookie, to.id);
    expect(fromBalance.balance).toBe("700.0000");
    expect(toBalance.balance).toBe("300.0000");

    // Transferência não gera transação de receita/despesa.
    const transactions = await app.inject({
      method: "GET",
      url: "/transactions",
      headers: { cookie },
    });
    const txs = transactions.json<Array<{ nature: string }>>();
    expect(txs.every((tx) => tx.nature !== "TRANSFER")).toBe(true);
    expect(txs.filter((tx) => tx.nature === "INCOME")).toHaveLength(1);
    expect(txs.filter((tx) => tx.nature === "EXPENSE")).toHaveLength(0);
  });

  it("deduz taxa da conta de origem e não a credita no destino", async () => {
    const { cookie } = await registerUser(app);
    const from = await createAccount(cookie, "Conta corrente");
    const to = await createAccount(cookie, "Investimento");

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: from.id,
      },
    });

    await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: {
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: "300",
        feeAmount: "5.50",
        date: "2026-08-10",
      },
    });

    const fromBalance = await getBalance(cookie, from.id);
    const toBalance = await getBalance(cookie, to.id);
    expect(fromBalance.balance).toBe("694.5000");
    expect(toBalance.balance).toBe("300.0000");
  });

  it("rejeita transferência para a mesma conta (400)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");

    const res = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: {
        fromAccountId: account.id,
        toAccountId: account.id,
        amount: "100",
        date: "2026-08-10",
      },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json<{ code: string }>().code).toBe("TRANSFER_SAME_ACCOUNT");
  });

  it("retorna 404 ao transferir de conta de outro usuário", async () => {
    const a = await registerUser(app, { email: "transfer-a@example.com" });
    const b = await registerUser(app, { email: "transfer-b@example.com" });

    const accountA = await createAccount(a.cookie, "Conta A");
    const accountB = await createAccount(b.cookie, "Conta B");

    const res = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie: a.cookie },
      payload: {
        fromAccountId: accountA.id,
        toAccountId: accountB.id,
        amount: "100",
        date: "2026-08-10",
      },
    });

    expect(res.statusCode).toBe(404);
  });

  it("lista transferências do usuário", async () => {
    const { cookie } = await registerUser(app);
    const from = await createAccount(cookie, "Conta corrente");
    const to = await createAccount(cookie, "Poupança");

    await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: {
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: "100",
        date: "2026-08-10",
      },
    });

    const res = await app.inject({
      method: "GET",
      url: "/transfers",
      headers: { cookie },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json<TransferDto[]>()).toHaveLength(1);
  });

  it("PATCH edita valor e descrição de uma transferência", async () => {
    const { cookie } = await registerUser(app);
    const from = await createAccount(cookie, "Conta corrente");
    const to = await createAccount(cookie, "Poupança");

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: from.id,
      },
    });

    const created = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: {
        fromAccountId: from.id,
        toAccountId: to.id,
        amount: "300",
        date: "2026-08-10",
      },
    });
    const id = created.json<TransferDto>().id;

    const patched = await app.inject({
      method: "PATCH",
      url: `/transfers/${id}`,
      headers: { cookie },
      payload: { amount: "200", description: "Aporte ajustado" },
    });
    expect(patched.statusCode).toBe(200);
    const updated = patched.json<TransferDto>();
    expect(updated.amount).toBe("200.0000");
    expect(updated.description).toBe("Aporte ajustado");

    const fromBalance = await getBalance(cookie, from.id);
    const toBalance = await getBalance(cookie, to.id);
    expect(fromBalance.balance).toBe("800.0000");
    expect(toBalance.balance).toBe("200.0000");
  });

  it("PATCH rejeita transferência para a mesma conta (400)", async () => {
    const { cookie } = await registerUser(app);
    const from = await createAccount(cookie, "Conta corrente");
    const to = await createAccount(cookie, "Poupança");

    const created = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: { fromAccountId: from.id, toAccountId: to.id, amount: "100", date: "2026-08-10" },
    });
    const id = created.json<TransferDto>().id;

    const res = await app.inject({
      method: "PATCH",
      url: `/transfers/${id}`,
      headers: { cookie },
      payload: { toAccountId: from.id },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json<{ code: string }>().code).toBe("TRANSFER_SAME_ACCOUNT");
  });

  it("DELETE cancela transferência e restaura os saldos", async () => {
    const { cookie } = await registerUser(app);
    const from = await createAccount(cookie, "Conta corrente");
    const to = await createAccount(cookie, "Poupança");

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: from.id,
      },
    });

    const created = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: { fromAccountId: from.id, toAccountId: to.id, amount: "300", date: "2026-08-10" },
    });
    const id = created.json<TransferDto>().id;

    const del = await app.inject({
      method: "DELETE",
      url: `/transfers/${id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const fromBalance = await getBalance(cookie, from.id);
    const toBalance = await getBalance(cookie, to.id);
    expect(fromBalance.balance).toBe("1000.0000");
    expect(toBalance.balance).toBe("0.0000");
  });

  it("DELETE retorna 404 para transferência de outro usuário", async () => {
    const a = await registerUser(app, { email: "transfer-del-a@example.com" });
    const b = await registerUser(app, { email: "transfer-del-b@example.com" });

    const from = await createAccount(a.cookie, "Conta A");
    const to = await createAccount(a.cookie, "Poupança A");
    const created = await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie: a.cookie },
      payload: { fromAccountId: from.id, toAccountId: to.id, amount: "100", date: "2026-08-10" },
    });
    const id = created.json<TransferDto>().id;

    const del = await app.inject({
      method: "DELETE",
      url: `/transfers/${id}`,
      headers: { cookie: b.cookie },
    });
    expect(del.statusCode).toBe(404);
  });
});
