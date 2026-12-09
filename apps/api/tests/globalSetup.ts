import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";

import { createDb } from "@oncontrol/db";

/**
 * Preparação global do banco de testes.
 *
 * Executada uma única vez (processo principal do Vitest) antes de qualquer teste:
 * 1. garante que o banco `oncontrol_test` exista (conectando ao banco de
 *    manutenção `postgres`, sem `CREATE DATABASE IF NOT EXISTS` no PostgreSQL);
 * 2. aplica as migrations do Drizzle (`packages/db/migrations`).
 *
 * Ambas as etapas são idempotentes: o `SELECT ... FROM pg_database` evita erro
 * de banco duplicado e o `migrate` só aplica migrations ainda não registradas.
 */

const ADMIN_DATABASE_URL = "postgres://postgres:postgres@localhost:5432/postgres";
const TEST_DATABASE_URL = "postgres://postgres:postgres@localhost:5432/oncontrol_test";

/** Resolve a pasta de migrations de forma robusta a partir da posição deste arquivo. */
const migrationsFolder = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../packages/db/migrations",
);

export default async function globalSetup(): Promise<void> {
  const admin = createDb(ADMIN_DATABASE_URL);
  try {
    const existing =
      await admin.client`SELECT 1 FROM pg_database WHERE datname = ${"oncontrol_test"}`;
    if (existing.length === 0) {
      await admin.client.unsafe("CREATE DATABASE oncontrol_test");
    }
  } finally {
    await admin.client.end();
  }

  const { db, client } = createDb(TEST_DATABASE_URL);
  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await client.end();
  }
}
