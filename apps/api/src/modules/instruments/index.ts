import type { FastifyPluginAsync } from "fastify";

import { createCreditCardSchema, createPaymentInstrumentSchema } from "@oncontrol/contracts";
import {
  createCreditCard,
  createPaymentInstrument,
  findAccountByIdForUser,
  findCreditCardByIdForUser,
  findPaymentInstrumentByIdForUser,
  listCreditCardsByUser,
  listPaymentInstrumentsByUser,
  updateCreditCard,
  updatePaymentInstrument,
} from "@oncontrol/db";
import type { CreditCardPatch, Db, PaymentInstrumentPatch } from "@oncontrol/db";
import { InvariantViolationError, Money, NotFoundError, asId } from "@oncontrol/domain-types";
import type {
  AccountId,
  CreditCard,
  CreditCardId,
  PaymentInstrument,
  PaymentInstrumentType,
  UserId,
} from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";

/** Converte o id vindo do body em um `AccountId`, tratando ausência/nulo. */
function toAccountId(value: string | null | undefined): AccountId | null {
  return value === null || value === undefined ? null : asId<"AccountId">(value);
}

/** Converte o id vindo do body em um `CreditCardId`, tratando ausência/nulo. */
function toCreditCardId(value: string | null | undefined): CreditCardId | null {
  return value === null || value === undefined ? null : asId<"CreditCardId">(value);
}

/** Mapeia a entidade {@link PaymentInstrument} para o DTO de resposta. */
function toPaymentInstrumentDto(entity: PaymentInstrument) {
  return {
    id: entity.id,
    name: entity.name,
    type: entity.type,
    accountId: entity.accountId,
    creditCardId: entity.creditCardId,
    isActive: entity.isActive,
  };
}

/** Mapeia a entidade {@link CreditCard} para o DTO de resposta. */
function toCreditCardDto(entity: CreditCard) {
  return {
    id: entity.id,
    name: entity.name,
    institution: entity.institution,
    limitAmount: entity.limitAmount.toDecimal(),
    closingDay: entity.closingDay,
    dueDay: entity.dueDay,
    defaultSettlementAccountId: entity.defaultSettlementAccountId,
    isActive: entity.isActive,
  };
}

/**
 * Valida os vínculos (conta e cartão) de um instrumento conforme o seu tipo,
 * garantindo que as referências pertençam ao usuário autenticado.
 */
async function validatePaymentInstrumentLinks(
  db: Db,
  userId: UserId,
  type: PaymentInstrumentType,
  accountId: AccountId | null,
  creditCardId: CreditCardId | null,
): Promise<void> {
  if (type === "CREDIT_CARD") {
    if (creditCardId === null) {
      throw new InvariantViolationError(
        "INSTRUMENT_CREDIT_CARD_REQUIRED",
        "Instrumento de crédito exige um cartão de crédito vinculado",
      );
    }
    if (accountId !== null) {
      throw new InvariantViolationError(
        "INSTRUMENT_CREDIT_CARD_ACCOUNT",
        "Instrumento de cartão de crédito não deve vincular conta",
      );
    }
    const creditCard = await findCreditCardByIdForUser(db, userId, creditCardId);
    if (creditCard === null) {
      throw new NotFoundError("Cartão de crédito não encontrado");
    }
    return;
  }

  if (type === "BENEFIT_CARD") {
    if (accountId === null) {
      throw new InvariantViolationError(
        "INSTRUMENT_BENEFIT_ACCOUNT_REQUIRED",
        "Cartão de benefício exige uma conta vinculada",
      );
    }
    if (creditCardId !== null) {
      throw new InvariantViolationError(
        "INSTRUMENT_BENEFIT_CARD",
        "Cartão de benefício não deve vincular cartão de crédito",
      );
    }
    const account = await findAccountByIdForUser(db, userId, accountId);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }
    if (account.type !== "BENEFIT") {
      throw new InvariantViolationError(
        "INSTRUMENT_BENEFIT_ACCOUNT",
        "Cartão de benefício exige conta do tipo BENEFIT",
      );
    }
    return;
  }

  // PIX, DEBIT, AUTOMATIC_DEBIT, CASH e BOLETO aceitam apenas conta opcional.
  if (creditCardId !== null) {
    throw new InvariantViolationError(
      "INSTRUMENT_CREDIT_CARD_FORBIDDEN",
      "Este tipo de instrumento não aceita cartão de crédito",
    );
  }
  if (accountId !== null) {
    const account = await findAccountByIdForUser(db, userId, accountId);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }
  }
}

