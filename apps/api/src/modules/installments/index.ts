import type { FastifyPluginAsync } from "fastify";

import { createInstallmentPlanSchema, updateInstallmentSchema } from "@oncontrol/contracts";
import {
  cancelInstallmentPlan,
  createInstallmentPlan,
  findCategoryByIdForUser,
  findInstallmentByIdForUser,
  findInstallmentPlanByIdForUser,
  findPaymentInstrumentByIdForUser,
  listInstallmentLegsByPlan,
  listInstallmentPlansByUser,
  listInstallmentsByPlan,
  listInstallmentsByUser,
  updateInstallment,
} from "@oncontrol/db";
import type { CreateInstallmentPlanInput, Db, UpdateInstallmentPatch } from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  NotFoundError,
  asCompetence,
  asISODate,
  asId,
  computeInstallments,
  summarizeInstallmentPlan,
} from "@oncontrol/domain-types";
import type {
  CategoryId,
  Installment,
  InstallmentLeg,
  InstallmentLegId,
  InstallmentPlan,
} from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";

function toInstallmentDto(installment: Installment) {
  return {
    id: installment.id,
    installmentLegId: installment.installmentLegId,
    sequence: installment.sequence,
    amount: installment.amount.toDecimal(),
    competenceDate: installment.competenceDate,
    dueDate: installment.dueDate,
    status: installment.status,
    invoiceId: installment.invoiceId,
    transactionId: installment.transactionId,
  };
}

function toInstallmentLegDto(leg: InstallmentLeg, installments: Installment[]) {
  return {
    id: leg.id,
    paymentInstrumentId: leg.paymentInstrumentId,
    financedAmount: leg.financedAmount.toDecimal(),
    installmentCount: leg.installmentCount,
    firstCompetenceDate: leg.firstCompetenceDate,
    firstDueDate: leg.firstDueDate,
    installments: installments.map(toInstallmentDto),
  };
}

function toInstallmentPlanDto(
  plan: InstallmentPlan,
  legs: InstallmentLeg[],
  installments: Installment[],
) {
  const byLeg = new Map<InstallmentLegId, Installment[]>();
  for (const installment of installments) {
    const list = byLeg.get(installment.installmentLegId) ?? [];
    list.push(installment);
    byLeg.set(installment.installmentLegId, list);
  }

  const summary = summarizeInstallmentPlan(plan, installments);
  return {
    id: plan.id,
    description: plan.description,
    categoryId: plan.categoryId,
    totalAmount: plan.totalAmount.toDecimal(),
    purchaseDate: plan.purchaseDate,
    startDate: plan.startDate,
    isEssential: plan.isEssential,
    isCostOfLiving: plan.isCostOfLiving,
    status: plan.status,
    legs: legs.map((leg) => toInstallmentLegDto(leg, byLeg.get(leg.id) ?? [])),
    summary: {
      paidAmount: summary.paidAmount.toDecimal(),
      remainingAmount: summary.remainingAmount.toDecimal(),
      paidCount: summary.paidCount,
      remainingCount: summary.remainingCount,
      totalCount: summary.totalCount,
      endDate: summary.endDate,
      durationMonths: summary.durationMonths,
      nextInstallment: summary.nextInstallment ? toInstallmentDto(summary.nextInstallment) : null,
    },
  };
}

async function loadPlanDto(db: Db, plan: InstallmentPlan) {
  const legs = await listInstallmentLegsByPlan(db, plan.id);
  const installments = await listInstallmentsByPlan(db, plan.id);
  return toInstallmentPlanDto(plan, legs, installments);
}

function assertPositive(amount: Money): void {
  if (!amount.isPositive()) {
    throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "O valor deve ser maior que zero");
  }
}

/**
 * Módulo de parcelamentos (RF-021..RF-026 / RN-014..RN-016).
 *
 * Representa compromissos parcelados consolidados (`InstallmentPlan`), divididos
 * em partes por instrumento (`InstallmentLeg`) e suas prestações (`Installment`).
 * A geração das prestações é síncrona, determinística e idempotente; a soma das
 * partes deve ser igual ao total (RN-014). Ajustes individuais preservam histórico.
 */
