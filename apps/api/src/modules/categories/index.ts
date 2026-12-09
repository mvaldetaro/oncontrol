import type { FastifyPluginAsync } from "fastify";

import { createCategorySchema } from "@oncontrol/contracts";
import {
  createCategory,
  findCategoryByIdForUser,
  listCategoriesByUser,
  updateCategory,
} from "@oncontrol/db";
import type { CategoryPatch } from "@oncontrol/db";
import { InvariantViolationError, NotFoundError, asId } from "@oncontrol/domain-types";
import type { Category, CategoryId } from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";

/**
 * Converte uma entidade `Category` no DTO de resposta da API (IDs como string;
 * `parentId` e `type` já são string ou null).
 */
function toCategoryDto(category: Category): {
  id: string;
  name: string;
  parentId: string | null;
  type: string | null;
  isActive: boolean;
} {
  return {
    id: category.id,
    name: category.name,
    parentId: category.parentId,
    type: category.type,
    isActive: category.isActive,
  };
}

/**
 * Módulo de categorias.
 *
 * Expõe o CRUD de `categories` sempre escopado ao usuário autenticado
 * (autorização owner-based via `requireAuth`).
 */
export const categoriesModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.get("/categories", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const categories = await listCategoriesByUser(app.db, userId);
    return reply.send(categories.map(toCategoryDto));
  });

  app.post("/categories", async (request, reply) => {
    const parsed = createCategorySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "Corpo da requisição inválido",
        details: parsed.error.flatten(),
      });
    }

    const userId = asId<"UserId">(request.user.sub);
    const { name, parentId, type } = parsed.data;

    // Se informada, a categoria pai deve pertencer ao usuário autenticado.
    let parent: CategoryId | null = null;
    if (parentId) {
      parent = asId<"CategoryId">(parentId);
      const existing = await findCategoryByIdForUser(app.db, userId, parent);
      if (existing === null) {
        throw new NotFoundError("Categoria pai não encontrada");
      }
    }

    const category = await createCategory(app.db, {
      userId,
      name,
      parentId: parent,
      type: type ?? null,
    });

    await auditMutation(app, request, {
      entityType: "category",
      entityId: category.id,
      action: "CREATE",
      newValue: { id: category.id, name: category.name },
    });

    return reply.status(201).send(toCategoryDto(category));
  });

  app.get<{ Params: { id: string } }>("/categories/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"CategoryId">(request.params.id);
    const category = await findCategoryByIdForUser(app.db, userId, id);
    if (category === null) {
      throw new NotFoundError("Categoria não encontrada");
    }
    return reply.send(toCategoryDto(category));
  });

  app.patch<{ Params: { id: string } }>("/categories/:id", async (request, reply) => {
    const body = request.body as Record<string, unknown> | undefined;

    // `isActive` é obrigatório no PATCH: o cliente sempre informa o estado desejado.
    const isActive = body?.isActive;
    if (typeof isActive !== "boolean") {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "O campo 'isActive' é obrigatório e deve ser booleano",
      });
    }

    const parsed = createCategorySchema.partial().safeParse(body);
    if (!parsed.success) {
      return reply.status(400).send({
        code: "VALIDATION_ERROR",
        message: "Corpo da requisição inválido",
        details: parsed.error.flatten(),
      });
    }

    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"CategoryId">(request.params.id);

    const patch: CategoryPatch = { isActive };
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.type !== undefined) patch.type = parsed.data.type;
    if (parsed.data.parentId !== undefined) {
      const parentId = parsed.data.parentId ? asId<"CategoryId">(parsed.data.parentId) : null;
      if (parentId !== null) {
        // Uma categoria não pode ser pai de si mesma.
        if (parentId === id) {
          throw new InvariantViolationError(
            "CATEGORY_SELF_PARENT",
            "Categoria não pode ser pai de si mesma",
          );
        }
        const existing = await findCategoryByIdForUser(app.db, userId, parentId);
        if (existing === null) {
          throw new NotFoundError("Categoria pai não encontrada");
        }
      }
      patch.parentId = parentId;
    }

    const category = await updateCategory(app.db, userId, id, patch);
    if (category === null) {
      throw new NotFoundError("Categoria não encontrada");
    }

    await auditMutation(app, request, {
      entityType: "category",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    return reply.send(toCategoryDto(category));
  });

  app.delete<{ Params: { id: string } }>("/categories/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"CategoryId">(request.params.id);

    const existing = await findCategoryByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Categoria não encontrada");
    }

    // Soft delete (RF-007 "arquivar"): preserva o histórico e as referências.
    if (existing.isActive) {
      const archived = await updateCategory(app.db, userId, id, { isActive: false });
      if (archived === null) {
        throw new NotFoundError("Categoria não encontrada");
      }

      await auditMutation(app, request, {
        entityType: "category",
        entityId: id,
        action: "DELETE",
        newValue: { isActive: false },
      });
    }

    return reply.status(204).send();
  });
};
