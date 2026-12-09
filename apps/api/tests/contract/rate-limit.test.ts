import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../../src/app";
import { TEST_ENV } from "../helpers/test-context";

/**
 * Rate limiting global (Etapa 10).
 *
 * Constrói uma instância dedicada com `RATE_LIMIT_MAX` baixo para exercitar o
 * 429, sem interferir na suíte principal (que usa o `TEST_ENV` com limite alto).
 */
describe("rate limiting", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildApp({ env: { ...TEST_ENV, RATE_LIMIT_MAX: 3 } });
  });

  afterEach(async () => {
    await app.close();
  });

  it("bloqueia requisições além do limite configurado (429)", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i += 1) {
      const res = await app.inject({
        method: "POST",
        url: "/auth/login",
        payload: { email: "inexistente@example.com", password: "senha" },
      });
      statuses.push(res.statusCode);
    }

    expect(statuses[0]).toBe(401);
    expect(statuses.filter((status) => status === 429).length).toBeGreaterThan(0);
  });

  it("não marca o cookie de sessão como Secure fora de produção", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        name: "Usuário",
        email: `rate-${Date.now()}@example.com`,
        password: "senha-segura-123",
      },
    });

    expect(res.statusCode).toBe(201);
    expect(String(res.headers["set-cookie"])).not.toContain("Secure");
  });
});
