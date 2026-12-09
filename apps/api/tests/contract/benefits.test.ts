import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

/**
 * Etapa 3 — Benefícios (CA-002, CA-003, RN-005, RN-006, RN-007).
 *
 * Cobre o fluxo completo de crédito e utilização de benefício:
 * crédito como receita em conta BENEFIT, compra com cartão de benefício
 * (instrumento vinculado à conta), derivação da conta de destino e validação
 * das categorias permitidas/negadas.
 */

interface TransactionDto {
  id: string;
  nature: string;
  amount: string;
  accountId: string | null;
  incomeSourceId: string | null;
  paymentInstrumentId: string | null;
  categoryId: string | null;
  splits: Array<{
    splitType: string;
    categoryId: string | null;
    paymentInstrumentId: string | null;
    amount: string;
  }>;
}

interface BalanceDto {
  balance: string;
}

interface IdDto {
  id: string;
}

describe("benefícios (Etapa 3)", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function createAccount(cookie: string, name: string, type = "BENEFIT"): Promise<IdDto> {
    const res = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name, type },
    });
    return res.json<IdDto>();
  }

  async function createCategory(cookie: string, name: string): Promise<IdDto> {
    const res = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name },
    });
    return res.json<IdDto>();
  }

  async function createInstrument(
    cookie: string,
    name: string,
    type = "PIX",
    accountId?: string,
  ): Promise<IdDto> {
    const res = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name, type, accountId },
    });
    return res.json<IdDto>();
  }

  async function createIncomeSource(
    cookie: string,
    name: string,
    type = "BENEFIT_FOOD",
  ): Promise<IdDto> {
    const res = await app.inject({
      method: "POST",
      url: "/income-sources",
      headers: { cookie },
      payload: { name, type },
    });
    return res.json<IdDto>();
  }

  async function setRestrictions(
    cookie: string,
    accountId: string,
    restrictions: Array<{ categoryId: string; mode: "ALLOW" | "DENY" }>,
  ) {
    return app.inject({
      method: "PUT",
      url: `/accounts/${accountId}/restrictions`,
      headers: { cookie },
      payload: restrictions,
    });
  }

  async function creditBenefit(
    cookie: string,
    accountId: string,
    incomeSourceId: string | null,
    amount: string,
  ) {
    return app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Crédito de benefício",
        amount,
        transactionDate: "2026-08-05",
        competenceDate: "2026-08",
        accountId,
        incomeSourceId,
      },
    });
  }

  async function purchase(cookie: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload,
    });
  }

  async function getBalance(cookie: string, accountId: string) {
    const res = await app.inject({
      method: "GET",
      url: `/accounts/${accountId}/balance`,
      headers: { cookie },
    });
    return res.json<BalanceDto>();
  }

  async function listIncomes(cookie: string) {
    const res = await app.inject({
      method: "GET",
      url: "/transactions?nature=INCOME",
      headers: { cookie },
    });
    return res.json<TransactionDto[]>();
  }

  // -------------------------------------------------------------------------
  // CA-002 — Benefício alimentação
  // -------------------------------------------------------------------------

  it("CA-002: crédito de benefício cria receita e aumenta o saldo da conta", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Vale alimentação");
    const source = await createIncomeSource(cookie, "Benefício alimentação");

    const credit = await creditBenefit(cookie, account.id, source.id, "800");
    expect(credit.statusCode).toBe(201);
    const income = credit.json<TransactionDto>();
    expect(income.nature).toBe("INCOME");
    expect(income.amount).toBe("800.0000");
    expect(income.accountId).toBe(account.id);
    expect(income.incomeSourceId).toBe(source.id);

    const balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("800.0000");
  });

  // -------------------------------------------------------------------------
  // CA-003 — Compra usando benefício
  // -------------------------------------------------------------------------

  it("CA-003: compra com cartão de benefício reduz saldo e não cria receita", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Vale alimentação");
    const source = await createIncomeSource(cookie, "Benefício alimentação");
    const mercado = await createCategory(cookie, "Mercado");
    await setRestrictions(cookie, account.id, [{ categoryId: mercado.id, mode: "ALLOW" }]);
    const card = await createInstrument(cookie, "Cartão benefício", "BENEFIT_CARD", account.id);

    await creditBenefit(cookie, account.id, source.id, "800");

    // Compra sem informar accountId: a conta é derivada do cartão de benefício.
    const res = await purchase(cookie, {
      description: "Compra no mercado",
      amount: "120",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      categoryId: mercado.id,
      paymentInstrumentId: card.id,
    });

    expect(res.statusCode).toBe(201);
    const expense = res.json<TransactionDto>();
    expect(expense.nature).toBe("EXPENSE");
    expect(expense.accountId).toBe(account.id);
    expect(expense.categoryId).toBe(mercado.id);
    expect(expense.paymentInstrumentId).toBe(card.id);

    const balance = await getBalance(cookie, account.id);
    expect(balance.balance).toBe("680.0000");

    // Nenhuma nova receita foi criada pela compra (RN-006).
    const incomes = await listIncomes(cookie);
    expect(incomes).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // RN-007 — Restrição de categorias (ALLOW / DENY)
  // -------------------------------------------------------------------------

  it("RN-007 ALLOW: bloqueia despesa em categoria não permitida (422)", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Vale alimentação");
    const mercado = await createCategory(cookie, "Mercado");
    const lazer = await createCategory(cookie, "Lazer");
    await setRestrictions(cookie, account.id, [{ categoryId: mercado.id, mode: "ALLOW" }]);
    const card = await createInstrument(cookie, "Cartão benefício", "BENEFIT_CARD", account.id);

    const res = await purchase(cookie, {
      description: "Lazer indevido",
      amount: "50",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      categoryId: lazer.id,
      paymentInstrumentId: card.id,
    });

    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe("BENEFIT_CATEGORY_RESTRICTED");
  });

  it("RN-007 DENY: bloqueia categoria negada e permite as demais", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Vale alimentação");
    const mercado = await createCategory(cookie, "Mercado");
    const lazer = await createCategory(cookie, "Lazer");
    await setRestrictions(cookie, account.id, [{ categoryId: lazer.id, mode: "DENY" }]);
    const card = await createInstrument(cookie, "Cartão benefício", "BENEFIT_CARD", account.id);

    const blocked = await purchase(cookie, {
      description: "Lazer negado",
      amount: "50",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      categoryId: lazer.id,
      paymentInstrumentId: card.id,
    });
    expect(blocked.statusCode).toBe(422);
    expect(blocked.json().code).toBe("BENEFIT_CATEGORY_RESTRICTED");

    const allowed = await purchase(cookie, {
      description: "Mercado permitido",
      amount: "60",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      categoryId: mercado.id,
      paymentInstrumentId: card.id,
    });
    expect(allowed.statusCode).toBe(201);
  });

  it("RN-007: valida todas as categorias em categorySplits", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Vale alimentação");
    const mercado = await createCategory(cookie, "Mercado");
    const lazer = await createCategory(cookie, "Lazer");
    await setRestrictions(cookie, account.id, [{ categoryId: mercado.id, mode: "ALLOW" }]);
    const card = await createInstrument(cookie, "Cartão benefício", "BENEFIT_CARD", account.id);

    const res = await purchase(cookie, {
      description: "Compra mista",
      amount: "100",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      paymentInstrumentId: card.id,
      categorySplits: [
        { categoryId: mercado.id, amount: "60" },
        { categoryId: lazer.id, amount: "40" },
      ],
    });

    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe("BENEFIT_CATEGORY_RESTRICTED");
  });

  // -------------------------------------------------------------------------
  // Derivação e consistência da conta de benefício
  // -------------------------------------------------------------------------

  it("rejeita conta divergente do cartão de benefício (422)", async () => {
    const { cookie } = await registerUser(app);
    const benefit = await createAccount(cookie, "Vale alimentação");
    const checking = await createAccount(cookie, "Conta corrente", "CHECKING");
    const mercado = await createCategory(cookie, "Mercado");
    await setRestrictions(cookie, benefit.id, [{ categoryId: mercado.id, mode: "ALLOW" }]);
    const card = await createInstrument(cookie, "Cartão benefício", "BENEFIT_CARD", benefit.id);

    const res = await purchase(cookie, {
      description: "Compra",
      amount: "50",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      categoryId: mercado.id,
      paymentInstrumentId: card.id,
      accountId: checking.id,
    });

    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe("BENEFIT_ACCOUNT_MISMATCH");
  });

  it("aplica restrição quando um split de pagamento usa cartão de benefício", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Vale alimentação");
    const mercado = await createCategory(cookie, "Mercado");
    const lazer = await createCategory(cookie, "Lazer");
    await setRestrictions(cookie, account.id, [{ categoryId: lazer.id, mode: "DENY" }]);
    const benefitCard = await createInstrument(
      cookie,
      "Cartão benefício",
      "BENEFIT_CARD",
      account.id,
    );
    const pix = await createInstrument(cookie, "Pix", "PIX");

    const blocked = await purchase(cookie, {
      description: "Pagamento misto negado",
      amount: "120",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      categoryId: lazer.id,
      paymentSplits: [
        { paymentInstrumentId: benefitCard.id, amount: "60" },
        { paymentInstrumentId: pix.id, amount: "60" },
      ],
    });
    expect(blocked.statusCode).toBe(422);
    expect(blocked.json().code).toBe("BENEFIT_CATEGORY_RESTRICTED");

    const allowed = await purchase(cookie, {
      description: "Pagamento misto permitido",
      amount: "120",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      categoryId: mercado.id,
      paymentSplits: [
        { paymentInstrumentId: benefitCard.id, amount: "60" },
        { paymentInstrumentId: pix.id, amount: "60" },
      ],
    });
    expect(allowed.statusCode).toBe(201);
  });

  it("não aplica restrição quando a conta de benefício não possui restrições", async () => {
    const { cookie } = await registerUser(app);
    const account = await createAccount(cookie, "Vale refeição");
    const lazer = await createCategory(cookie, "Lazer");
    const card = await createInstrument(cookie, "Cartão benefício", "BENEFIT_CARD", account.id);

    const res = await purchase(cookie, {
      description: "Compra livre",
      amount: "30",
      transactionDate: "2026-08-10",
      competenceDate: "2026-08",
      categoryId: lazer.id,
      paymentInstrumentId: card.id,
    });

    expect(res.statusCode).toBe(201);
  });
});
