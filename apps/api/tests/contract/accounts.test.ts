import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

/**
 * Contrato do módulo de contas (Etapa 1): CRUD, campos de benefício e restrições
 * por categoria, sempre escopados ao usuário autenticado.
 */

interface AccountDto {
  id: string;
  name: string;
  type: string;
  institution: string | null;
  currency: string;
  initialBalance: string;
  isRestricted: boolean;
  isActive: boolean;
  benefitPayingSource: string | null;
  benefitCreditDay: number | null;
  benefitExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

describe("accounts", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("cria conta CHECKING com saldo decimal e campos padrão", async () => {
    const { cookie } = await registerUser(app);

    const response = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name: "Conta corrente", type: "CHECKING" },
    });

    expect(response.statusCode).toBe(201);
    const account = response.json<AccountDto>();
    expect(account.initialBalance).toBe("0.0000");
    expect(account.currency).toBe("BRL");
    expect(account.institution).toBeNull();
    expect(account.isRestricted).toBe(false);
    expect(account.isActive).toBe(true);
  });

  it("persiste campos de benefício em conta BENEFIT", async () => {
    const { cookie } = await registerUser(app);

    const response = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: {
        name: "Vale alimentação",
        type: "BENEFIT",
        benefitPayingSource: "Sodexo",
        benefitCreditDay: 5,
        benefitExpiresAt: "2030-01-01",
      },
    });

    expect(response.statusCode).toBe(201);
    const account = response.json<AccountDto>();
    expect(account.benefitPayingSource).toBe("Sodexo");
    expect(account.benefitCreditDay).toBe(5);
    expect(account.benefitExpiresAt).toBe("2030-01-01");
  });

  it("zera campos de benefício em conta não-BENEFIT", async () => {
    const { cookie } = await registerUser(app);

    const response = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: {
        name: "Poupança",
        type: "SAVINGS",
        benefitPayingSource: "Ignorado",
        benefitCreditDay: 10,
        benefitExpiresAt: "2030-01-01",
      },
    });

    expect(response.statusCode).toBe(201);
    const account = response.json<AccountDto>();
    expect(account.benefitPayingSource).toBeNull();
    expect(account.benefitCreditDay).toBeNull();
    expect(account.benefitExpiresAt).toBeNull();
  });

  it("lista apenas as contas do usuário autenticado", async () => {
    const a = await registerUser(app, { email: "lista-a@example.com" });
    const b = await registerUser(app, { email: "lista-b@example.com" });

    const createA = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie: a.cookie },
      payload: { name: "Conta A", type: "CHECKING" },
    });
    const createB = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie: b.cookie },
      payload: { name: "Conta B", type: "CHECKING" },
    });

    const idA = createA.json<AccountDto>().id;
    const idB = createB.json<AccountDto>().id;

    const list = await app.inject({
      method: "GET",
      url: "/accounts",
      headers: { cookie: a.cookie },
    });
    const ids = list.json<AccountDto[]>().map((account) => account.id);

    expect(ids).toContain(idA);
    expect(ids).not.toContain(idB);
  });

  it("busca conta por id", async () => {
    const { cookie } = await registerUser(app);
    const created = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name: "Investimentos", type: "INVESTMENT" },
    });
    const id = created.json<AccountDto>().id;

    const response = await app.inject({
      method: "GET",
      url: `/accounts/${id}`,
      headers: { cookie },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<AccountDto>().name).toBe("Investimentos");
  });

  it("atualiza conta parcialmente (nome e isActive)", async () => {
    const { cookie } = await registerUser(app);
    const created = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name: "Antiga", type: "CHECKING" },
    });
    const id = created.json<AccountDto>().id;

    const response = await app.inject({
      method: "PATCH",
      url: `/accounts/${id}`,
      headers: { cookie },
      payload: { name: "Renomeada", isActive: false },
    });

    expect(response.statusCode).toBe(200);
    const account = response.json<AccountDto>();
    expect(account.name).toBe("Renomeada");
    expect(account.isActive).toBe(false);
  });

  it("retorna 404 ao acessar conta de outro usuário (get e patch)", async () => {
    const a = await registerUser(app, { email: "dono-a@example.com" });
    const b = await registerUser(app, { email: "dono-b@example.com" });

    const created = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie: a.cookie },
      payload: { name: "Conta A", type: "CHECKING" },
    });
    const id = created.json<AccountDto>().id;

    const getForeign = await app.inject({
      method: "GET",
      url: `/accounts/${id}`,
      headers: { cookie: b.cookie },
    });
    expect(getForeign.statusCode).toBe(404);

    const patchForeign = await app.inject({
      method: "PATCH",
      url: `/accounts/${id}`,
      headers: { cookie: b.cookie },
      payload: { name: "Intruso" },
    });
    expect(patchForeign.statusCode).toBe(404);
  });

  it("define e lista restrições por categoria", async () => {
    const { cookie } = await registerUser(app);

    const account = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name: "Benefício", type: "BENEFIT" },
    });
    const accountId = account.json<AccountDto>().id;

    const category = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name: "Alimentação" },
    });
    const categoryId = category.json<{ id: string }>().id;

    const put = await app.inject({
      method: "PUT",
      url: `/accounts/${accountId}/restrictions`,
      headers: { cookie },
      payload: [{ categoryId, mode: "DENY" }],
    });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toEqual([{ categoryId, mode: "DENY" }]);

    const list = await app.inject({
      method: "GET",
      url: `/accounts/${accountId}/restrictions`,
      headers: { cookie },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([{ categoryId, mode: "DENY" }]);
  });

  it("retorna 404 ao restringir categoria de outro usuário", async () => {
    const a = await registerUser(app, { email: "restricao-a@example.com" });
    const b = await registerUser(app, { email: "restricao-b@example.com" });

    const account = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie: a.cookie },
      payload: { name: "Benefício A", type: "BENEFIT" },
    });
    const accountId = account.json<AccountDto>().id;

    const foreignCategory = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie: b.cookie },
      payload: { name: "Categoria de B" },
    });
    const foreignCategoryId = foreignCategory.json<{ id: string }>().id;

    const response = await app.inject({
      method: "PUT",
      url: `/accounts/${accountId}/restrictions`,
      headers: { cookie: a.cookie },
      payload: [{ categoryId: foreignCategoryId, mode: "DENY" }],
    });

    expect(response.statusCode).toBe(404);
  });
});
