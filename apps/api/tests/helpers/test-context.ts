import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";

import type { AppEnv } from "@oncontrol/config";

import { buildApp } from "../../src/app";

/**
 * Infraestrutura compartilhada dos testes de contrato/integração: constrói a
 * aplicação de teste, trunca as tabelas entre casos e registra usuários de
 * sessão (cookie JWT `token`).
 */

export const TEST_DATABASE_URL = "postgres://postgres:postgres@localhost:5432/oncontrol_test";

export const TEST_ENV: AppEnv = {
  NODE_ENV: "test",
  HOST: "127.0.0.1",
  PORT: 0,
  DATABASE_URL: TEST_DATABASE_URL,
  JWT_SECRET: "test-secret-at-least-16-chars",
  JWT_EXPIRES_IN: "15m",
  WEB_ORIGIN: "http://localhost:3001",
  RATE_LIMIT_MAX: 10000,
  RATE_LIMIT_TIME_WINDOW: "1 minute",
  LOG_LEVEL: "info",
};

type InjectResponse = Awaited<ReturnType<FastifyInstance["inject"]>>;

/** DTO público de usuário retornado pelas rotas de identidade. */
export interface UserDto {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

/** Tabelas financeiras (na ordem correta para `TRUNCATE ... CASCADE`). */
const TABLE_LIST =
  "users, accounts, account_category_restrictions, income_sources, categories, credit_cards, payment_instruments, transactions, transaction_splits, transfers, allocation_rules, allocations, budgets, recurring_rules, installment_plans, installment_legs, installments, credit_card_invoices, goals, audit_logs";

/** Sessão autenticada de teste: app, cookie JWT e DTO do usuário cadastrado. */
export interface Session {
  app: FastifyInstance;
  cookie: string;
  user: UserDto;
}

/** Constrói a instância Fastify de teste (nunca escuta em porta TCP). */
export function buildTestApp(): FastifyInstance {
  return buildApp({ env: TEST_ENV });
}

/** Limpa todas as tabelas antes de cada teste (garante isolamento entre casos). */
export async function truncateTables(app: FastifyInstance): Promise<void> {
  await app.ready();
  await app.db.execute(sql`TRUNCATE TABLE ${sql.raw(TABLE_LIST)} RESTART IDENTITY CASCADE`);
}

/** Extrai o cookie de sessão (`token=<jwt>`) de uma resposta de registro/login. */
export function extractSessionCookie(response: InjectResponse): string {
  const tokenCookie = response.cookies.find((cookie) => cookie.name === "token");
  if (!tokenCookie) {
    throw new Error("Cookie de sessão 'token' ausente na resposta");
  }
  return `token=${tokenCookie.value}`;
}

/**
 * Registra um usuário novo e devolve a sessão autenticada. Usa `app.inject`
 * (sem servidor HTTP) e lê o cookie de sessão da resposta.
 */
export async function registerUser(
  app: FastifyInstance,
  overrides: { name?: string; email?: string; password?: string } = {},
): Promise<Session> {
  const email = overrides.email ?? `user-${randomUUID()}@example.com`;
  const name = overrides.name ?? "Usuário Teste";
  const password = overrides.password ?? "senha-segura-123";

  const response = await app.inject({
    method: "POST",
    url: "/auth/register",
    payload: { name, email, password },
  });

  if (response.statusCode !== 201) {
    throw new Error(`Falha ao registrar usuário de teste: ${response.statusCode} ${response.body}`);
  }

  return { app, cookie: extractSessionCookie(response), user: response.json<UserDto>() };
}
