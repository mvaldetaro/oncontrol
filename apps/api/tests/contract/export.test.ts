import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface IdDto {
  id: string;
}

interface TransactionDto {
  id: string;
  nature: string;
  amount: string;
  isEssential: boolean;
}

describe("export", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function seed(cookie: string): Promise<void> {
    const account = await app
      .inject({
        method: "POST",
        url: "/accounts",
        headers: { cookie },
        payload: { name: "Conta", type: "CHECKING" },
      })
      .then((res) => res.json<IdDto>());
    const category = await app
      .inject({
        method: "POST",
        url: "/categories",
        headers: { cookie },
        payload: { name: "Moradia" },
      })
      .then((res) => res.json<IdDto>());
    const instrument = await app
      .inject({
        method: "POST",
        url: "/payment-instruments",
        headers: { cookie },
        payload: { name: "Pix", type: "PIX" },
      })
      .then((res) => res.json<IdDto>());

    await app.inject({
      method: "POST",
      url: "/incomes",
      headers: { cookie },
      payload: {
        description: "Salário",
        amount: "6000",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        accountId: account.id,
      },
    });
    await app.inject({
      method: "POST",
      url: "/expenses",
      headers: { cookie },
      payload: {
        description: "Aluguel",
        amount: "1000",
        transactionDate: "2026-08-15",
        competenceDate: "2026-08",
        categoryId: category.id,
        paymentInstrumentId: instrument.id,
        accountId: account.id,
        isEssential: true,
      },
    });
  }

  it("exporta movimentações em JSON (RNF-007)", async () => {
    const { cookie } = await registerUser(app);
    await seed(cookie);

    const res = await app.inject({
      method: "GET",
      url: "/export/transactions?format=json",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("application/json");
    const transactions = res.json<TransactionDto[]>();
    expect(transactions).toHaveLength(2);
    expect(transactions.map((tx) => tx.nature).sort()).toEqual(["EXPENSE", "INCOME"]);
  });

  it("exporta movimentações em CSV com cabeçalho", async () => {
    const { cookie } = await registerUser(app);
    await seed(cookie);

    const res = await app.inject({
      method: "GET",
      url: "/export/transactions?format=csv",
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");

    const lines = res.body.split("\n");
    expect(lines[0]).toContain("transaction_date");
    expect(lines).toHaveLength(3); // cabeçalho + 2 linhas
  });

  it("aplica os filtros de movimentação na exportação (RF-036)", async () => {
    const { cookie } = await registerUser(app);
    await seed(cookie);

    const expenses = await app.inject({
      method: "GET",
      url: "/export/transactions?format=json&nature=EXPENSE",
      headers: { cookie },
    });
    expect(expenses.json<TransactionDto[]>()).toHaveLength(1);

    const essential = await app.inject({
      method: "GET",
      url: "/export/transactions?format=json&isEssential=true",
      headers: { cookie },
    });
    const essentialList = essential.json<TransactionDto[]>();
    expect(essentialList).toHaveLength(1);
    expect(essentialList[0]?.nature).toBe("EXPENSE");
  });
});
