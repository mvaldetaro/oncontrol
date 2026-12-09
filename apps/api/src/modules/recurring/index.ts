import type { FastifyPluginAsync } from "fastify";

import { createRecurringRuleSchema, updateRecurringRuleSchema } from "@oncontrol/contracts";
import {
  createRecurringRule,
  findCategoryByIdForUser,
  findPaymentInstrumentByIdForUser,
  findRecurringRuleByIdForUser,
  listRecurringRulesByUser,
  updateRecurringRule,
} from "@oncontrol/db";
import type { CreateRecurringRuleInput, RecurringRulePatch } from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  NotFoundError,
  asISODate,
  asId,
} from "@oncontrol/domain-types";
import type { CategoryId, PaymentInstrumentId, RecurringRule } from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";

function toRecurringRuleDto(rule: RecurringRule) {
  return {
    id: rule.id,
    description: rule.description,
    categoryId: rule.categoryId,
    frequency: rule.frequency,
    amountMode: rule.amountMode,
    expectedAmount: rule.expectedAmount.toDecimal(),
    startDate: rule.startDate,
    endDate: rule.endDate,
    dueDay: rule.dueDay,
    paymentInstrumentId: rule.paymentInstrumentId,
    isEssential: rule.isEssential,
    isCostOfLiving: rule.isCostOfLiving,
    isActive: rule.isActive,
  };
}

/**
 * Módulo de recorrências (RF-017 / RF-018).
 *
 * Expõe o cadastro e a consulta de despesas recorrentes (fixas e variáveis).
 * A materialização das ocorrências (geração idempotente) é responsabilidade do
 * worker; aqui as regras são apenas criadas, listadas e editadas.
 */
export const recurringModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.get("/recurring-rules", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const rules = await listRecurringRulesByUser(app.db, userId);
    return rules.map(toRecurringRuleDto);
  });

  app.post("/recurring-rules", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);

    const parsed = createRecurringRuleSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;

    let categoryId: CategoryId | null = null;
    if (body.categoryId !== null && body.categoryId !== undefined) {
      categoryId = asId<"CategoryId">(body.categoryId);
      const category = await findCategoryByIdForUser(app.db, userId, categoryId);
      if (category === null) {
        throw new NotFoundError("Categoria não encontrada");
      }
    }

    let paymentInstrumentId: PaymentInstrumentId | null = null;
    if (body.paymentInstrumentId !== null && body.paymentInstrumentId !== undefined) {
      paymentInstrumentId = asId<"PaymentInstrumentId">(body.paymentInstrumentId);
      const instrument = await findPaymentInstrumentByIdForUser(
        app.db,
        userId,
        paymentInstrumentId,
      );
      if (instrument === null) {
        throw new NotFoundError("Instrumento de pagamento não encontrado");
      }
    }

    const input: CreateRecurringRuleInput = {
      userId,
      description: body.description,
      categoryId,
      frequency: body.frequency,
      amountMode: body.amountMode,
      expectedAmount: Money.fromDecimal(body.expectedAmount),
      startDate: asISODate(body.startDate),
      endDate: body.endDate === null || body.endDate === undefined ? null : asISODate(body.endDate),
      dueDay: body.dueDay,
      paymentInstrumentId,
      isEssential: body.isEssential,
      isCostOfLiving: body.isCostOfLiving,
    };

    const rule = await createRecurringRule(app.db, input);

    await auditMutation(app, request, {
      entityType: "recurring_rule",
      entityId: rule.id,
      action: "CREATE",
      newValue: { id: rule.id },
    });

    reply.status(201);
    return toRecurringRuleDto(rule);
  });

  app.get<{ Params: { id: string } }>("/recurring-rules/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"RecurringRuleId">(request.params.id);

    const rule = await findRecurringRuleByIdForUser(app.db, userId, id);
    if (rule === null) {
      throw new NotFoundError("Recorrência não encontrada");
    }
    return toRecurringRuleDto(rule);
  });

  app.patch<{ Params: { id: string } }>("/recurring-rules/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"RecurringRuleId">(request.params.id);

    const parsed = updateRecurringRuleSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;

    const patch: RecurringRulePatch = {};
    if (body.description !== undefined) patch.description = body.description;
    if (body.categoryId !== undefined) {
      patch.categoryId = body.categoryId === null ? null : asId<"CategoryId">(body.categoryId);
    }
    if (body.frequency !== undefined) patch.frequency = body.frequency;
    if (body.amountMode !== undefined) patch.amountMode = body.amountMode;
    if (body.expectedAmount !== undefined)
      patch.expectedAmount = Money.fromDecimal(body.expectedAmount);
    if (body.startDate !== undefined) patch.startDate = asISODate(body.startDate);
    if (body.endDate !== undefined) patch.endDate = body.endDate ? asISODate(body.endDate) : null;
    if (body.dueDay !== undefined) patch.dueDay = body.dueDay;
    if (body.paymentInstrumentId !== undefined) {
      patch.paymentInstrumentId =
        body.paymentInstrumentId === null
          ? null
          : asId<"PaymentInstrumentId">(body.paymentInstrumentId);
    }
    if (body.isEssential !== undefined) patch.isEssential = body.isEssential;
    if (body.isCostOfLiving !== undefined) patch.isCostOfLiving = body.isCostOfLiving;
    if (body.isActive !== undefined) patch.isActive = body.isActive;

    const rule = await updateRecurringRule(app.db, userId, id, patch);
    if (rule === null) {
      throw new NotFoundError("Recorrência não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "recurring_rule",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    return toRecurringRuleDto(rule);
  });

  app.delete<{ Params: { id: string } }>("/recurring-rules/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"RecurringRuleId">(request.params.id);

    const existing = await findRecurringRuleByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Recorrência não encontrada");
    }

    if (existing.isActive) {
      const archived = await updateRecurringRule(app.db, userId, id, { isActive: false });
      if (archived === null) {
        throw new NotFoundError("Recorrência não encontrada");
      }

      await auditMutation(app, request, {
        entityType: "recurring_rule",
        entityId: id,
        action: "DELETE",
        newValue: { isActive: false },
      });
    }

    return reply.status(204).send();
  });
};
