import { eq } from "drizzle-orm";

import { createDb } from "../src/client";
import { accounts, categories, users } from "../src/schema";

/**
 * Seed local de demonstração (dados de exemplo para o ambiente de desenvolvimento).
 *
 * Idempotente: reexecutar o seed não duplica os dados — usa IDs fixos e
 * `INSERT ... ON CONFLICT DO NOTHING`.
 */

const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";

const DEMO_CATEGORIES: { id: string; name: string; parentId?: string }[] = [
  { id: "00000000-0000-4000-8000-000000000101", name: "Moradia" },
  { id: "00000000-0000-4000-8000-000000000102", name: "Alimentação" },
  {
    id: "00000000-0000-4000-8000-000000000103",
    name: "Mercado",
    parentId: "00000000-0000-4000-8000-000000000102",
  },
  { id: "00000000-0000-4000-8000-000000000104", name: "Transporte" },
  { id: "00000000-0000-4000-8000-000000000105", name: "Saúde" },
  { id: "00000000-0000-4000-8000-000000000106", name: "Lazer" },
];

const DEMO_ACCOUNTS: { id: string; name: string; type: string }[] = [
  { id: "00000000-0000-4000-8000-000000000201", name: "Conta corrente Itaú", type: "CHECKING" },
  { id: "00000000-0000-4000-8000-000000000202", name: "Vale Alimentação", type: "BENEFIT" },
  { id: "00000000-0000-4000-8000-000000000203", name: "Reserva de emergência", type: "SAVINGS" },
];

async function main() {
  const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/oncontrol";
  const { db } = createDb(url);

  await db
    .insert(users)
    .values({
      id: DEMO_USER_ID,
      name: "Usuário Demo",
      email: "demo@oncontrol.local",
      passwordHash: "not-a-real-hash", // substituído pelo fluxo real de identidade
    })
    .onConflictDoNothing();

  for (const category of DEMO_CATEGORIES) {
    await db
      .insert(categories)
      .values({
        id: category.id,
        userId: DEMO_USER_ID,
        name: category.name,
        parentId: category.parentId ?? null,
      })
      .onConflictDoNothing();
  }

  for (const account of DEMO_ACCOUNTS) {
    await db
      .insert(accounts)
      .values({
        id: account.id,
        userId: DEMO_USER_ID,
        name: account.name,
        type: account.type,
        initialBalance: "0.0000",
        currency: "BRL",
      })
      .onConflictDoNothing();
  }

  const user = await db.select({ id: users.id }).from(users).where(eq(users.id, DEMO_USER_ID));
  console.log(`Seed concluído. Usuário demo: ${user[0]?.id ?? "ausente"}`);

  process.exit(0);
}

main().catch((error) => {
  console.error("Falha no seed:", error);
  process.exit(1);
});
