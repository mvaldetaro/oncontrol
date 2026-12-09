import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

/**
 * Contrato do módulo de instrumentos de pagamento e cartões de crédito
 * (Etapa 1): CRUD e validação de vínculos (conta/cartão) conforme o tipo.
 */

interface PaymentInstrumentDto {
  id: string;
  name: string;
  type: string;
  accountId: string | null;
  creditCardId: string | null;
  isActive: boolean;
}

interface CreditCardDto {
  id: string;
  name: string;
  institution: string | null;
  limitAmount: string;
  closingDay: number;
  dueDay: number;
  defaultSettlementAccountId: string | null;
  isActive: boolean;
}

describe("payment-instruments", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("cria, lista, busca e atualiza instrumento PIX", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name: "Pix Pessoal", type: "PIX" },
    });

    expect(created.statusCode).toBe(201);
    const instrument = created.json<PaymentInstrumentDto>();
    expect(instrument.accountId).toBeNull();
    expect(instrument.creditCardId).toBeNull();
    expect(instrument.isActive).toBe(true);

    const list = await app.inject({
      method: "GET",
      url: "/payment-instruments",
      headers: { cookie },
    });
    expect(list.json<PaymentInstrumentDto[]>()).toHaveLength(1);

    const get = await app.inject({
      method: "GET",
      url: `/payment-instruments/${instrument.id}`,
      headers: { cookie },
    });
    expect(get.statusCode).toBe(200);

    const patched = await app.inject({
      method: "PATCH",
      url: `/payment-instruments/${instrument.id}`,
      headers: { cookie },
      payload: { name: "Pix Renomeado", isActive: false },
    });
    expect(patched.statusCode).toBe(200);
    const updated = patched.json<PaymentInstrumentDto>();
    expect(updated.name).toBe("Pix Renomeado");
    expect(updated.isActive).toBe(false);
  });

  it("cria instrumento CREDIT_CARD vinculado a um cartão", async () => {
    const { cookie } = await registerUser(app);

    const card = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie },
      payload: { name: "Nubank", limitAmount: "5000.00", closingDay: 5, dueDay: 15 },
    });
    const cardId = card.json<CreditCardDto>().id;

    const created = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name: "Cartão Nubank", type: "CREDIT_CARD", creditCardId: cardId },
    });

    expect(created.statusCode).toBe(201);
    expect(created.json<PaymentInstrumentDto>().creditCardId).toBe(cardId);
  });

  it("cria instrumento BENEFIT_CARD vinculado a conta BENEFIT", async () => {
    const { cookie } = await registerUser(app);

    const account = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name: "Benefício", type: "BENEFIT" },
    });
    const accountId = account.json<{ id: string }>().id;

    const created = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name: "Cartão benefício", type: "BENEFIT_CARD", accountId },
    });

    expect(created.statusCode).toBe(201);
    expect(created.json<PaymentInstrumentDto>().accountId).toBe(accountId);
  });

  it("rejeita CREDIT_CARD sem cartão (400 INSTRUMENT_CREDIT_CARD_REQUIRED)", async () => {
    const { cookie } = await registerUser(app);

    const response = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name: "Cartão sem vínculo", type: "CREDIT_CARD" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe("INSTRUMENT_CREDIT_CARD_REQUIRED");
  });

  it("rejeita BENEFIT_CARD sem conta (400 INSTRUMENT_BENEFIT_ACCOUNT_REQUIRED)", async () => {
    const { cookie } = await registerUser(app);

    const response = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name: "Benefício sem conta", type: "BENEFIT_CARD" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe("INSTRUMENT_BENEFIT_ACCOUNT_REQUIRED");
  });

  it("rejeita BENEFIT_CARD sobre conta CHECKING (400 INSTRUMENT_BENEFIT_ACCOUNT)", async () => {
    const { cookie } = await registerUser(app);

    const account = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie },
      payload: { name: "Conta corrente", type: "CHECKING" },
    });
    const accountId = account.json<{ id: string }>().id;

    const response = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name: "Benefício inválido", type: "BENEFIT_CARD", accountId },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe("INSTRUMENT_BENEFIT_ACCOUNT");
  });
});

