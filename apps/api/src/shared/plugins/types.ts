import type { Db } from "@oncontrol/db";

import type { MetricsRegistry } from "./observability";

/**
 * Ampliação dos tipos do Fastify: expõe `app.db`, `app.metrics`, `app.requireAuth` e o payload
 * `request.user` (decodificado do JWT) para toda a aplicação.
 */

declare module "fastify" {
  interface FastifyInstance {
    db: Db;
    metrics: MetricsRegistry;
    requireAuth: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }

  interface FastifyRequest {
    user: { sub: string; iat: number; exp: number };
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    user: { sub: string; iat: number; exp: number };
  }
}
