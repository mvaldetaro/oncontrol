import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

/**
 * Contrato do módulo de fontes de receita (Etapa 1): CRUD, validação de
 * `defaultAccountId` e obrigatoriedade de `isActive` no PATCH.
 */

interface IncomeSourceDto {
  id: string;
  name: string;
  type: string;
  defaultAccountId: string | null;
  isActive: boolean;
}

describe("income-sources", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("cria, lista e busca fonte de receita", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/income-sources",
      headers: { cookie },
      payload: { name: "Salário", type: "SALARY" },
    });

    expect(created.statusCode).toBe(201);
    const source = created.json<IncomeSourceDto>();
    expect(source.defaultAccountId).toBeNull();
    expect(source.isActive).toBe(true);

    const list = await app.inject({
      method: "GET",
      url: "/income-sources",
      headers: { cookie },
    });
    expect(list.json<IncomeSourceDto[]>()).toHaveLength(1);

    const get = await app.inject({
      method: "GET",
      url: `/income-sources/${source.id}`,
      headers: { cookie },
    });
    expect(get.statusCode).toBe(200);
    expect(get.json<IncomeSourceDto>().name).toBe("Salário");
  });

  it("vincula conta padrão de propriedade do usuário", async () => {
    const { cookie } = await registerUser(app);

    const account = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name: "Conta", type: "CHECKING" },
    });
    const accountId = account.json<{ id: string }>().id;

    const created = await app.inject({
      method: "POST",
      url: "/income-sources",
      headers: { cookie },
      payload: { name: "Freela", type: "FREELANCE", defaultAccountId: accountId },
    });

    expect(created.statusCode).toBe(201);
    expect(created.json<IncomeSourceDto>().defaultAccountId).toBe(accountId);
  });

  it("retorna 404 ao usar conta padrão de outro usuário", async () => {
    const a = await registerUser(app, { email: "renda-a@example.com" });
    const b = await registerUser(app, { email: "renda-b@example.com" });

    const foreignAccount = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie: b.cookie },
      payload: { name: "Conta de B", type: "CHECKING" },
    });
    const foreignAccountId = foreignAccount.json<{ id: string }>().id;

    const response = await app.inject({
      method: "POST",
      url: "/income-sources",
      headers: { cookie: a.cookie },
      payload: { name: "Intrusa", type: "OTHER", defaultAccountId: foreignAccountId },
    });

    expect(response.statusCode).toBe(404);
  });

  it("exige isActive no PATCH (400 quando ausente)", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/income-sources",
      headers: { cookie },
      payload: { name: "Bônus", type: "BONUS" },
    });
    const id = created.json<IncomeSourceDto>().id;

    const withoutIsActive = await app.inject({
      method: "PATCH",
      url: `/income-sources/${id}`,
      headers: { cookie },
      payload: { name: "Sem isActive" },
    });
    expect(withoutIsActive.statusCode).toBe(400);

    const withIsActive = await app.inject({
      method: "PATCH",
      url: `/income-sources/${id}`,
      headers: { cookie },
      payload: { name: "Renomeada", isActive: false },
    });
    expect(withIsActive.statusCode).toBe(200);
    const patched = withIsActive.json<IncomeSourceDto>();
    expect(patched.name).toBe("Renomeada");
    expect(patched.isActive).toBe(false);
  });
});
