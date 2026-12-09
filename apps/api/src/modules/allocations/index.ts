import type { FastifyPluginAsync } from "fastify";

import {
  createAllocationRuleSchema,
  createAllocationSchema,
  updateAllocationRuleSchema,
  updateAllocationSchema,
} from "@oncontrol/contracts";
import {
  createAllocation,
  createAllocationRule,
  deleteAllocation,
  findAccountByIdForUser,
  findAllocationByIdForUser,
  findAllocationRuleByIdForUser,
  findCategoryByIdForUser,
  findGoalByIdForUser,
  findIncomeSourceByIdForUser,
  findTransactionByIdForUser,
  findTransferByIdForUser,
  listAllocationRulesByUser,
  listAllocationsByUser,
  sumAllocatedByPeriod,
  sumIncomeByPeriod,
  updateAllocation,
  updateAllocationRule,
} from "@oncontrol/db";
import type { AllocationPatch, AllocationRulePatch } from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  NotFoundError,
  asCompetence,
  asISODate,
  asId,
} from "@oncontrol/domain-types";
import type {
  AccountId,
  Allocation,
  AllocationRule,
  AllocationTargetType,
  IncomeSourceId,
  TransactionId,
  TransferId,
  UserId,
} from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";
import { percentOfTotal } from "../../shared/money-percent";

function toAllocationRuleDto(rule: AllocationRule) {
  return {
    id: rule.id,
    incomeSourceId: rule.incomeSourceId,
    sourceAccountId: rule.sourceAccountId,
    targetType: rule.targetType,
    targetId: rule.targetId,
    allocationType: rule.allocationType,
    allocationValue: rule.allocationValue.toDecimal(),
    priority: rule.priority,
    startsAt: rule.startsAt,
    endsAt: rule.endsAt,
    isActive: rule.isActive,
  };
}

function toAllocationDto(allocation: Allocation) {
  return {
    id: allocation.id,
    sourceTransactionId: allocation.sourceTransactionId,
    transferId: allocation.transferId,
    targetType: allocation.targetType,
    targetId: allocation.targetId,
    amount: allocation.amount.toDecimal(),
    period: allocation.period,
  };
}

/**
 * Módulo de alocações, orçamento e metas (Etapa 4).
 *
 * Expõe regras de alocação, alocações avulsas e o resumo alocado x não alocado
 * por período (RF-013/RF-014/RF-015).
 */
