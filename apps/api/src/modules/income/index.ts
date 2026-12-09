import type { FastifyPluginAsync } from "fastify";

import { createIncomeSourceSchema } from "@oncontrol/contracts";
import {
  createIncomeSource,
  findAccountByIdForUser,
  findIncomeSourceByIdForUser,
  listIncomeSourcesByUser,
  updateIncomeSource,
} from "@oncontrol/db";
import type { IncomeSourcePatch } from "@oncontrol/db";
import { NotFoundError, asId } from "@oncontrol/domain-types";
import type { AccountId, IncomeSource } from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";

/**
 * Converte uma entidade `IncomeSource` no DTO de resposta da API (IDs como
 * string; `defaultAccountId` já é string ou null).
 */
function toIncomeSourceDto(source: IncomeSource): {
  id: string;
  name: string;
  type: string;
  defaultAccountId: string | null;
  isActive: boolean;
} {
  return {
    id: source.id,
    name: source.name,
    type: source.type,
    defaultAccountId: source.defaultAccountId,
    isActive: source.isActive,
  };
}

/**
 * Módulo de fontes de receita.
 *
 * Expõe o CRUD de `income_sources` sempre escopado ao usuário autenticado
 * (autorização owner-based via `requireAuth`).
 */
export const incomeModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.get("/income-sources", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const sources = await listIncomeSourcesByUser(app.db, userId);
    return reply.send(sources.map(toIncomeSourceDto));
  });

  app.post("/income-sources", async (request, reply) => {
    const parsed = createIncomeSourceSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "Corpo da requisição inválido",
        details: parsed.error.flatten(),
      });
    }

    const userId = asId<"UserId">(request.user.sub);
    const { name, type, defaultAccountId } = parsed.data;

    // Se informada, a conta padrão deve pertencer ao usuário autenticado.
    let accountId: AccountId | null = null;
    if (defaultAccountId) {
      accountId = asId<"AccountId">(defaultAccountId);
      const account = await findAccountByIdForUser(app.db, userId, accountId);
      if (account === null) {
        throw new NotFoundError("Conta não encontrada");
      }
    }

    const source = await createIncomeSource(app.db, {
      userId,
      name,
      type,
      defaultAccountId: accountId,
    });

    await auditMutation(app, request, {
      entityType: "income_source",
      entityId: source.id,
      action: "CREATE",
      newValue: { id: source.id, name: source.name },
    });

    return reply.status(201).send(toIncomeSourceDto(source));
  });

  app.get<{ Params: { id: string } }>("/income-sources/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"IncomeSourceId">(request.params.id);
    const source = await findIncomeSourceByIdForUser(app.db, userId, id);
    if (source === null) {
      throw new NotFoundError("Fonte de receita não encontrada");
    }
    return reply.send(toIncomeSourceDto(source));
  });

  app.patch<{ Params: { id: string } }>("/income-sources/:id", async (request, reply) => {
    const body = request.body as Record<string, unknown> | undefined;

    // `isActive` é obrigatório no PATCH: o cliente sempre informa o estado desejado.
    const isActive = body?.isActive;
    if (typeof isActive !== "boolean") {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "O campo 'isActive' é obrigatório e deve ser booleano",
      });
    }

    const parsed = createIncomeSourceSchema.partial().safeParse(body);
    if (!parsed.success) {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "Corpo da requisição inválido",
        details: parsed.error.flatten(),
      });
    }

    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"IncomeSourceId">(request.params.id);

    const patch: IncomeSourcePatch = { isActive };
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.type !== undefined) patch.type = parsed.data.type;
    if (parsed.data.defaultAccountId !== undefined) {
      const accountId = parsed.data.defaultAccountId
        ? asId<"AccountId">(parsed.data.defaultAccountId)
        : null;
      if (accountId !== null) {
        const account = await findAccountByIdForUser(app.db, userId, accountId);
        if (account === null) {
          throw new NotFoundError("Conta não encontrada");
        }
      }
      patch.defaultAccountId = accountId;
    }

    const source = await updateIncomeSource(app.db, userId, id, patch);
    if (source === null) {
      throw new NotFoundError("Fonte de receita não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "income_source",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    return reply.send(toIncomeSourceDto(source));
  });
};