/**
 * Módulo de instrumentos de pagamento e cartões de crédito.
 *
 * Todas as rotas exigem autenticação (`requireAuth`) e resolvem o `userId` a
 * partir do token JWT, escopando leituras e escritas ao dono do recurso.
 */
export const instrumentsModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  // -------------------------------------------------------------------------
  // Instrumentos de pagamento
  // -------------------------------------------------------------------------

  app.get("/payment-instruments", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const instruments = await listPaymentInstrumentsByUser(app.db, userId);
    return instruments.map(toPaymentInstrumentDto);
  });

  app.post("/payment-instruments", async (request, reply) => {
    const parsed = createPaymentInstrumentSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "Corpo da requisição inválido",
        details: parsed.error.flatten(),
      });
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    const accountId = toAccountId(body.accountId);
    const creditCardId = toCreditCardId(body.creditCardId);

    await validatePaymentInstrumentLinks(app.db, userId, body.type, accountId, creditCardId);

    const instrument = await createPaymentInstrument(app.db, {
      userId,
      name: body.name,
      type: body.type,
      accountId,
      creditCardId,
    });

    await auditMutation(app, request, {
      entityType: "payment_instrument",
      entityId: instrument.id,
      action: "CREATE",
      newValue: { id: instrument.id, type: instrument.type },
    });

    return reply.status(201).send(toPaymentInstrumentDto(instrument));
  });

  app.get<{ Params: { id: string } }>("/payment-instruments/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"PaymentInstrumentId">(request.params.id);
    const instrument = await findPaymentInstrumentByIdForUser(app.db, userId, id);
    if (instrument === null) {
      throw new NotFoundError("Instrumento de pagamento não encontrado");
    }
    return toPaymentInstrumentDto(instrument);
  });

  app.patch<{ Params: { id: string } }>("/payment-instruments/:id", async (request, reply) => {
    const parsed = createPaymentInstrumentSchema.partial().safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "Corpo da requisição inválido",
        details: parsed.error.flatten(),
      });
    }
    const body = parsed.data;
    const raw = request.body as { isActive?: unknown };
    const isActive = raw.isActive;
    if (isActive !== undefined && typeof isActive !== "boolean") {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "O campo isActive deve ser booleano",
      });
    }

    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"PaymentInstrumentId">(request.params.id);

    const existing = await findPaymentInstrumentByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Instrumento de pagamento não encontrado");
    }

    // O tipo não é mutável via PATCH; a combinação resultante mantém o tipo atual.
    let accountId = existing.accountId;
    if (body.accountId !== undefined) {
      accountId = toAccountId(body.accountId);
    }
    let creditCardId = existing.creditCardId;
    if (body.creditCardId !== undefined) {
      creditCardId = toCreditCardId(body.creditCardId);
    }

    await validatePaymentInstrumentLinks(app.db, userId, existing.type, accountId, creditCardId);

    const patch: PaymentInstrumentPatch = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.accountId !== undefined) patch.accountId = accountId;
    if (body.creditCardId !== undefined) patch.creditCardId = creditCardId;
    if (typeof isActive === "boolean") patch.isActive = isActive;

    const instrument = await updatePaymentInstrument(app.db, userId, id, patch);
    if (instrument === null) {
      throw new NotFoundError("Instrumento de pagamento não encontrado");
    }

    await auditMutation(app, request, {
      entityType: "payment_instrument",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    return toPaymentInstrumentDto(instrument);
  });

  // -------------------------------------------------------------------------
  // Cartões de crédito
  // -------------------------------------------------------------------------

  app.get("/credit-cards", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const cards = await listCreditCardsByUser(app.db, userId);
    return cards.map(toCreditCardDto);
  });

  app.post("/credit-cards", async (request, reply) => {
    const parsed = createCreditCardSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "Corpo da requisição inválido",
        details: parsed.error.flatten(),
      });
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    const defaultSettlementAccountId = toAccountId(body.defaultSettlementAccountId);
    if (defaultSettlementAccountId !== null) {
      const account = await findAccountByIdForUser(app.db, userId, defaultSettlementAccountId);
      if (account === null) {
        throw new NotFoundError("Conta de liquidação não encontrada");
      }
    }

    const card = await createCreditCard(app.db, {
      userId,
      name: body.name,
      institution: body.institution ?? null,
      limitAmount: Money.fromDecimal(body.limitAmount),
      closingDay: body.closingDay,
      dueDay: body.dueDay,
      defaultSettlementAccountId,
    });

    await auditMutation(app, request, {
      entityType: "credit_card",
      entityId: card.id,
      action: "CREATE",
      newValue: { id: card.id, name: card.name },
    });

    return reply.status(201).send(toCreditCardDto(card));
  });

  app.get<{ Params: { id: string } }>("/credit-cards/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"CreditCardId">(request.params.id);
    const card = await findCreditCardByIdForUser(app.db, userId, id);
    if (card === null) {
      throw new NotFoundError("Cartão de crédito não encontrado");
    }
    return toCreditCardDto(card);
  });

  app.patch<{ Params: { id: string } }>("/credit-cards/:id", async (request, reply) => {
    const parsed = createCreditCardSchema.partial().safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "Corpo da requisição inválido",
        details: parsed.error.flatten(),
      });
    }
    const body = parsed.data;
    const raw = request.body as { isActive?: unknown };
    const isActive = raw.isActive;
    if (isActive !== undefined && typeof isActive !== "boolean") {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "O campo isActive deve ser booleano",
      });
    }

    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"CreditCardId">(request.params.id);

    const patch: CreditCardPatch = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.institution !== undefined) patch.institution = body.institution ?? null;
    if (body.limitAmount !== undefined) patch.limitAmount = Money.fromDecimal(body.limitAmount);
    if (body.closingDay !== undefined) patch.closingDay = body.closingDay;
    if (body.dueDay !== undefined) patch.dueDay = body.dueDay;
    if (body.defaultSettlementAccountId !== undefined) {
      const settlementAccountId = toAccountId(body.defaultSettlementAccountId);
      if (settlementAccountId !== null) {
        const account = await findAccountByIdForUser(app.db, userId, settlementAccountId);
        if (account === null) {
          throw new NotFoundError("Conta de liquidação não encontrada");
        }
      }
      patch.defaultSettlementAccountId = settlementAccountId;
    }
    if (typeof isActive === "boolean") patch.isActive = isActive;

    const card = await updateCreditCard(app.db, userId, id, patch);
    if (card === null) {
      throw new NotFoundError("Cartão de crédito não encontrado");
    }

    await auditMutation(app, request, {
      entityType: "credit_card",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    return toCreditCardDto(card);
  });

  app.delete<{ Params: { id: string } }>("/credit-cards/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"CreditCardId">(request.params.id);

    const existing = await findCreditCardByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Cartão de crédito não encontrado");
    }

    if (existing.isActive) {
      const archived = await updateCreditCard(app.db, userId, id, { isActive: false });
      if (archived === null) {
        throw new NotFoundError("Cartão de crédito não encontrado");
      }

      await auditMutation(app, request, {
        entityType: "credit_card",
        entityId: id,
        action: "DELETE",
        newValue: { isActive: false },
      });
    }

    return reply.status(204).send();
  });
};
