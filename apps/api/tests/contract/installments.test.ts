import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { auditLogs } from "@oncontrol/db";

import { buildTestApp, registerUser, truncateTables } from "../helpers/test-context";

interface InstallmentDto {
  id: string;
  installmentLegId: string;
  sequence: number;
  amount: string;
  competenceDate: string;
  dueDate: string;
  status: string;
  invoiceId: string | null;
  transactionId: string | null;
}

interface InstallmentLegDto {
  id: string;
  paymentInstrumentId: string;
  financedAmount: string;
  installmentCount: number;
  firstCompetenceDate: string;
  firstDueDate: string;
  installments: InstallmentDto[];
}

interface InstallmentPlanDto {
  id: string;
  description: string;
  categoryId: string | null;
  totalAmount: string;
  purchaseDate: string;
  startDate: string;
  status: string;
  legs: InstallmentLegDto[];
  summary: {
    paidAmount: string;
    remainingAmount: string;
    paidCount: number;
    remainingCount: number;
    totalCount: number;
    endDate: string;
    durationMonths: number;
    nextInstallment: InstallmentDto | null;
  };
}

function first<T>(items: T[]): T {
  const item = items[0];
  if (item === undefined) {
    throw new Error("Esperava ao menos um elemento");
  }
  return item;
}