describe("credit-cards", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("cria cartão com limite decimal e CRUD", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie },
      payload: { name: "Nubank", limitAmount: "5000.00", closingDay: 5, dueDay: 15 },
    });

    expect(created.statusCode).toBe(201);
    const card = created.json<CreditCardDto>();
    expect(card.limitAmount).toBe("5000.0000");
    expect(card.institution).toBeNull();
    expect(card.defaultSettlementAccountId).toBeNull();

    const list = await app.inject({
      method: "GET",
      url: "/credit-cards",
      headers: { cookie },
    });
    expect(list.json<CreditCardDto[]>()).toHaveLength(1);

    const get = await app.inject({
      method: "GET",
      url: `/credit-cards/${card.id}`,
      headers: { cookie },
    });
    expect(get.statusCode).toBe(200);

    const patched = await app.inject({
      method: "PATCH",
      url: `/credit-cards/${card.id}`,
      headers: { cookie },
      payload: { name: "Nubank Gold", isActive: false },
    });
    expect(patched.statusCode).toBe(200);
    const updated = patched.json<CreditCardDto>();
    expect(updated.name).toBe("Nubank Gold");
    expect(updated.isActive).toBe(false);
  });

  it("vincula conta de liquidação de propriedade do usuário", async () => {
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
      url: "/credit-cards",
      headers: { cookie },
      payload: {
        name: "Inter",
        limitAmount: "3000.00",
        closingDay: 1,
        dueDay: 10,
        defaultSettlementAccountId: accountId,
      },
    });

    expect(created.statusCode).toBe(201);
    expect(created.json<CreditCardDto>().defaultSettlementAccountId).toBe(accountId);
  });

  it("retorna 404 ao usar conta de liquidação de outro usuário", async () => {
    const a = await registerUser(app, { email: "cartao-a@example.com" });
    const b = await registerUser(app, { email: "cartao-b@example.com" });

    const foreignAccount = await app.inject({
      method: "POST",
      url: "/accounts",
      headers: { cookie: b.cookie },
      payload: { name: "Conta de B", type: "CHECKING" },
    });
    const foreignAccountId = foreignAccount.json<{ id: string }>().id;

    const response = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie: a.cookie },
      payload: {
        name: "Cartão intruso",
        limitAmount: "1000.00",
        closingDay: 1,
        dueDay: 10,
        defaultSettlementAccountId: foreignAccountId,
      },
    });

    expect(response.statusCode).toBe(404);
  });

  it("DELETE arquiva cartão de crédito (soft delete)", async () => {
    const { cookie } = await registerUser(app);

    const created = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie },
      payload: { name: "Nubank", limitAmount: "5000", closingDay: 5, dueDay: 15 },
    });
    const id = created.json<CreditCardDto>().id;

    const del = await app.inject({
      method: "DELETE",
      url: `/credit-cards/${id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const get = await app.inject({
      method: "GET",
      url: `/credit-cards/${id}`,
      headers: { cookie },
    });
    expect(get.json<CreditCardDto>().isActive).toBe(false);
  });

  it("DELETE retorna 404 para cartão de outro usuário", async () => {
    const a = await registerUser(app, { email: "card-del-a@example.com" });
    const b = await registerUser(app, { email: "card-del-b@example.com" });

    const created = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie: a.cookie },
      payload: { name: "Nubank A", limitAmount: "1000", closingDay: 1, dueDay: 10 },
    });
    const id = created.json<CreditCardDto>().id;

    const del = await app.inject({
      method: "DELETE",
      url: `/credit-cards/${id}`,
      headers: { cookie: b.cookie },
    });
    expect(del.statusCode).toBe(404);
  });
});
