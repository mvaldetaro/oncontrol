import path from "node:path";
import { fileURLToPath } from "node:url";

import { migrate } from "drizzle-orm/postgres-js/migrator";

import { createDb } from "@oncontrol/db";

/**
 * Preparação global do banco de E2E.
 *
 * Cria (se ausente) o banco `oncontrol_e2e` e aplica as migrations do Drizzle
 * antes de o Playwright subir a stack. Espelha `apps/api/tests/globalSetup.ts`.
 */

const ADMIN_DATABASE_URL = "postgres://postgres:postgres@localhost:5432/postgres";
const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/oncontrol_e2e";

const migrationsFolder = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../packages/db/migrations",
);

export default async function globalSetup(): Promise<void> {
  const admin = createDb(ADMIN_DATABASE_URL);
  try {
    const existing =
      await admin.client`SELECT 1 FROM pg_database WHERE datname = ${"oncontrol_e2e"}`;
    if (existing.length === 0) {
      await admin.client.unsafe("CREATE DATABASE oncontrol_e2e");
    }
  } finally {
    await admin.client.end();
  }

  const { db, client } = createDb(E2E_DATABASE_URL);
  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await client.end();
  }
}
