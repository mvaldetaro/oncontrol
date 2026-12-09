import type { FastifyPluginAsync } from "fastify";

import {
  addAccountRestrictionSchema,
  createAccountSchema,
  updateAccountSchema,
} from "@oncontrol/contracts";
import {
  createAccount,
  findAccountByIdForUser,
  findCategoryByIdForUser,
  getAccountBalance,
  getReservedBalance,
  listAccountRestrictions,
  listAccountsByUser,
  setAccountRestrictions,
  updateAccount,
} from "@oncontrol/db";
import type { AccountPatch, CreateAccountInput } from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  NotFoundError,
  asISODate,
  asId,
} from "@oncontrol/domain-types";
import type { Account, AccountCategoryRestriction } from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";

/**
 * Módulo de contas.
 *
 * Expõe o CRUD de contas e a gestão das restrições por categoria (contas de
 * benefício). Todas as rotas exigem autenticação.
 */
export const accountsModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.get("/accounts", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const accounts = await listAccountsByUser(app.db, userId);
    return accounts.map(toAccountDto);
  });

  app.post("/accounts", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);

    const parsed = createAccountSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION",
        "Corpo da requisição inválido",
        parsed.error.issues,
      );
    }
    const body = parsed.data;

    // Campos de benefício só são persistidos quando o tipo é BENEFIT.
    const isBenefit = body.type === "BENEFIT";
    const input: CreateAccountInput = {
      userId,
      name: body.name,
      type: body.type,
      institution: body.institution ?? null,
      currency: body.currency,
      initialBalance: Money.fromDecimal(body.initialBalance),
      isRestricted: body.isRestricted,
      benefitPayingSource: isBenefit ? (body.benefitPayingSource ?? null) : null,
      benefitCreditDay: isBenefit ? (body.benefitCreditDay ?? null) : null,
      benefitExpiresAt: isBenefit
        ? body.benefitExpiresAt
          ? asISODate(body.benefitExpiresAt)
          : null
        : null,
    };

    const account = await createAccount(app.db, input);

    await auditMutation(app, request, {
      entityType: "account",
      entityId: account.id,
      action: "CREATE",
      newValue: { id: account.id, type: account.type },
    });

    reply.status(201);
    return toAccountDto(account);
  });

  app.get<{ Params: { id: string } }>("/accounts/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const accountId = asId<"AccountId">(request.params.id);

    const account = await findAccountByIdForUser(app.db, userId, accountId);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }
    return toAccountDto(account);
  });

  app.patch<{ Params: { id: string } }>("/accounts/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const accountId = asId<"AccountId">(request.params.id);

    const parsed = updateAccountSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION",
        "Corpo da requisição inválido",
        parsed.error.issues,
      );
    }
    const body = parsed.data;

    const patch: AccountPatch = {};
    if (body.name !== undefined) patch.name = body.name;
    if (body.type !== undefined) patch.type = body.type;
    if (body.institution !== undefined) patch.institution = body.institution;
    if (body.currency !== undefined) patch.currency = body.currency;
    if (body.initialBalance !== undefined) {
      patch.initialBalance = Money.fromDecimal(body.initialBalance);
    }
    if (body.isRestricted !== undefined) patch.isRestricted = body.isRestricted;
    if (body.isActive !== undefined) patch.isActive = body.isActive;

    if (body.type !== undefined && body.type !== "BENEFIT") {
      // Alteração para tipo não-benefício zera os campos exclusivos de benefício.
      patch.benefitPayingSource = null;
      patch.benefitCreditDay = null;
      patch.benefitExpiresAt = null;
    } else {
      if (body.benefitPayingSource !== undefined)
        patch.benefitPayingSource = body.benefitPayingSource;
      if (body.benefitCreditDay !== undefined) patch.benefitCreditDay = body.benefitCreditDay;
      if (body.benefitExpiresAt !== undefined) {
        patch.benefitExpiresAt = body.benefitExpiresAt ? asISODate(body.benefitExpiresAt) : null;
      }
    }

    const account = await updateAccount(app.db, userId, accountId, patch);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "account",
      entityId: accountId,
      action: "UPDATE",
      newValue: patch,
    });

    return toAccountDto(account);
  });

  app.get<{ Params: { id: string } }>("/accounts/:id/balance", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const accountId = asId<"AccountId">(request.params.id);

    const account = await findAccountByIdForUser(app.db, userId, accountId);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }

    const balance = await getAccountBalance(app.db, userId, accountId, account.initialBalance);
    const reservedBalance = await getReservedBalance(app.db, userId, accountId);
    const freeBalance = balance.subtract(reservedBalance);
    return {
      accountId: account.id,
      initialBalance: account.initialBalance.toDecimal(),
      balance: balance.toDecimal(),
      reservedBalance: reservedBalance.toDecimal(),
      freeBalance: freeBalance.toDecimal(),
      currency: account.currency,
    };
  });

  app.get<{ Params: { id: string } }>("/accounts/:id/restrictions", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const accountId = asId<"AccountId">(request.params.id);

    const account = await findAccountByIdForUser(app.db, userId, accountId);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }

    const restrictions = await listAccountRestrictions(app.db, accountId);
    return restrictions.map(toRestrictionDto);
  });

  app.put<{ Params: { id: string } }>("/accounts/:id/restrictions", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const accountId = asId<"AccountId">(request.params.id);

    const account = await findAccountByIdForUser(app.db, userId, accountId);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }

    if (!Array.isArray(request.body)) {
      throw new InvariantViolationError("VALIDATION", "Corpo deve ser uma lista de restrições");
    }

    const restrictions = request.body.map((item) => {
      const parsed = addAccountRestrictionSchema.safeParse(item);
      if (!parsed.success) {
        throw new InvariantViolationError("VALIDATION", "Restrição inválida", parsed.error.issues);
      }
      return {
        categoryId: asId<"CategoryId">(parsed.data.categoryId),
        mode: parsed.data.mode,
      };
    });

    // Garante que todas as categorias pertencem ao usuário antes de persistir.
    for (const restriction of restrictions) {
      const category = await findCategoryByIdForUser(app.db, userId, restriction.categoryId);
      if (category === null) {
        throw new NotFoundError("Categoria não encontrada");
      }
    }

    await setAccountRestrictions(app.db, accountId, restrictions);

    const result = await listAccountRestrictions(app.db, accountId);
    return result.map(toRestrictionDto);
  });
};

/** Converte a entidade {@link Account} no DTO de saída (valores monetários em decimal). */
function toAccountDto(account: Account) {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    institution: account.institution,
    currency: account.currency,
    initialBalance: account.initialBalance.toDecimal(),
    isRestricted: account.isRestricted,
    isActive: account.isActive,
    benefitPayingSource: account.benefitPayingSource,
    benefitCreditDay: account.benefitCreditDay,
    benefitExpiresAt: account.benefitExpiresAt,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

/** Converte uma restrição de categoria no DTO de saída. */
function toRestrictionDto(restriction: AccountCategoryRestriction) {
  return { categoryId: restriction.categoryId, mode: restriction.mode };
}
