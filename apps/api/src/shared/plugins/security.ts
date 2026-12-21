import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import fjwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";

import type { AppEnv } from "@oncontrol/config";
import { UnauthorizedError, asId } from "@oncontrol/domain-types";

import { setSessionCookie } from "../security/session";

/**
 * Plugin de segurança: cookie, JWT, CORS, rate-limit global e o hook de
 * autenticação owner-based (`requireAuth`), usado como `preHandler` nas rotas
 * protegidas.
 */

export interface SecurityPluginOptions {
  env: AppEnv;
}

export const securityPlugin = fp(async (app, opts: SecurityPluginOptions) => {
  await app.register(cookie);
  await app.register(fjwt, {
    secret: opts.env.JWT_SECRET,
    cookie: { cookieName: "token", signed: false },
    sign: { expiresIn: opts.env.JWT_EXPIRES_IN },
  });
  await app.register(cors, {
    origin: opts.env.WEB_ORIGIN,
    credentials: true,
    // O default do @fastify/cors é "GET,HEAD,POST": sem isto, o preflight não
    // autoriza PUT/PATCH/DELETE e o navegador bloqueia as mutações.
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  // O limite é configurável via `RATE_LIMIT_MAX`; nos testes o `TEST_ENV` usa um
  // valor alto (10000) para não interferir na suíte, e o teste dedicado de
  // rate-limit sobrepõe com um valor baixo para exercitar o 429.
  await app.register(rateLimit, {
    global: true,
    max: opts.env.RATE_LIMIT_MAX,
    timeWindow: opts.env.RATE_LIMIT_TIME_WINDOW,
    keyGenerator: (request) => request.ip ?? "unknown",
  });

  app.decorate("requireAuth", async (request, reply) => {
    try {
      await request.jwtVerify();
    } catch (error) {
      request.log.warn({ err: error }, "token inválido ou ausente");
      throw new UnauthorizedError("Não autenticado");
    }
    // Sessão deslizante: re-emite o JWT e o cookie a cada requisição
    // autenticada, renovando a janela de inatividade (`JWT_EXPIRES_IN`).
    setSessionCookie(app, reply, asId<"UserId">(request.user.sub), opts.env);
  });
});
