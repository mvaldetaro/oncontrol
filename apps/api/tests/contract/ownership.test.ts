import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { type Session, buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

/**
 * Invariante de propriedade (critério central da Etapa 1): todo recurso criado
 * por A deve retornar 404 quando B (autenticado) tenta lê-lo ou atualizá-lo, e
 * as listagens de B não devem conter os recursos de A.
 */

interface CreatedResource {
  accountId: string;
  incomeSourceId: string;
  categoryId: string;
  paymentInstrumentId: string;
  creditCardId: string;
}

describe("ownership", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  /** Cria os recursos do usuário A e devolve seus ids. */
  async function createResourcesFor(session: Session): Promise<CreatedResource> {
    const account = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie: session.cookie },
      payload: { name: "Conta", type: "CHECKING" },
    });
    const accountId = account.json<{ id: string }>().id;

    const incomeSource = await app.inject({
      method: "POST",
      url: "/income-sources",
      headers: { cookie: session.cookie },
      payload: { name: "Salário", type: "SALARY" },
    });
    const incomeSourceId = incomeSource.json<{ id: string }>().id;

    const category = await app.inject({
      method: "POST",
      url: "/categories",
      headers: { cookie: session.cookie },
      payload: { name: "Moradia" },
    });
    const categoryId = category.json<{ id: string }>().id;

    const instrument = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie: session.cookie },
      payload: { name: "Pix", type: "PIX" },
    });
    const paymentInstrumentId = instrument.json<{ id: string }>().id;

    const card = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie: session.cookie },
      payload: { name: "Nubank", limitAmount: "1000.00", closingDay: 5, dueDay: 15 },
    });
    const creditCardId = card.json<{ id: string }>().id;

    return { accountId, incomeSourceId, categoryId, paymentInstrumentId, creditCardId };
  }

  it("isola os recursos entre usuários (leitura, escrita e listagem)", async () => {
    const a = await registerUser(app, { email: "owner-a@example.com" });
    const b = await registerUser(app, { email: "owner-b@example.com" });

    const resources = await createResourcesFor(a);

    // Leituras de B sobre recursos de A retornam 404.
    const reads: Array<{ url: string }> = [
      { url: `/accounts/${resources.accountId}` },
      { url: `/income-sources/${resources.incomeSourceId}` },
      { url: `/categories/${resources.categoryId}` },
      { url: `/payment-instruments/${resources.paymentInstrumentId}` },
      { url: `/credit-cards/${resources.creditCardId}` },
    ];
    for (const read of reads) {
      const response = await app.inject({
        method: "GET",
        url: read.url,
        headers: { cookie: b.cookie },
      });
      expect(response.statusCode, `GET ${read.url} deveria ser 404`).toBe(404);
    }

    // Escritas (PATCH) de B sobre recursos de A também retornam 404.
    const patchAccount = await app.inject({
      method: "PATCH",
      url: `/accounts/${resources.accountId}`,
      headers: { cookie: b.cookie },
      payload: { name: "Intruso" },
    });
    expect(patchAccount.statusCode).toBe(404);

    const patchIncomeSource = await app.inject({
      method: "PATCH",
      url: `/income-sources/${resources.incomeSourceId}`,
      headers: { cookie: b.cookie },
      payload: { name: "Intruso", isActive: true },
    });
    expect(patchIncomeSource.statusCode).toBe(404);

    const patchCategory = await app.inject({
      method: "PATCH",
      url: `/categories/${resources.categoryId}`,
      headers: { cookie: b.cookie },
      payload: { name: "Intruso", isActive: true },
    });
    expect(patchCategory.statusCode).toBe(404);

    const patchInstrument = await app.inject({
      method: "PATCH",
      url: `/payment-instruments/${resources.paymentInstrumentId}`,
      headers: { cookie: b.cookie },
      payload: { name: "Intruso" },
    });
    expect(patchInstrument.statusCode).toBe(404);

    const patchCard = await app.inject({
      method: "PATCH",
      url: `/credit-cards/${resources.creditCardId}`,
      headers: { cookie: b.cookie },
      payload: { name: "Intruso" },
    });
    expect(patchCard.statusCode).toBe(404);

    // As listagens de B não contêm os recursos de A.
    const listUrls = [
      "/accounts",
      "/income-sources",
      "/categories",
      "/payment-instruments",
      "/credit-cards",
    ];
    for (const url of listUrls) {
      const response = await app.inject({
        method: "GET",
        url,
        headers: { cookie: b.cookie },
      });
      expect(response.statusCode, `GET ${url} deveria ser 200`).toBe(200);
      expect(response.json<unknown[]>(), `GET ${url} deveria estar vazio para B`).toEqual([]);
    }
  });
});
