import type { FastifyPluginAsync } from "fastify";

import {
  createGoalContributionSchema,
  createGoalSchema,
  goalStatusUpdateSchema,
} from "@oncontrol/contracts";
import {
  createAllocation,
  createGoal,
  findAccountByIdForUser,
  findGoalByIdForUser,
  findTransactionByIdForUser,
  findTransferByIdForUser,
  listGoalsByUser,
  sumContributedToGoal,
  updateGoalStatus,
} from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  NotFoundError,
  asCompetence,
  asISODate,
  asId,
} from "@oncontrol/domain-types";
import type { AccountId, Goal, TransactionId, TransferId } from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";
import { percentOfTotal } from "../../shared/money-percent";

/**
 * Módulo de metas e investimentos (RF-032/RF-033 / CA-012).
 *
 * Metas acumulam contribuições via alocações (`targetType = GOAL`). Uma
 * contribuição pode estar vinculada a uma transferência real (aporte), que é
 * movimentação de caixa e nunca despesa de consumo (RN-013).
 */
export const goalsModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  function toGoalDto(goal: Goal, contributedAmount: Money) {
    const remainingAmount = goal.targetAmount.subtract(contributedAmount);
    return {
      id: goal.id,
      name: goal.name,
      targetAmount: goal.targetAmount.toDecimal(),
      targetDate: goal.targetDate,
      linkedAccountId: goal.linkedAccountId,
      status: goal.status,
      contributedAmount: contributedAmount.toDecimal(),
      remainingAmount: remainingAmount.toDecimal(),
      progressPercent: percentOfTotal(contributedAmount, goal.targetAmount),
    };
  }

  async function toGoalDtoWithProgress(goal: Goal) {
    const contributed = await sumContributedToGoal(app.db, goal.id);
    return toGoalDto(goal, contributed);
  }

  app.post("/goals", async (request, reply) => {
    const parsed = createGoalSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    let linkedAccountId: AccountId | null = null;
    if (body.linkedAccountId !== null && body.linkedAccountId !== undefined) {
      linkedAccountId = asId<"AccountId">(body.linkedAccountId);
      const account = await findAccountByIdForUser(app.db, userId, linkedAccountId);
      if (account === null) {
        throw new NotFoundError("Conta vinculada não encontrada");
      }
    }

    const targetAmount = Money.fromDecimal(body.targetAmount);
    if (!targetAmount.isPositive()) {
      throw new InvariantViolationError(
        "AMOUNT_NOT_POSITIVE",
        "O valor alvo deve ser maior que zero",
      );
    }

    const goal = await createGoal(app.db, {
      userId,
      name: body.name,
      targetAmount,
      targetDate:
        body.targetDate === null || body.targetDate === undefined
          ? null
          : asISODate(body.targetDate),
      linkedAccountId,
    });

    await auditMutation(app, request, {
      entityType: "goal",
      entityId: goal.id,
      action: "CREATE",
      newValue: { id: goal.id, name: goal.name },
    });

    reply.status(201);
    return toGoalDto(goal, Money.zero());
  });

  app.get("/goals", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const goals = await listGoalsByUser(app.db, userId);
    return Promise.all(goals.map((goal) => toGoalDtoWithProgress(goal)));
  });

  app.get<{ Params: { id: string } }>("/goals/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"GoalId">(request.params.id);
    const goal = await findGoalByIdForUser(app.db, userId, id);
    if (goal === null) {
      throw new NotFoundError("Meta não encontrada");
    }
    return toGoalDtoWithProgress(goal);
  });

  app.patch<{ Params: { id: string } }>("/goals/:id", async (request) => {
    const parsed = goalStatusUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"GoalId">(request.params.id);
    const goal = await updateGoalStatus(app.db, userId, id, parsed.data.status);
    if (goal === null) {
      throw new NotFoundError("Meta não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "goal",
      entityId: id,
      action: "UPDATE",
      newValue: { status: parsed.data.status },
    });

    return toGoalDtoWithProgress(goal);
  });

  app.post<{ Params: { id: string } }>("/goals/:id/contributions", async (request, reply) => {
    const parsed = createGoalContributionSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);
    const goalId = asId<"GoalId">(request.params.id);

    const goal = await findGoalByIdForUser(app.db, userId, goalId);
    if (goal === null) {
      throw new NotFoundError("Meta não encontrada");
    }

    let sourceTransactionId: TransactionId | null = null;
    if (body.sourceTransactionId !== null && body.sourceTransactionId !== undefined) {
      sourceTransactionId = asId<"TransactionId">(body.sourceTransactionId);
      const source = await findTransactionByIdForUser(app.db, userId, sourceTransactionId);
      if (source === null) {
        throw new NotFoundError("Transação de origem não encontrada");
      }
      if (source.nature !== "INCOME") {
        throw new InvariantViolationError(
          "ALLOCATION_SOURCE_NOT_INCOME",
          "A transação de origem deve ser uma receita",
        );
      }
    }

    let transferId: TransferId | null = null;
    if (body.transferId !== null && body.transferId !== undefined) {
      transferId = asId<"TransferId">(body.transferId);
      const transfer = await findTransferByIdForUser(app.db, userId, transferId);
      if (transfer === null) {
        throw new NotFoundError("Transferência não encontrada");
      }
    }

    const amount = Money.fromDecimal(body.amount);
    if (!amount.isPositive()) {
      throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "O valor deve ser maior que zero");
    }

    await createAllocation(app.db, {
      userId,
      sourceTransactionId,
      transferId,
      targetType: "GOAL",
      targetId: goalId,
      amount,
      period: asCompetence(body.period),
    });

    await auditMutation(app, request, {
      entityType: "goal",
      entityId: goalId,
      action: "CONTRIBUTION",
      newValue: { goalId, amount: amount.toDecimal() },
    });

    reply.status(201);
    return toGoalDtoWithProgress(goal);
  });
};