export const installmentsModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.post("/installment-plans", async (request, reply) => {
    const parsed = createInstallmentPlanSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    const totalAmount = Money.fromDecimal(body.totalAmount);
    assertPositive(totalAmount);

    let categoryId: CategoryId | null = null;
    if (body.categoryId !== null && body.categoryId !== undefined) {
      categoryId = asId<"CategoryId">(body.categoryId);
      const category = await findCategoryByIdForUser(app.db, userId, categoryId);
      if (category === null) {
        throw new NotFoundError("Categoria não encontrada");
      }
    }

    const legsInput: CreateInstallmentPlanInput["legs"] = [];
    for (const leg of body.legs) {
      const paymentInstrumentId = asId<"PaymentInstrumentId">(leg.paymentInstrumentId);
      const instrument = await findPaymentInstrumentByIdForUser(
        app.db,
        userId,
        paymentInstrumentId,
      );
      if (instrument === null) {
        throw new NotFoundError("Instrumento de pagamento não encontrado");
      }

      const financedAmount = Money.fromDecimal(leg.financedAmount);
      assertPositive(financedAmount);

      const firstCompetenceDate = asCompetence(leg.firstCompetenceDate);
      const firstDueDate = asISODate(leg.firstDueDate);
      const installments = computeInstallments({
        financedAmount,
        installmentCount: leg.installmentCount,
        firstCompetenceDate,
        firstDueDate,
      });

      legsInput.push({
        paymentInstrumentId,
        financedAmount,
        installmentCount: leg.installmentCount,
        firstCompetenceDate,
        firstDueDate,
        installments: installments.map((installment) => ({
          sequence: installment.sequence,
          amount: installment.amount,
          competenceDate: installment.competenceDate,
          dueDate: installment.dueDate,
        })),
      });
    }

    // RN-014: a soma das partes deve ser igual ao valor total do compromisso.
    const legsTotal = Money.sum(legsInput.map((leg) => leg.financedAmount));
    if (!legsTotal.equals(totalAmount)) {
      throw new InvariantViolationError(
        "INSTALLMENT_LEG_SUM_MISMATCH",
        `A soma das partes (${legsTotal.toString()}) deve ser igual ao valor total (${totalAmount.toString()})`,
      );
    }

    const created = await createInstallmentPlan(app.db, {
      userId,
      description: body.description,
      categoryId,
      totalAmount,
      purchaseDate: asISODate(body.purchaseDate),
      startDate: asISODate(body.startDate),
      isEssential: body.isEssential,
      isCostOfLiving: body.isCostOfLiving,
      legs: legsInput,
    });

    await auditMutation(app, request, {
      entityType: "installment_plan",
      entityId: created.plan.id,
      action: "CREATE",
      newValue: { id: created.plan.id, totalAmount: created.plan.totalAmount.toDecimal() },
    });

    reply.status(201);
    return toInstallmentPlanDto(created.plan, created.legs, created.installments);
  });

  app.get("/installment-plans", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const plans = await listInstallmentPlansByUser(app.db, userId);
    const result = [];
    for (const plan of plans) {
      result.push(await loadPlanDto(app.db, plan));
    }
    return result;
  });

  app.get<{ Params: { id: string } }>("/installment-plans/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"InstallmentPlanId">(request.params.id);
    const plan = await findInstallmentPlanByIdForUser(app.db, userId, id);
    if (plan === null) {
      throw new NotFoundError("Parcelamento não encontrado");
    }
    return loadPlanDto(app.db, plan);
  });

  app.get("/installments", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const items = await listInstallmentsByUser(app.db, userId);
    return items.map((item) => ({
      id: item.installment.id,
      planId: item.planId,
      planDescription: item.planDescription,
      installmentLegId: item.installment.installmentLegId,
      paymentInstrumentId: item.paymentInstrumentId,
      sequence: item.installment.sequence,
      amount: item.installment.amount.toDecimal(),
      competenceDate: item.installment.competenceDate,
      dueDate: item.installment.dueDate,
      status: item.installment.status,
    }));
  });

  app.patch<{ Params: { id: string } }>("/installments/:id", async (request) => {
    const parsed = updateInstallmentSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"InstallmentId">(request.params.id);

    const existing = await findInstallmentByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Prestação não encontrada");
    }

    const patch: UpdateInstallmentPatch = {};
    if (body.amount !== undefined) {
      const amount = Money.fromDecimal(body.amount);
      assertPositive(amount);
      patch.amount = amount;
    }
    if (body.dueDate !== undefined) patch.dueDate = asISODate(body.dueDate);
    if (body.status !== undefined) patch.status = body.status;

    const updated = await updateInstallment(app.db, userId, id, patch);
    if (updated === null) {
      throw new NotFoundError("Prestação não encontrada");
    }
    return toInstallmentDto(updated);
  });

  app.delete<{ Params: { id: string } }>("/installment-plans/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"InstallmentPlanId">(request.params.id);

    const existing = await findInstallmentPlanByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Parcelamento não encontrado");
    }

    if (existing.status !== "CANCELLED") {
      const cancelled = await cancelInstallmentPlan(app.db, userId, id);
      if (cancelled === null) {
        throw new NotFoundError("Parcelamento não encontrado");
      }

      await auditMutation(app, request, {
        entityType: "installment_plan",
        entityId: id,
        action: "DELETE",
        newValue: { status: "CANCELLED" },
      });
    }

    return reply.status(204).send();
  });

  app.delete<{ Params: { id: string } }>("/installments/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"InstallmentId">(request.params.id);

    const existing = await findInstallmentByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Prestação não encontrada");
    }
    if (existing.status === "REALIZED") {
      throw new InvariantViolationError(
        "INSTALLMENT_REALIZED_LOCKED",
        "Prestação já realizada não pode ser cancelada",
      );
    }

    // `updateInstallment` registra a própria trilha de auditoria (status → CANCELLED).
    if (existing.status !== "CANCELLED") {
      const updated = await updateInstallment(app.db, userId, id, { status: "CANCELLED" });
      if (updated === null) {
        throw new NotFoundError("Prestação não encontrada");
      }
    }

    return reply.status(204).send();
  });
};
