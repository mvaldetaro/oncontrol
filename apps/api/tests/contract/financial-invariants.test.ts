import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

/**
 * Suíte financial-invariants (Etapa 10 — gate de não-regressão).
 *
 * Consolida os cinco invariantes financeiros canônicos em testes de integração
 * ponta a ponta (via `app.inject` contra PostgreSQL real). A semântica de cada
 * invariante segue o PLANNING.md §Etapa 10 (Suíte financial-invariants).
 */
describe("financial invariants", () => {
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

  async function getBalance(cookie: string, accountId: string) {
    const res = await app.inject({
      method: "GET",
      url: `/accounts/${accountId}/balance`,
      headers: { cookie },
    });
    return res.json<{ balance: string }>();
  }

  async function listTransactions(cookie: string) {
    const res = await app.inject({
      method: "GET",
      url: "/transactions",
      headers: { cookie },
    });
    return res.json<Array<{ nature: string; amount: string }>>();
  }

  function sumExpenses(txs: Array<{ nature: string; amount: string }>): number {
    return txs
      .filter((tx) => tx.nature === "EXPENSE")
      .reduce((sum, tx) => sum + Number(tx.amount), 0);
  }

  function sumIncomes(txs: Array<{ nature: string; amount: string }>): number {
    return txs
      .filter((tx) => tx.nature === "INCOME")
      .reduce((sum, tx) => sum + Number(tx.amount), 0);
  }

  // -------------------------------------------------------------------------
  // 1. Fatura
  // -------------------------------------------------------------------------

  it("fatura: despesa total == valor da compra (nunca compra + fatura)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");
    const category = await createCategory(cookie, "Mercado");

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

    await app.inject({
      method: "POST",
      url: `/invoices/${invoice.id}/settle`,
      headers: { cookie },
      payload: { accountId: account.id, date: "2026-09-05" },
    });

    // Invariante: a despesa total continua sendo apenas a compra.
    expect(sumExpenses(await listTransactions(cookie))).toBe(300);
    expect((await getBalance(cookie, account.id)).balance).toBe("700.0000");
  });

  // -------------------------------------------------------------------------
  // 2. Transferência
  // -------------------------------------------------------------------------

  it("transferência própria: receita e despesa permanecem inalteradas", async () => {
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

    await app.inject({
      method: "POST",
      url: "/transfers",
      headers: { cookie },
      payload: { fromAccountId: from.id, toAccountId: to.id, amount: "300", date: "2026-08-10" },
    });

    const txs = await listTransactions(cookie);
    expect(sumIncomes(txs)).toBe(1000);
    expect(sumExpenses(txs)).toBe(0);

    expect((await getBalance(cookie, from.id)).balance).toBe("700.0000");
    expect((await getBalance(cookie, to.id)).balance).toBe("300.0000");
  });

  // -------------------------------------------------------------------------
  // 3. Parcelamento
  // -------------------------------------------------------------------------

  it("parcelamento: compromisso total distinto do impacto mensal das prestações", async () => {
    const { cookie } = await registerUser(app);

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

    const planRes = await app.inject({
      method: "POST",
      url: "/installment-plans",
      headers: { cookie },
      payload: {
        description: "TV",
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
    expect(planRes.statusCode).toBe(201);
    const plan = planRes.json<{
      totalAmount: string;
      summary: { totalCount: number; remainingAmount: string };
    }>();

    expect(plan.totalAmount).toBe("1200.0000");
    expect(plan.summary.totalCount).toBe(12);
    expect(plan.summary.remainingAmount).toBe("1200.0000");

    // O impacto mensal é por prestação (12 × 100), nunca o compromisso total.
    const timeline = await app
      .inject({ method: "GET", url: "/installments", headers: { cookie } })
      .then((r) => r.json<Array<{ amount: string; competenceDate: string }>>());
    expect(timeline).toHaveLength(12);
    expect(timeline[0]?.amount).toBe("100.0000");
    expect(timeline.filter((item) => item.competenceDate === "2026-08")).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // 4. Benefício
  // -------------------------------------------------------------------------

  it("benefício: crédito aumenta receita/saldo; compra aumenta despesa e reduz saldo", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Vale alimentação", "BENEFIT");

    const source = await app
      .inject({
        method: "POST",
        url: "/income-sources",
        headers: { cookie },
        payload: { name: "Benefício alimentação", type: "BENEFIT_FOOD" },
      })
      .then((r) => r.json<{ id: string }>());

    const mercado = await createCategory(cookie, "Mercado");
    await app.inject({
      method: "PUT",
      url: `/accounts/${account.id}/restrictions`,
      headers: { cookie },
      payload: [{ categoryId: mercado.id, mode: "ALLOW" }],
    });

    const card = await app
      .inject({
        method: "POST",
        url: "/payment-instruments",
        headers: { cookie },
        payload: { name: "Cartão benefício", type: "BENEFIT_CARD", accountId: account.id },
      })
      .then((r) => r.json<{ id: string }>());

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Crédito de benefício",
        amount: "800",
        transactionDate: "2026-08-05",
        competenceDate: "2026-08",
        accountId: account.id,
        incomeSourceId: source.id,
      },
    });

    const purchaseRes = await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Compra no mercado",
        amount: "120",
        transactionDate: "2026-08-10",
        competenceDate: "2026-08",
        categoryId: mercado.id,
        paymentInstrumentId: card.id,
      },
    });
    expect(purchaseRes.statusCode).toBe(201);

    const txs = await listTransactions(cookie);
    expect(sumIncomes(txs)).toBe(800);
    expect(sumExpenses(txs)).toBe(120);
    expect((await getBalance(cookie, account.id)).balance).toBe("680.0000");
  });

  // -------------------------------------------------------------------------
  // 5. Alocação
  // -------------------------------------------------------------------------

  it("alocação: muda o planejamento sem alterar o saldo da conta", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Conta corrente");

    const source = await app
      .inject({
        method: "POST",
        url: "/income-sources",
        headers: { cookie },
        payload: { name: "Salário", type: "SALARY" },
      })
      .then((r) => r.json<{ id: string }>());

    await app.inject({
      method: "POST",
      url: "/allocation-rules",
      headers: { cookie },
      payload: {
        incomeSourceId: source.id,
        targetType: "RESERVE",
        allocationType: "FIXED",
        allocationValue: "1500",
      },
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

    const allocations = await app
      .inject({ method: "GET", url: "/allocations?period=2026-08", headers: { cookie } })
      .then((r) => r.json<Array<{ amount: string; targetType: string }>>());
    expect(allocations).toHaveLength(1);
    expect(allocations[0]?.targetType).toBe("RESERVE");
    expect(allocations[0]?.amount).toBe("1500.0000");

    // A alocação puramente orçamentária não move saldo (RN-021).
    expect((await getBalance(cookie, account.id)).balance).toBe("6000.0000");
  });
});
