import type { FastifyPluginAsync } from "fastify";

import type { AppEnv } from "@oncontrol/config";
import { loginSchema, registerSchema } from "@oncontrol/contracts";
import {
  createUser,
  findUserByEmail,
  findUserById,
  findUserCredentialsByEmail,
} from "@oncontrol/db";
import {
  ConflictError,
  InvariantViolationError,
  NotFoundError,
  UnauthorizedError,
  asId,
} from "@oncontrol/domain-types";
import type { User } from "@oncontrol/domain-types";

import { hashPassword, verifyPassword } from "../../shared/security/password";
import { setSessionCookie } from "../../shared/security/session";

/**
 * Módulo de identidade: cadastro, login, logout e leitura do usuário autenticado.
 *
 * A sessão é mantida em cookie `token` (JWT assinado, `HttpOnly`); as rotas
 * protegidas usam `app.requireAuth` como `preHandler`.
 */

/** Mapeia a entidade {@link User} para o DTO público da API (sem campos internos). */
function toUserDto(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export const identityModule: FastifyPluginAsync<{ env: AppEnv }> = async (app, opts) => {
  const env = opts.env;
  app.post("/auth/register", async (request, reply) => {
    const body = registerSchema.safeParse(request.body);
    if (!body.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        body.error.issues,
      );
    }

    const existing = await findUserByEmail(app.db, body.data.email);
    if (existing !== null) {
      throw new ConflictError("Email já cadastrado");
    }

    const passwordHash = await hashPassword(body.data.password);
    const user = await createUser(app.db, {
      name: body.data.name,
      email: body.data.email,
      passwordHash,
    });

    setSessionCookie(app, reply, user.id, env);
    return reply.status(201).send(toUserDto(user));
  });

  app.post("/auth/login", async (request, reply) => {
    const body = loginSchema.safeParse(request.body);
    if (!body.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        body.error.issues,
      );
    }

    const credentials = await findUserCredentialsByEmail(app.db, body.data.email);
    if (
      credentials === null ||
      !(await verifyPassword(body.data.password, credentials.passwordHash))
    ) {
      throw new UnauthorizedError("Credenciais inválidas");
    }

    setSessionCookie(app, reply, credentials.user.id, env);
    return reply.status(200).send(toUserDto(credentials.user));
  });

  app.post("/auth/logout", (_request, reply) => {
    reply.clearCookie("token");
    return reply.status(204).send();
  });

  app.get("/auth/me", { preHandler: app.requireAuth }, async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const user = await findUserById(app.db, userId);
    if (user === null) {
      throw new NotFoundError("Usuário não encontrado");
    }
    return reply.status(200).send(toUserDto(user));
  });
};
