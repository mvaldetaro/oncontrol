import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface TransactionDto {
  id: string;
  nature: string;
  description: string;
  amount: string;
  transactionDate: string;
  competenceDate: string;
  dueDate: string | null;
  settledAt: string | null;
  status: string;
  accountId: string | null;
  incomeSourceId: string | null;
  paymentInstrumentId: string | null;
  categoryId: string | null;
  isEssential: boolean;
  isCostOfLiving: boolean;
  isPlanned: boolean;
  tags: string[];
  notes: string | null;
  reversalOfId: string | null;
  splits: Array<{
    splitType: string;
    categoryId: string | null;
    paymentInstrumentId: string | null;
    amount: string;
  }>;
}

interface BalanceDto {
  accountId: string;
  initialBalance: string;
  balance: string;
  currency: string;
}

describe("transactions (ledger básico)", () => {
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
    return res.json<{ id: string; type: string }>();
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

  async function createInstrument(cookie: string, name: string, type = "PIX") {
    const res = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name, type },
    });
    return res.json<{ id: string }>();
  }

  async function createIncomeSource(cookie: string, name: string, type = "SALARY") {
    const res = await app.inject({
      method: "POST",
      url: "/income-sources",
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

  it("registra receita com conta de destino e liquidação automática", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const source = await createIncomeSource(cookie, "Salário");

    const res = await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário mensal",
        amount: "6000",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        accountId: account.id,
        incomeSourceId: source.id,
      },
    });

    expect(res.statusCode).toBe(201);
    const tx = res.json<TransactionDto>();
    expect(tx.nature).toBe("INCOME");
    expect(tx.amount).toBe("6000.0000");
    expect(tx.status).toBe("REALIZED");
    expect(tx.settledAt).not.toBeNull();
    expect(tx.accountId).toBe(account.id);
    expect(tx.incomeSourceId).toBe(source.id);
  });

  it("receita aumenta saldo uma única vez", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Receita 1",
        amount: "100",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
      },
    });

    let balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("100.0000");

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Receita 2",
        amount: "50",
        transactionDate: "2026-08-02",
        competenceDate: "2026-08",
        accountId: account.id,
      },
    });

    balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("150.0000");
  });

  it("registra despesa com categoria e instrumento independentes", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Mercado");
    const instrument = await createInstrument(cookie, "Pix pessoal", "PIX");

    const res = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Compra no mercado",
        amount: "180.50",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
        accountId: account.id,
        isEssential: true,
        isCostOfLiving: true,
      },
    });

    expect(res.statusCode).toBe(201);
    const tx = res.json<TransactionDto>();
    expect(tx.nature).toBe("EXPENSE");
    expect(tx.categoryId).toBe(category.id);
    expect(tx.paymentInstrumentId).toBe(instrument.id);
    expect(tx.isEssential).toBe(true);
    expect(tx.isCostOfLiving).toBe(true);
  });

  it("despesa reduz saldo da conta", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Mercado");
    const instrument = await createInstrument(cookie, "Pix", "PIX");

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
        description: "Mercado",
        amount: "250",
        transactionDate: "2026-08-10",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
        accountId: account.id,
      },
    });

    const balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("750.0000");
  });

  it("splits de categoria fecham exatamente no valor total", async () => {
    const { cookie } = await registerUser(app);
    const instrument = await createInstrument(cookie, "Pix", "PIX");
    const mercado = await createCategory(cookie, "Mercado");
    const limpeza = await createCategory(cookie, "Limpeza");

    const res = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Supermercado",
        amount: "250",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        paymentInstrumentId: instrument.id,
        categorySplits: [
          { categoryId: mercado.id, amount: "210" },
          { categoryId: limpeza.id, amount: "40" },
        ],
      },
    });

    expect(res.statusCode).toBe(201);
    const tx = res.json<TransactionDto>();
    expect(tx.categoryId).toBeNull();
    expect(tx.splits.map((split) => split.amount)).toEqual(["210.0000", "40.0000"]);
  });

  it("splits de pagamento entre instrumentos", async () => {
    const { cookie } = await registerUser(app);
    const category = await createCategory(cookie, "Mercado");
    const pix = await createInstrument(cookie, "Pix", "PIX");
    const debito = await createInstrument(cookie, "Débito", "DEBIT");

    const res = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Compra mista",
        amount: "180",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentSplits: [
          { paymentInstrumentId: pix.id, amount: "120" },
          { paymentInstrumentId: debito.id, amount: "60" },
        ],
      },
    });

    expect(res.statusCode).toBe(201);
    const tx = res.json<TransactionDto>();
    expect(tx.paymentInstrumentId).toBeNull();
    expect(tx.splits).toHaveLength(2);
    expect(tx.splits.map((split) => split.paymentInstrumentId).sort()).toEqual(
      [pix.id, debito.id].sort(),
    );
  });

  it("rejeita splits cuja soma diverge do total (422)", async () => {
    const { cookie } = await registerUser(app);
    const instrument = await createInstrument(cookie, "Pix", "PIX");
    const mercado = await createCategory(cookie, "Mercado");
    const limpeza = await createCategory(cookie, "Limpeza");

    const res = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Supermercado",
        amount: "250",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        paymentInstrumentId: instrument.id,
        categorySplits: [
          { categoryId: mercado.id, amount: "210" },
          { categoryId: limpeza.id, amount: "50" },
        ],
      },
    });

    expect(res.statusCode).toBe(422);
    expect(res.json<{ code: string }>().code).toBe("SPLIT_SUM_MISMATCH");
  });

  it("rejeita despesa sem categoria", async () => {
    const { cookie } = await registerUser(app);
    const instrument = await createInstrument(cookie, "Pix", "PIX");

    const res = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Sem categoria",
        amount: "50",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        paymentInstrumentId: instrument.id,
      },
    });

    expect(res.statusCode).toBe(400);
  });

  it("estorna despesa como despesa negativa, não como receita", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Mercado");
    const instrument = await createInstrument(cookie, "Pix", "PIX");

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

    const expense = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Mercado",
        amount: "250",
        transactionDate: "2026-08-10",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
        accountId: account.id,
      },
    });
    const expenseId = expense.json<TransactionDto>().id;

    const reverse = await app.inject({
      method: "POST",
      url: `/expenses/${expenseId}/reverse`,
      headers: { cookie },
    });

    expect(reverse.statusCode).toBe(201);
    const reversal = reverse.json<TransactionDto>();
    expect(reversal.nature).toBe("EXPENSE");
    expect(reversal.amount).toBe("-250.0000");
    expect(reversal.reversalOfId).toBe(expenseId);

    const balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("1000.0000");
  });

  it("impede estorno duplo (409)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Mercado");
    const instrument = await createInstrument(cookie, "Pix", "PIX");

    const expense = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Mercado",
        amount: "100",
        transactionDate: "2026-08-10",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
        accountId: account.id,
      },
    });
    const expenseId = expense.json<TransactionDto>().id;

    const first = await app.inject({
      method: "POST",
      url: `/expenses/${expenseId}/reverse`,
      headers: { cookie },
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST",
      url: `/expenses/${expenseId}/reverse`,
      headers: { cookie },
    });
    expect(second.statusCode).toBe(409);
    expect(second.json<{ code: string }>().code).toBe("TRANSACTION_ALREADY_REVERSED");
  });

  it("filtra transações por natureza", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");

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
      url: "/transactions?nature=INCOME",
      headers: { cookie },
    });

    expect(res.statusCode).toBe(200);
    const txs = res.json<TransactionDto[]>();
    expect(txs).toHaveLength(1);
    expect(txs[0]?.nature).toBe("INCOME");
  });

  it("retorna 404 ao acessar transação de outro usuário", async () => {
    const a = await registerUser(app, { email: "tx-a@example.com" });
    const b = await registerUser(app, { email: "tx-b@example.com" });

    const account = await createAccount(a.cookie, "Conta A");
    const created = await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie: a.cookie },
      payload: {
        description: "Receita A",
        amount: "100",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
      },
    });
    const id = created.json<TransactionDto>().id;

    const res = await app.inject({
      method: "GET",
      url: `/transactions/${id}`,
      headers: { cookie: b.cookie },
    });
    expect(res.statusCode).toBe(404);
  });

  it("PATCH edita uma receita e re-deriva as alocações", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const source = await createIncomeSource(cookie, "Salário");

    await app.inject({
      method: "POST",
      url: "/allocation-rules",
      headers: { cookie },
      payload: {
        incomeSourceId: source.id,
        targetType: "RESERVE",
        allocationType: "PERCENTAGE",
        allocationValue: "10",
      },
    });

    const income = await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
        incomeSourceId: source.id,
      },
    });
    const incomeId = income.json<TransactionDto>().id;

    const before = await app.inject({
      method: "GET",
      url: "/allocations?period=2026-08",
      headers: { cookie },
    });
    expect(before.json<Array<{ amount: string }>>()[0]?.amount).toBe("100.0000");

    const patched = await app.inject({
      method: "PATCH",
      url: `/transactions/${incomeId}`,
      headers: { cookie },
      payload: { amount: "2000" },
    });
    expect(patched.statusCode).toBe(200);
    expect(patched.json<TransactionDto>().amount).toBe("2000.0000");

    const after = await app.inject({
      method: "GET",
      url: "/allocations?period=2026-08",
      headers: { cookie },
    });
    expect(after.json<Array<{ amount: string }>>()[0]?.amount).toBe("200.0000");
  });

  it("DELETE cancela receita, restaura saldo e remove alocações derivadas", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const source = await createIncomeSource(cookie, "Salário");

    await app.inject({
      method: "POST",
      url: "/allocation-rules",
      headers: { cookie },
      payload: {
        incomeSourceId: source.id,
        targetType: "RESERVE",
        allocationType: "FIXED",
        allocationValue: "500",
      },
    });

    const income = await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "1000",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
        incomeSourceId: source.id,
      },
    });
    const incomeId = income.json<TransactionDto>().id;

    const del = await app.inject({
      method: "DELETE",
      url: `/transactions/${incomeId}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("0.0000");

    const allocations = await app.inject({
      method: "GET",
      url: "/allocations?period=2026-08",
      headers: { cookie },
    });
    expect(allocations.json<Array<{ id: string }>>()).toHaveLength(0);
  });

  it("DELETE cancela despesa e restaura o saldo da conta", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Mercado");
    const instrument = await createInstrument(cookie, "Pix", "PIX");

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

    const expense = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Mercado",
        amount: "250",
        transactionDate: "2026-08-10",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
        accountId: account.id,
      },
    });
    const expenseId = expense.json<TransactionDto>().id;

    const del = await app.inject({
      method: "DELETE",
      url: `/transactions/${expenseId}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("1000.0000");
  });

  it("PATCH rejeita alterar valor de transação com splits (422)", async () => {
    const { cookie } = await registerUser(app);
    const instrument = await createInstrument(cookie, "Pix", "PIX");
    const mercado = await createCategory(cookie, "Mercado");
    const limpeza = await createCategory(cookie, "Limpeza");

    const expense = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Supermercado",
        amount: "250",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        paymentInstrumentId: instrument.id,
        categorySplits: [
          { categoryId: mercado.id, amount: "210" },
          { categoryId: limpeza.id, amount: "40" },
        ],
      },
    });
    const expenseId = expense.json<TransactionDto>().id;

    const res = await app.inject({
      method: "PATCH",
      url: `/transactions/${expenseId}`,
      headers: { cookie },
      payload: { amount: "300" },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json<{ code: string }>().code).toBe("TRANSACTION_SPLIT_AMOUNT_LOCKED");
  });

  it("PATCH/DELETE retornam 404 para transação de outro usuário", async () => {
    const a = await registerUser(app, { email: "tx-upd-a@example.com" });
    const b = await registerUser(app, { email: "tx-upd-b@example.com" });

    const account = await createAccount(a.cookie, "Conta A");
    const created = await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie: a.cookie },
      payload: {
        description: "Receita A",
        amount: "100",
        transactionDate: "2026-08-01",
        competenceDate: "2026-08",
        accountId: account.id,
      },
    });
    const id = created.json<TransactionDto>().id;

    const patch = await app.inject({
      method: "PATCH",
      url: `/transactions/${id}`,
      headers: { cookie: b.cookie },
      payload: { description: "Intruso" },
    });
    expect(patch.statusCode).toBe(404);

    const del = await app.inject({
      method: "DELETE",
      url: `/transactions/${id}`,
      headers: { cookie: b.cookie },
    });
    expect(del.statusCode).toBe(404);
  });
});
