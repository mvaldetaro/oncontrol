import type { FastifyPluginAsync } from "fastify";

import {
  createTransferSchema,
  transferFilterSchema,
  updateTransferSchema,
} from "@oncontrol/contracts";
import {
  cancelTransfer,
  createTransfer,
  findAccountByIdForUser,
  findTransferByIdForUser,
  listTransfersByUser,
  updateTransfer,
} from "@oncontrol/db";
import type { TransferFilters, TransferPatch } from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  NotFoundError,
  asISODate,
  asId,
} from "@oncontrol/domain-types";
import type { Transfer } from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";

function toTransferDto(transfer: Transfer) {
  return {
    id: transfer.id,
    fromAccountId: transfer.fromAccountId,
    toAccountId: transfer.toAccountId,
    amount: transfer.amount.toDecimal(),
    feeAmount: transfer.feeAmount.toDecimal(),
    date: transfer.date,
    status: transfer.status,
    description: transfer.description,
  };
}

/**
 * Módulo de transferências entre contas próprias.
 *
 * Transferência não é receita nem despesa (RN-004): apenas move saldo entre
 * contas do mesmo usuário.
 */
export const transfersModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.post("/transfers", async (request, reply) => {
    const parsed = createTransferSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    const fromAccountId = asId<"AccountId">(body.fromAccountId);
    const toAccountId = asId<"AccountId">(body.toAccountId);
    if (fromAccountId === toAccountId) {
      throw new InvariantViolationError(
        "TRANSFER_SAME_ACCOUNT",
        "Conta de origem e destino devem ser diferentes",
      );
    }

    const fromAccount = await findAccountByIdForUser(app.db, userId, fromAccountId);
    if (fromAccount === null) {
      throw new NotFoundError("Conta de origem não encontrada");
    }
    const toAccount = await findAccountByIdForUser(app.db, userId, toAccountId);
    if (toAccount === null) {
      throw new NotFoundError("Conta de destino não encontrada");
    }

    const amount = Money.fromDecimal(body.amount);
    if (!amount.isPositive()) {
      throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "O valor deve ser maior que zero");
    }
    const feeAmount = Money.fromDecimal(body.feeAmount);
    if (feeAmount.isNegative()) {
      throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "A taxa não pode ser negativa");
    }

    const transfer = await createTransfer(app.db, {
      userId,
      fromAccountId,
      toAccountId,
      amount,
      feeAmount,
      date: asISODate(body.date),
      status: "REALIZED",
      description: body.description ?? null,
    });

    await auditMutation(app, request, {
      entityType: "transfer",
      entityId: transfer.id,
      action: "CREATE",
      newValue: { id: transfer.id, fromAccountId, toAccountId },
    });

    reply.status(201);
    return toTransferDto(transfer);
  });

  app.get("/transfers", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const parsed = transferFilterSchema.safeParse(request.query);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Filtros inválidos",
        parsed.error.flatten(),
      );
    }
    const q = parsed.data;

    const filters: TransferFilters = {
      accountId: q.accountId === undefined ? undefined : asId<"AccountId">(q.accountId),
      startDate: q.startDate === undefined ? undefined : asISODate(q.startDate),
      endDate: q.endDate === undefined ? undefined : asISODate(q.endDate),
      limit: q.limit,
    };

    const transfers = await listTransfersByUser(app.db, userId, filters);
    return transfers.map(toTransferDto);
  });

  app.get<{ Params: { id: string } }>("/transfers/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"TransferId">(request.params.id);
    const transfer = await findTransferByIdForUser(app.db, userId, id);
    if (transfer === null) {
      throw new NotFoundError("Transferência não encontrada");
    }
    return toTransferDto(transfer);
  });

  app.patch<{ Params: { id: string } }>("/transfers/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"TransferId">(request.params.id);

    const existing = await findTransferByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Transferência não encontrada");
    }
    // Liquidação de fatura (DEC-024) é gerida apenas pelo fluxo de fatura.
    if (existing.toAccountId === null) {
      throw new InvariantViolationError(
        "TRANSFER_SETTLEMENT_LOCKED",
        "Transferência de liquidação de fatura não pode ser editada",
      );
    }

    const parsed = updateTransferSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;

    const patch: TransferPatch = {};

    let fromAccountId = existing.fromAccountId;
    if (body.fromAccountId !== undefined) {
      fromAccountId = asId<"AccountId">(body.fromAccountId);
      const account = await findAccountByIdForUser(app.db, userId, fromAccountId);
      if (account === null) {
        throw new NotFoundError("Conta de origem não encontrada");
      }
      patch.fromAccountId = fromAccountId;
    }

    let toAccountId: Transfer["toAccountId"] = existing.toAccountId;
    if (body.toAccountId !== undefined) {
      if (body.toAccountId === null) {
        throw new InvariantViolationError(
          "TRANSFER_TO_ACCOUNT_REQUIRED",
          "Transferência manual exige conta de destino",
        );
      }
      toAccountId = asId<"AccountId">(body.toAccountId);
      const account = await findAccountByIdForUser(app.db, userId, toAccountId);
      if (account === null) {
        throw new NotFoundError("Conta de destino não encontrada");
      }
      patch.toAccountId = toAccountId;
    }

    if (fromAccountId === toAccountId) {
      throw new InvariantViolationError(
        "TRANSFER_SAME_ACCOUNT",
        "Conta de origem e destino devem ser diferentes",
      );
    }

    if (body.amount !== undefined) {
      const amount = Money.fromDecimal(body.amount);
      if (!amount.isPositive()) {
        throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "O valor deve ser maior que zero");
      }
      patch.amount = amount;
    }
    if (body.feeAmount !== undefined) {
      const feeAmount = Money.fromDecimal(body.feeAmount);
      if (feeAmount.isNegative()) {
        throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "A taxa não pode ser negativa");
      }
      patch.feeAmount = feeAmount;
    }
    if (body.date !== undefined) patch.date = asISODate(body.date);
    if (body.status !== undefined) patch.status = body.status;
    if (body.description !== undefined) patch.description = body.description ?? null;

    const updated = await updateTransfer(app.db, userId, id, patch);
    if (updated === null) {
      throw new NotFoundError("Transferência não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "transfer",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    return toTransferDto(updated);
  });

  app.delete<{ Params: { id: string } }>("/transfers/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"TransferId">(request.params.id);

    const existing = await findTransferByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Transferência não encontrada");
    }
    // Liquidação de fatura (DEC-024) é gerida apenas pelo fluxo de fatura.
    if (existing.toAccountId === null) {
      throw new InvariantViolationError(
        "TRANSFER_SETTLEMENT_LOCKED",
        "Transferência de liquidação de fatura não pode ser cancelada",
      );
    }

    if (existing.status !== "CANCELLED") {
      const cancelled = await cancelTransfer(app.db, userId, id);
      if (cancelled === null) {
        throw new NotFoundError("Transferência não encontrada");
      }

      await auditMutation(app, request, {
        entityType: "transfer",
        entityId: id,
        action: "DELETE",
        newValue: { status: "CANCELLED" },
      });
    }

    return reply.status(204).send();
  });
};
