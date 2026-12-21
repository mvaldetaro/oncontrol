import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildTestApp, truncateTables } from "../helpers/test-context";

/**
 * CORS (preflight): o navegador só envia PUT/PATCH/DELETE se o preflight
 * autorizar o método. Sem isso, toda mutação não-POST é bloqueada pelo
 * navegador antes de chegar à API.
 */
describe("cors preflight", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("autoriza os métodos de mutação no preflight", async () => {
    const response = await app.inject({
      method: "OPTIONS",
      url: "/accounts/00000000-0000-0000-0000-000000000000/restrictions",
      headers: {
        origin: "http://localhost:3001",
        "access-control-request-method": "PUT",
        "access-control-request-headers": "content-type",
      },
    });

    expect(response.statusCode).toBe(204);
    const allowMethods = response.headers["access-control-allow-methods"];
    expect(allowMethods).toBeDefined();
    for (const method of ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      expect(String(allowMethods)).toContain(method);
    }
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3001");
    expect(response.headers["access-control-allow-headers"]).toContain("content-type");
  });
});
