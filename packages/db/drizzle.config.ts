import { defineConfig } from "drizzle-kit";

/**
 * Configuração do Drizzle Kit (geração e aplicação de migrations).
 *
 * A URL do banco vem de `DATABASE_URL`; o fallback local corresponde ao
 * serviço `postgres` do Docker Compose.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/oncontrol",
  },
});