describe("installments", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function createCreditCard(cookie: string, name: string) {
    const res = await app.inject({
      method: "POST",
      url: "/credit-cards",
      headers: { cookie },
      payload: { name, limitAmount: "5000", closingDay: 10, dueDay: 5 },
    });
    return res.json<{ id: string }>();
  }

  async function createCreditCardInstrument(cookie: string, name: string, creditCardId: string) {
    const res = await app.inject({
      method: "POST",
      url: "/payment-instruments",
      headers: { cookie },
      payload: { name, type: "CREDIT_CARD", creditCardId },
    });
    return res.json<{ id: string }>();
  }

  async function createInstallmentPlan(cookie: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/installment-plans",
      headers: { cookie },
      payload,
    });
  }

  async function listPlans(cookie: string) {
    const res = await app.inject({
      method: "GET",
      url: "/installment-plans",
      headers: { cookie },
    });
    return res.json<InstallmentPlanDto[]>();
  }

  async function listTimeline(cookie: string) {
    const res = await app.inject({
      method: "GET",
      url: "/installments",
      headers: { cookie },
    });
    return res.json<Array<{ id: string; planId: string; dueDate: string; sequence: number }>>();
  }

  it("CA-009: parcelamento simples gera 12 prestações com total e restante", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const res = await createInstallmentPlan(cookie, {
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
    });
    expect(res.statusCode).toBe(201);
    const plan = res.json<InstallmentPlanDto>();

    expect(plan.legs).toHaveLength(1);
    expect(plan.legs[0]?.installments).toHaveLength(12);
    expect(plan.legs[0]?.installments[0]?.sequence).toBe(1);
    expect(plan.legs[0]?.installments[11]?.sequence).toBe(12);

    expect(plan.totalAmount).toBe("1200.0000");
    expect(plan.summary.totalCount).toBe(12);
    expect(plan.summary.remainingAmount).toBe("1200.0000");
    expect(plan.summary.remainingCount).toBe(12);
    expect(plan.summary.endDate).toBe("2027-07-10");
    expect(plan.summary.durationMonths).toBe(12);
    expect(plan.summary.nextInstallment?.sequence).toBe(1);
  });

  it("CA-010: compromisso dividido em dois cartões mantém um único plano (soma = total)", async () => {
    const { cookie } = await registerUser(app);
    const cardA = await createCreditCard(cookie, "Cartão A");
    const cardB = await createCreditCard(cookie, "Cartão B");
    const instrumentA = await createCreditCardInstrument(cookie, "Cartão A crédito", cardA.id);
    const instrumentB = await createCreditCardInstrument(cookie, "Cartão B crédito", cardB.id);

    const res = await createInstallmentPlan(cookie, {
      description: "Compra dividida",
      totalAmount: "2400",
      purchaseDate: "2026-08-01",
      startDate: "2026-08-01",
      legs: [
        {
          paymentInstrumentId: instrumentA.id,
          financedAmount: "1200",
          installmentCount: 6,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
        {
          paymentInstrumentId: instrumentB.id,
          financedAmount: "1200",
          installmentCount: 12,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
      ],
    });
    expect(res.statusCode).toBe(201);
    const plan = res.json<InstallmentPlanDto>();

    expect(plan.legs).toHaveLength(2);
    expect(plan.totalAmount).toBe("2400.0000");
    // Partes independentes: 6 + 12 = 18 prestações no total.
    expect(plan.summary.totalCount).toBe(18);
    expect(plan.legs[0]?.installments).toHaveLength(6);
    expect(plan.legs[1]?.installments).toHaveLength(12);
    expect(plan.legs[0]?.paymentInstrumentId).toBe(instrumentA.id);
    expect(plan.legs[1]?.paymentInstrumentId).toBe(instrumentB.id);
    // A duração total vai até a última prestação da parte mais longa (12 meses).
    expect(plan.summary.endDate).toBe("2027-07-10");
    expect(plan.summary.durationMonths).toBe(12);
  });

  it("CA-011: parcelamento atravessa o ano sem tratamento especial", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const res = await createInstallmentPlan(cookie, {
      description: "Curso",
      totalAmount: "600",
      purchaseDate: "2026-11-01",
      startDate: "2026-11-01",
      legs: [
        {
          paymentInstrumentId: instrument.id,
          financedAmount: "600",
          installmentCount: 3,
          firstCompetenceDate: "2026-11",
          firstDueDate: "2026-11-15",
        },
      ],
    });
    const plan = res.json<InstallmentPlanDto>();
    const installments = first(plan.legs).installments;

    expect(installments[0]?.competenceDate).toBe("2026-11");
    expect(installments[1]?.competenceDate).toBe("2026-12");
    expect(installments[2]?.competenceDate).toBe("2027-01");
    expect(plan.summary.endDate).toBe("2027-01-15");
  });

  it("RN-014: rejeita quando a soma das partes difere do valor total (422)", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const res = await createInstallmentPlan(cookie, {
      description: "TV",
      totalAmount: "1200",
      purchaseDate: "2026-08-01",
      startDate: "2026-08-01",
      legs: [
        {
          paymentInstrumentId: instrument.id,
          financedAmount: "1000",
          installmentCount: 10,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
      ],
    });
    expect(res.statusCode).toBe(422);
    expect(res.json<{ code: string }>().code).toBe("INSTALLMENT_LEG_SUM_MISMATCH");
  });

  it("RNF-010: a geração é determinística — reexecução da listagem não duplica prestações", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    await createInstallmentPlan(cookie, {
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
    });

    const plans = await listPlans(cookie);
    expect(plans).toHaveLength(1);
    const timeline = await listTimeline(cookie);
    expect(timeline).toHaveLength(12);
  });

  it("RF-024: ajusta uma prestação individualmente e preserva o histórico", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const createRes = await createInstallmentPlan(cookie, {
      description: "TV",
      totalAmount: "100",
      purchaseDate: "2026-08-01",
      startDate: "2026-08-01",
      legs: [
        {
          paymentInstrumentId: instrument.id,
          financedAmount: "100",
          installmentCount: 3,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
      ],
    });
    const plan = createRes.json<InstallmentPlanDto>();
    const installment = first(plan.legs).installments[1];
    if (installment === undefined) {
      throw new Error("Prestação ausente");
    }

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/installments/${installment.id}`,
      headers: { cookie },
      payload: { dueDate: "2026-09-20", status: "CANCELLED" },
    });
    expect(patchRes.statusCode).toBe(200);
    const patched = patchRes.json<InstallmentDto>();
    expect(patched.dueDate).toBe("2026-09-20");
    expect(patched.status).toBe("CANCELLED");

    const auditRows = await app.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityId, installment.id));
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]?.entityType).toBe("installment");
    expect(auditRows[0]?.action).toBe("UPDATE");
  });

  it("retorna 404 ao acessar parcelamento de outro usuário", async () => {
    const a = await registerUser(app, { email: "inst-a@example.com" });
    const b = await registerUser(app, { email: "inst-b@example.com" });

    const cardA = await createCreditCard(a.cookie, "Nubank A");
    const instrumentA = await createCreditCardInstrument(a.cookie, "Nubank A crédito", cardA.id);
    const createRes = await createInstallmentPlan(a.cookie, {
      description: "TV",
      totalAmount: "1200",
      purchaseDate: "2026-08-01",
      startDate: "2026-08-01",
      legs: [
        {
          paymentInstrumentId: instrumentA.id,
          financedAmount: "1200",
          installmentCount: 12,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
      ],
    });
    const plan = createRes.json<InstallmentPlanDto>();

    const getRes = await app.inject({
      method: "GET",
      url: `/installment-plans/${plan.id}`,
      headers: { cookie: b.cookie },
    });
    expect(getRes.statusCode).toBe(404);

    const installment = first(plan.legs).installments[0];
    if (installment === undefined) {
      throw new Error("Prestação ausente");
    }
    const patchRes = await app.inject({
      method: "PATCH",
      url: `/installments/${installment.id}`,
      headers: { cookie: b.cookie },
      payload: { status: "CANCELLED" },
    });
    expect(patchRes.statusCode).toBe(404);
  });

  it("timeline lista as prestações ordenadas por vencimento", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    await createInstallmentPlan(cookie, {
      description: "Curso",
      totalAmount: "300",
      purchaseDate: "2026-08-01",
      startDate: "2026-08-01",
      legs: [
        {
          paymentInstrumentId: instrument.id,
          financedAmount: "300",
          installmentCount: 3,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
      ],
    });

    const timeline = await listTimeline(cookie);
    expect(timeline).toHaveLength(3);
    expect(timeline[0]?.dueDate).toBe("2026-08-10");
    expect(timeline[1]?.dueDate).toBe("2026-09-10");
    expect(timeline[2]?.dueDate).toBe("2026-10-10");
  });

  it("DELETE cancela compromisso parcelado e suas prestações", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const createRes = await createInstallmentPlan(cookie, {
      description: "TV",
      totalAmount: "300",
      purchaseDate: "2026-08-01",
      startDate: "2026-08-01",
      legs: [
        {
          paymentInstrumentId: instrument.id,
          financedAmount: "300",
          installmentCount: 3,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
      ],
    });
    const plan = createRes.json<InstallmentPlanDto>();

    const del = await app.inject({
      method: "DELETE",
      url: `/installment-plans/${plan.id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const get = await app.inject({
      method: "GET",
      url: `/installment-plans/${plan.id}`,
      headers: { cookie },
    });
    const cancelled = get.json<InstallmentPlanDto>();
    expect(cancelled.status).toBe("CANCELLED");
    for (const leg of cancelled.legs) {
      for (const installment of leg.installments) {
        expect(installment.status).toBe("CANCELLED");
      }
    }
  });

  it("DELETE cancela prestação individual não realizada", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const createRes = await createInstallmentPlan(cookie, {
      description: "TV",
      totalAmount: "300",
      purchaseDate: "2026-08-01",
      startDate: "2026-08-01",
      legs: [
        {
          paymentInstrumentId: instrument.id,
          financedAmount: "300",
          installmentCount: 3,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
      ],
    });
    const plan = createRes.json<InstallmentPlanDto>();
    const installment = first(plan.legs).installments[0];
    if (installment === undefined) {
      throw new Error("Prestação ausente");
    }

    const del = await app.inject({
      method: "DELETE",
      url: `/installments/${installment.id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);

    const get = await app.inject({
      method: "GET",
      url: `/installment-plans/${plan.id}`,
      headers: { cookie },
    });
    const refreshed = get.json<InstallmentPlanDto>();
    expect(first(refreshed.legs).installments[0]?.status).toBe("CANCELLED");
  });

  it("DELETE rejeita cancelar prestação já realizada (422)", async () => {
    const { cookie } = await registerUser(app);
    const card = await createCreditCard(cookie, "Nubank");
    const instrument = await createCreditCardInstrument(cookie, "Nubank crédito", card.id);

    const createRes = await createInstallmentPlan(cookie, {
      description: "TV",
      totalAmount: "300",
      purchaseDate: "2026-08-01",
      startDate: "2026-08-01",
      legs: [
        {
          paymentInstrumentId: instrument.id,
          financedAmount: "300",
          installmentCount: 3,
          firstCompetenceDate: "2026-08",
          firstDueDate: "2026-08-10",
        },
      ],
    });
    const plan = createRes.json<InstallmentPlanDto>();
    const installment = first(plan.legs).installments[0];
    if (installment === undefined) {
      throw new Error("Prestação ausente");
    }

    await app.inject({
      method: "PATCH",
      url: `/installments/${installment.id}`,
      headers: { cookie },
      payload: { status: "REALIZED" },
    });

    const del = await app.inject({
      method: "DELETE",
      url: `/installments/${installment.id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(422);
    expect(del.json<{ code: string }>().code).toBe("INSTALLMENT_REALIZED_LOCKED");
  });
});
