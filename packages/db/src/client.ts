import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

/**
 * Cria um cliente Drizzle sobre uma conexão `postgres.js`.
 *
 * A conexão é criada explicitamente para permitir que apps e testes controlem
 * o ciclo de vida (pool, encerramento, timeout) sem acoplar ao processo.
 */
export function createDb(url: string) {
  const client = postgres(url);
  const db = drizzle(client, { schema });
  return { db, client };
}

export type Db = ReturnType<typeof createDb>["db"];
export type Sql = ReturnType<typeof createDb>["client"];

export * from "./schema";