export const allocationsModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  /** Valida a propriedade de `targetId` conforme o tipo de destino da alocação. */
  async function validateTarget(
    targetType: AllocationTargetType,
    targetId: string | null,
    userId: UserId,
  ): Promise<void> {
    if (targetType === "GOAL") {
      if (targetId === null) {
        throw new InvariantViolationError(
          "ALLOCATION_TARGET_REQUIRED",
          "Alocação para meta exige targetId",
        );
      }
      const goal = await findGoalByIdForUser(app.db, userId, asId<"GoalId">(targetId));
      if (goal === null) {
        throw new NotFoundError("Meta não encontrada");
      }
      return;
    }
    if (targetType === "CATEGORY_BUDGET") {
      if (targetId === null) {
        throw new InvariantViolationError(
          "ALLOCATION_TARGET_REQUIRED",
          "Alocação para orçamento de categoria exige targetId",
        );
      }
      const category = await findCategoryByIdForUser(app.db, userId, asId<"CategoryId">(targetId));
      if (category === null) {
        throw new NotFoundError("Categoria não encontrada");
      }
    }
  }

  /** Valida o valor da regra conforme o tipo (FIXED > 0; PERCENTAGE em (0, 100]). */
  function validateAllocationValue(allocationType: "FIXED" | "PERCENTAGE", value: Money): void {
    if (allocationType === "FIXED") {
      if (!value.isPositive()) {
        throw new InvariantViolationError(
          "ALLOCATION_VALUE_INVALID",
          "Valor fixo deve ser maior que zero",
        );
      }
      return;
    }
    const oneHundred = Money.fromDecimal("100");
    if (!value.isPositive() || value.compareTo(oneHundred) > 0) {
      throw new InvariantViolationError(
        "ALLOCATION_VALUE_INVALID",
        "Percentual deve estar entre 0 e 100",
      );
    }
  }

  app.post("/allocation-rules", async (request, reply) => {
    const parsed = createAllocationRuleSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    let incomeSourceId: IncomeSourceId | null = null;
    if (body.incomeSourceId !== null && body.incomeSourceId !== undefined) {
      incomeSourceId = asId<"IncomeSourceId">(body.incomeSourceId);
      const source = await findIncomeSourceByIdForUser(app.db, userId, incomeSourceId);
      if (source === null) {
        throw new NotFoundError("Fonte de receita não encontrada");
      }
    }

    let sourceAccountId: AccountId | null = null;
    if (body.sourceAccountId !== null && body.sourceAccountId !== undefined) {
      sourceAccountId = asId<"AccountId">(body.sourceAccountId);
      const account = await findAccountByIdForUser(app.db, userId, sourceAccountId);
      if (account === null) {
        throw new NotFoundError("Conta não encontrada");
      }
    }

    await validateTarget(body.targetType, body.targetId ?? null, userId);

    const allocationValue = Money.fromDecimal(body.allocationValue);
    validateAllocationValue(body.allocationType, allocationValue);

    const rule = await createAllocationRule(app.db, {
      userId,
      incomeSourceId,
      sourceAccountId,
      targetType: body.targetType,
      targetId: body.targetId ?? null,
      allocationType: body.allocationType,
      allocationValue,
      priority: body.priority,
      startsAt:
        body.startsAt === null || body.startsAt === undefined ? null : asISODate(body.startsAt),
      endsAt: body.endsAt === null || body.endsAt === undefined ? null : asISODate(body.endsAt),
    });

    await auditMutation(app, request, {
      entityType: "allocation_rule",
      entityId: rule.id,
      action: "CREATE",
      newValue: { id: rule.id, targetType: rule.targetType, allocationType: rule.allocationType },
    });

    reply.status(201);
    return toAllocationRuleDto(rule);
  });

  app.get("/allocation-rules", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const rules = await listAllocationRulesByUser(app.db, userId);
    return rules.map(toAllocationRuleDto);
  });

  app.get<{ Params: { id: string } }>("/allocation-rules/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"AllocationRuleId">(request.params.id);
    const rule = await findAllocationRuleByIdForUser(app.db, userId, id);
    if (rule === null) {
      throw new NotFoundError("Regra de alocação não encontrada");
    }
    return toAllocationRuleDto(rule);
  });

  app.patch<{ Params: { id: string } }>("/allocation-rules/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"AllocationRuleId">(request.params.id);

    const existing = await findAllocationRuleByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Regra de alocação não encontrada");
    }

    const parsed = updateAllocationRuleSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;

    const patch: AllocationRulePatch = {};

    if (body.incomeSourceId !== undefined) {
      if (body.incomeSourceId === null) {
        patch.incomeSourceId = null;
      } else {
        const sourceId = asId<"IncomeSourceId">(body.incomeSourceId);
        const source = await findIncomeSourceByIdForUser(app.db, userId, sourceId);
        if (source === null) {
          throw new NotFoundError("Fonte de receita não encontrada");
        }
        patch.incomeSourceId = sourceId;
      }
    }

    if (body.sourceAccountId !== undefined) {
      if (body.sourceAccountId === null) {
        patch.sourceAccountId = null;
      } else {
        const accountId = asId<"AccountId">(body.sourceAccountId);
        const account = await findAccountByIdForUser(app.db, userId, accountId);
        if (account === null) {
          throw new NotFoundError("Conta não encontrada");
        }
        patch.sourceAccountId = accountId;
      }
    }

    const effectiveTargetType = body.targetType ?? existing.targetType;
    const effectiveTargetId = body.targetId !== undefined ? body.targetId : existing.targetId;
    if (body.targetType !== undefined || body.targetId !== undefined) {
      await validateTarget(effectiveTargetType, effectiveTargetId, userId);
      if (body.targetType !== undefined) patch.targetType = body.targetType;
      if (body.targetId !== undefined) patch.targetId = body.targetId;
    }

    if (body.allocationType !== undefined) patch.allocationType = body.allocationType;
    if (body.allocationValue !== undefined) {
      const value = Money.fromDecimal(body.allocationValue);
      validateAllocationValue(body.allocationType ?? existing.allocationType, value);
      patch.allocationValue = value;
    }
    if (body.priority !== undefined) patch.priority = body.priority;
    if (body.startsAt !== undefined) {
      patch.startsAt = body.startsAt === null ? null : asISODate(body.startsAt);
    }
    if (body.endsAt !== undefined) {
      patch.endsAt = body.endsAt === null ? null : asISODate(body.endsAt);
    }
    if (body.isActive !== undefined) patch.isActive = body.isActive;

    const rule = await updateAllocationRule(app.db, userId, id, patch);
    if (rule === null) {
      throw new NotFoundError("Regra de alocação não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "allocation_rule",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    return toAllocationRuleDto(rule);
  });

  app.delete<{ Params: { id: string } }>("/allocation-rules/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"AllocationRuleId">(request.params.id);

    const existing = await findAllocationRuleByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Regra de alocação não encontrada");
    }

    if (existing.isActive) {
      const archived = await updateAllocationRule(app.db, userId, id, { isActive: false });
      if (archived === null) {
        throw new NotFoundError("Regra de alocação não encontrada");
      }

      await auditMutation(app, request, {
        entityType: "allocation_rule",
        entityId: id,
        action: "DELETE",
        newValue: { isActive: false },
      });
    }

    return reply.status(204).send();
  });

  app.post("/allocations", async (request, reply) => {
    const parsed = createAllocationSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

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

    await validateTarget(body.targetType, body.targetId ?? null, userId);

    const amount = Money.fromDecimal(body.amount);
    if (!amount.isPositive()) {
      throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "O valor deve ser maior que zero");
    }

    const allocation = await createAllocation(app.db, {
      userId,
      sourceTransactionId,
      transferId,
      targetType: body.targetType,
      targetId: body.targetId ?? null,
      amount,
      period: asCompetence(body.period),
    });

    await auditMutation(app, request, {
      entityType: "allocation",
      entityId: allocation.id,
      action: "CREATE",
      newValue: { id: allocation.id, targetType: allocation.targetType },
    });

    reply.status(201);
    return toAllocationDto(allocation);
  });

  app.get("/allocations", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const period =
      typeof request.query === "object" && request.query !== null
        ? (request.query as { period?: string }).period
        : undefined;
    const allocations = await listAllocationsByUser(app.db, userId, {
      period: period === undefined ? undefined : asCompetence(period),
    });
    return allocations.map(toAllocationDto);
  });

  app.get<{ Params: { id: string } }>("/allocations/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"AllocationId">(request.params.id);
    const allocation = await findAllocationByIdForUser(app.db, userId, id);
    if (allocation === null) {
      throw new NotFoundError("Alocação não encontrada");
    }
    return toAllocationDto(allocation);
  });

  app.patch<{ Params: { id: string } }>("/allocations/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"AllocationId">(request.params.id);

    const existing = await findAllocationByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Alocação não encontrada");
    }

    const parsed = updateAllocationSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;

    const patch: AllocationPatch = {};

    if (body.sourceTransactionId !== undefined) {
      if (body.sourceTransactionId === null) {
        patch.sourceTransactionId = null;
      } else {
        const sourceId = asId<"TransactionId">(body.sourceTransactionId);
        const source = await findTransactionByIdForUser(app.db, userId, sourceId);
        if (source === null) {
          throw new NotFoundError("Transação de origem não encontrada");
        }
        if (source.nature !== "INCOME") {
          throw new InvariantViolationError(
            "ALLOCATION_SOURCE_NOT_INCOME",
            "A transação de origem deve ser uma receita",
          );
        }
        patch.sourceTransactionId = sourceId;
      }
    }

    if (body.transferId !== undefined) {
      if (body.transferId === null) {
        patch.transferId = null;
      } else {
        const transferId = asId<"TransferId">(body.transferId);
        const transfer = await findTransferByIdForUser(app.db, userId, transferId);
        if (transfer === null) {
          throw new NotFoundError("Transferência não encontrada");
        }
        patch.transferId = transferId;
      }
    }

    if (body.targetType !== undefined || body.targetId !== undefined) {
      const effectiveTargetType = body.targetType ?? existing.targetType;
      const effectiveTargetId = body.targetId !== undefined ? body.targetId : existing.targetId;
      await validateTarget(effectiveTargetType, effectiveTargetId, userId);
      if (body.targetType !== undefined) patch.targetType = body.targetType;
      if (body.targetId !== undefined) patch.targetId = body.targetId;
    }

    if (body.amount !== undefined) {
      const amount = Money.fromDecimal(body.amount);
      if (!amount.isPositive()) {
        throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "O valor deve ser maior que zero");
      }
      patch.amount = amount;
    }
    if (body.period !== undefined) patch.period = asCompetence(body.period);

    const allocation = await updateAllocation(app.db, userId, id, patch);
    if (allocation === null) {
      throw new NotFoundError("Alocação não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "allocation",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    return toAllocationDto(allocation);
  });

  app.delete<{ Params: { id: string } }>("/allocations/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"AllocationId">(request.params.id);

    const existing = await findAllocationByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Alocação não encontrada");
    }

    const removed = await deleteAllocation(app.db, userId, id);
    if (!removed) {
      throw new NotFoundError("Alocação não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "allocation",
      entityId: id,
      action: "DELETE",
      newValue: { targetType: existing.targetType },
    });

    return reply.status(204).send();
  });

  app.get("/allocations/summary", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const query = request.query as { period?: string };
    if (query.period === undefined || query.period === "") {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "O parâmetro 'period' (YYYY-MM) é obrigatório",
      );
    }
    const period = asCompetence(query.period);

    const totalIncome = await sumIncomeByPeriod(app.db, userId, period);
    const totalAllocated = await sumAllocatedByPeriod(app.db, userId, period);
    const unallocated = totalIncome.subtract(totalAllocated);

    return {
      period,
      totalIncome: totalIncome.toDecimal(),
      totalAllocated: totalAllocated.toDecimal(),
      unallocated: unallocated.toDecimal(),
      allocatedPercent: percentOfTotal(totalAllocated, totalIncome),
      isOverAllocated: unallocated.isNegative(),
    };
  });
};
