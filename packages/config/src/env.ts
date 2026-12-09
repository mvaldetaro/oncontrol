import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

import { z } from "zod";

/**
 * Esquema de variáveis de ambiente da aplicação.
 *
 * Concentra a validação de configuração em um único ponto, garantindo falha
 * rápida (fail-fast) se variáveis obrigatórias estiverem ausentes ou inválidas.
 */

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().default("postgres://postgres:postgres@localhost:5432/oncontrol"),
  JWT_SECRET: z.string().min(16).default("dev-only-insecure-secret-change-me"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  WEB_ORIGIN: z.string().default("http://localhost:3001"),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_TIME_WINDOW: z.string().default("1 minute"),
  LOG_LEVEL: z.string().default("info"),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Carrega o `.env` da raiz do monorepo (o primeiro `.env` encontrado subindo a
 * partir do diretório de trabalho). Variáveis já presentes em `process.env` têm
 * precedência — `process.loadEnvFile` não sobrescreve. Silencioso se o arquivo
 * não existir ou for inválido (a aplicação segue com defaults/`process.env`).
 */
function loadRootEnvFile(): void {
  let dir = process.cwd();
  for (let i = 0; i < 10; i++) {
    const candidate = join(dir, ".env");
    if (existsSync(candidate)) {
      try {
        process.loadEnvFile(candidate);
      } catch {
        // `.env` malformado — ignora e segue com defaults/process.env.
      }
      return;
    }
    const parent = dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

/** Carrega e valida a configuração a partir de `process.env` (após ler o `.env`). */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  loadRootEnvFile();
  return envSchema.parse(source);
}

/** Porta padrão do servidor web (TanStack Start). */
export const WEB_PORT = 3001;

/** Porta padrão da API Fastify. */
export const API_PORT = 3000;

/** Prefixo da API HTTP. */
export const API_PREFIX = "/api";
