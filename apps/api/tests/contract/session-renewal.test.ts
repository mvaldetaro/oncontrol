import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  buildTestApp,
  extractSessionCookie,
  registerUser,
  truncateTables,
} from "../helpers/test-context";

/**
 * Renovação deslizante da sessão: toda requisição autenticada re-emite o JWT e o
 * cookie `token`, com `maxAge` igual à janela de inatividade (`JWT_EXPIRES_IN`).
 * A sessão dura enquanto há atividade; sem atividade, expira com o TTL.
 */

/** Lê o `exp` do JWT no cookie (`token=<jwt>`) sem verificar a assinatura. */
function decodeJwtExp(cookie: string): number {
  const jwt = cookie.slice("token=".length);
  const encoded = jwt.split(".")[1] ?? "";
  const payload: unknown = JSON.parse(Buffer.from(encoded, "base64").toString());
  if (typeof payload !== "object" || payload === null) {
    throw new Error("Payload de JWT inválido");
  }
  const exp = (payload as { exp?: unknown }).exp;
  if (typeof exp !== "number") {
    throw new Error("JWT sem exp numérico");
  }
  return exp;
}
describe("renovação deslizante da sessão", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("re-emite o cookie de sessão (token novo, exp renovado, Max-Age do TTL) em requisição autenticada", async () => {
    const { cookie } = await registerUser(app, { email: "renova@example.com" });
    const originalExp = decodeJwtExp(cookie);
    // O JWT tem granularidade de segundos: aguarda virar o segundo para o novo
    // token ser de fato diferente e ter `exp` estritamente maior.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const response = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } });

    expect(response.statusCode).toBe(200);
    const renewed = response.cookies.find((c) => c.name === "token");
    expect(renewed).toBeDefined();
    expect(`token=${renewed?.value}`).not.toBe(cookie);
    expect(decodeJwtExp(`token=${renewed?.value}`)).toBeGreaterThan(originalExp);
    // TEST_ENV usa JWT_EXPIRES_IN "15m" → Max-Age de 900 segundos.
    expect(response.headers["set-cookie"]).toContain("Max-Age=900");
  });

  it("o token renovado continua autenticando", async () => {
    const { cookie } = await registerUser(app, { email: "renovado@example.com" });
    const first = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } });
    const renewed = extractSessionCookie(first);

    const second = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: renewed },
    });

    expect(second.statusCode).toBe(200);
  });

  it("não re-emite cookie em requisição sem sessão", async () => {
    const response = await app.inject({ method: "GET", url: "/auth/me" });

    expect(response.statusCode).toBe(401);
    expect(response.cookies.find((c) => c.name === "token")).toBeUndefined();
  });
});
