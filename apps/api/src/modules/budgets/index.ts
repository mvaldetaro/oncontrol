import type { FastifyPluginAsync } from "fastify";

import { createBudgetSchema } from "@oncontrol/contracts";
import {
  findCategoryByIdForUser,
  listBudgetsByUser,
  sumExpensesByCategoryForPeriod,
  upsertBudget,
} from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  NotFoundError,
  asCompetence,
  asId,
} from "@oncontrol/domain-types";
import type { Budget } from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";
import { percentOfTotal } from "../../shared/money-percent";

/**
 * Módulo de orçamento mensal por categoria (RF-016 / CA-013).
 *
 * Compara o valor planejado de cada categoria com o realizado no período,
 * expondo a diferença e o percentual consumido.
 */
export const budgetsModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  function toBudgetDto(budget: Budget, realizedAmount: Money) {
    const difference = budget.plannedAmount.subtract(realizedAmount);
    return {
      id: budget.id,
      period: budget.period,
      categoryId: budget.categoryId,
      plannedAmount: budget.plannedAmount.toDecimal(),
      realizedAmount: realizedAmount.toDecimal(),
      difference: difference.toDecimal(),
      consumedPercent: percentOfTotal(realizedAmount, budget.plannedAmount),
    };
  }

  app.post("/budgets", async (request, reply) => {
    const parsed = createBudgetSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    const categoryId = asId<"CategoryId">(body.categoryId);
    const category = await findCategoryByIdForUser(app.db, userId, categoryId);
    if (category === null) {
      throw new NotFoundError("Categoria não encontrada");
    }

    const plannedAmount = Money.fromDecimal(body.plannedAmount);
    if (plannedAmount.isNegative()) {
      throw new InvariantViolationError(
        "AMOUNT_NOT_POSITIVE",
        "O valor planejado não pode ser negativo",
      );
    }

    const budget = await upsertBudget(app.db, {
      userId,
      period: asCompetence(body.period),
      categoryId,
      plannedAmount,
    });

    await auditMutation(app, request, {
      entityType: "budget",
      entityId: budget.id,
      action: "UPSERT",
      newValue: { id: budget.id, period: budget.period, categoryId },
    });

    reply.status(201);
    return toBudgetDto(budget, Money.zero());
  });

  app.get("/budgets", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const query = request.query as { period?: string };
    if (query.period === undefined || query.period === "") {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "O parâmetro 'period' (YYYY-MM) é obrigatório",
      );
    }
    const period = asCompetence(query.period);

    const budgets = await listBudgetsByUser(app.db, userId, { period });
    const realizedByCategory = await sumExpensesByCategoryForPeriod(app.db, userId, period);

    return budgets.map((budget) =>
      toBudgetDto(budget, realizedByCategory.get(budget.categoryId) ?? Money.zero()),
    );
  });
};
