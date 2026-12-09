import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  type UserDto,
  buildTestApp,
  extractSessionCookie,
  registerUser,
  truncateTables,
} from "../helpers/test-context";

/**
 * Contrato de identidade (Etapa 1): cadastro, login, logout e leitura do usuário
 * autenticado. Rotas públicas (sem `requireAuth`).
 */
describe("auth", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = buildTestApp();
    await truncateTables(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("registra usuário com 201, cookie de sessão e DTO público", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        name: "Ana Souza",
        email: "ana@example.com",
        password: "senha-segura-123",
      },
    });

    expect(response.statusCode).toBe(201);

    const body = response.json<UserDto>();
    expect(body).toEqual({
      id: expect.any(String),
      name: "Ana Souza",
      email: "ana@example.com",
      createdAt: expect.any(String),
    });

    const cookie = extractSessionCookie(response);
    expect(cookie).toMatch(/^token=/);
  });

  it("rejeita email duplicado com 409 CONFLICT", async () => {
    await registerUser(app, { email: "dup@example.com" });

    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: {
        name: "Outra Pessoa",
        email: "dup@example.com",
        password: "senha-segura-123",
      },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe("CONFLICT");
  });

  it("rejeita corpo de registro inválido com 400", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { name: "", email: "nao-email", password: "curta" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe("VALIDATION_ERROR");
  });

  it("faz login com sucesso (200 + cookie + DTO)", async () => {
    await registerUser(app, { email: "login@example.com", password: "senha-segura-123" });

    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "login@example.com", password: "senha-segura-123" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<UserDto>()).toEqual({
      id: expect.any(String),
      name: expect.any(String),
      email: "login@example.com",
      createdAt: expect.any(String),
    });
    expect(extractSessionCookie(response)).toMatch(/^token=/);
  });

  it("rejeita login com senha incorreta (401 UNAUTHORIZED)", async () => {
    await registerUser(app, { email: "senha@example.com", password: "senha-segura-123" });

    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "senha@example.com", password: "senha-errada" },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json().code).toBe("UNAUTHORIZED");
  });

  it("rejeita login com email desconhecido (401 UNAUTHORIZED)", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/auth/login",
      payload: { email: "ninguem@example.com", password: "senha-segura-123" },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json().code).toBe("UNAUTHORIZED");
  });

  it("faz logout com 204 e limpa o cookie", async () => {
    const response = await app.inject({ method: "POST", url: "/auth/logout" });

    expect(response.statusCode).toBe(204);
    expect(response.headers["set-cookie"]).toBeDefined();
  });

  it("retorna o usuário autenticado em /auth/me", async () => {
    const { cookie, user } = await registerUser(app, { email: "me@example.com" });

    const response = await app.inject({ method: "GET", url: "/auth/me", headers: { cookie } });

    expect(response.statusCode).toBe(200);
    expect(response.json<UserDto>()).toEqual(user);
  });

  it("nega /auth/me sem cookie (401 UNAUTHORIZED)", async () => {
    const response = await app.inject({ method: "GET", url: "/auth/me" });

    expect(response.statusCode).toBe(401);
    expect(response.json().code).toBe("UNAUTHORIZED");
  });

  it("nega /auth/me com cookie inválido (401 UNAUTHORIZED)", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/auth/me",
      headers: { cookie: "token=lixo.nao.e.jwt" },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json().code).toBe("UNAUTHORIZED");
  });
});
