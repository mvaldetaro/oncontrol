import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

/**
 * Contrato do módulo de categorias (Etapa 1): CRUD, hierarquia via `parentId`,
 * validação de propriedade do pai e proteção contra auto-parentesco.
 */

interface CategoryDto {
  id: string;
  name: string;
  parentId: string | null;
  type: string | null;
  isActive: boolean;
}

describe("categories", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("cria, lista e busca categoria", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name: "Moradia" },
    });

    expect(created.statusCode).toBe(201);
    const category = created.json<CategoryDto>();
    expect(category.parentId).toBeNull();
    expect(category.isActive).toBe(true);

    const list = await app.inject({
      method: "GET",
      url: "/categories",
      headers: { cookie },
    });
    expect(list.json<CategoryDto[]>()).toHaveLength(1);

    const get = await app.inject({
      method: "GET",
      url: `/categories/${category.id}`,
      headers: { cookie },
    });
    expect(get.statusCode).toBe(200);
    expect(get.json<CategoryDto>().name).toBe("Moradia");
  });

  it("estabelece hierarquia via parentId", async () => {
    const { cookie } = await registerUser(app);

    const parent = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name: "Moradia" },
    });
    const parentId = parent.json<CategoryDto>().id;

    const child = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name: "Aluguel", parentId },
    });

    expect(child.statusCode).toBe(201);
    expect(child.json<CategoryDto>().parentId).toBe(parentId);
  });

  it("retorna 404 ao usar categoria pai de outro usuário", async () => {
    const a = await registerUser(app, { email: "categoria-a@example.com" });
    const b = await registerUser(app, { email: "categoria-b@example.com" });

    const foreignParent = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie: b.cookie },
      payload: { name: "Pai de B" },
    });
    const foreignParentId = foreignParent.json<CategoryDto>().id;

    const response = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie: a.cookie },
      payload: { name: "Filha intrusa", parentId: foreignParentId },
    });

    expect(response.statusCode).toBe(404);
  });

  it("rejeita auto-parentesco com 400 CATEGORY_SELF_PARENT", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name: "Raiz" },
    });
    const id = created.json<CategoryDto>().id;

    const response = await app.inject({
      method: "PATCH",
      url: `/categories/${id}`,
      headers: { cookie },
      payload: { parentId: id, isActive: true },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe("CATEGORY_SELF_PARENT");
  });

  it("exige isActive no PATCH e renomeia categoria", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name: "Lazer" },
    });
    const id = created.json<CategoryDto>().id;

    const withoutIsActive = await app.inject({
      method: "PATCH",
      url: `/categories/${id}`,
      headers: { cookie },
      payload: { name: "Sem isActive" },
    });
    expect(withoutIsActive.statusCode).toBe(400);

    const withIsActive = await app.inject({
      method: "PATCH",
      url: `/categories/${id}`,
      headers: { cookie },
      payload: { name: "Entretenimento", isActive: false },
    });
    expect(withIsActive.statusCode).toBe(200);
    const patched = withIsActive.json<CategoryDto>();
    expect(patched.name).toBe("Entretenimento");
    expect(patched.isActive).toBe(false);
  });

  it("DELETE arquiva categoria (soft delete) e é idempotente", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie },
      payload: { name: "Moradia" },
    });
    const id = created.json<CategoryDto>().id;

    const del = await app.inject({
      method: "DELETE",
      url: `/categories/${id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const get = await app.inject({
      method: "GET",
      url: `/categories/${id}`,
      headers: { cookie },
    });
    expect(get.json<CategoryDto>().isActive).toBe(false);

    // Repetir a exclusão é idempotente.
    const again = await app.inject({
      method: "DELETE",
      url: `/categories/${id}`,
      headers: { cookie },
    });
    expect(again.statusCode).toBe(204);
  });

  it("DELETE retorna 404 para categoria de outro usuário", async () => {
    const a = await registerUser(app, { email: "cat-del-a@example.com" });
    const b = await registerUser(app, { email: "cat-del-b@example.com" });

    const created = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie: a.cookie },
      payload: { name: "De A" },
    });
    const id = created.json<CategoryDto>().id;

    const del = await app.inject({
      method: "DELETE",
      url: `/categories/${id}`,
      headers: { cookie: b.cookie },
    });
    expect(del.statusCode).toBe(404);
  });
});
