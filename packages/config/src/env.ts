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
  // Janela de inatividade da sessão (DEC-044): o formato é o do `@lukeed/ms`
  // aceito pelo `fast-jwt` — ver {@link durationToSeconds}. Valores inválidos
  // reprovam no boot, quando o `fast-jwt` valida o `expiresIn`.
  JWT_EXPIRES_IN: z.string().default("15m"),
  WEB_ORIGIN: z.string().default("http://localhost:3001"),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_TIME_WINDOW: z.string().default("1 minute"),
  LOG_LEVEL: z.string().default("info"),
});

export type AppEnv = z.infer<typeof envSchema>;

/**
 * Converte uma duração no formato do `JWT_EXPIRES_IN` para segundos inteiros.
 *
 * Espelha a gramática do `@lukeed/ms` (o parser do `expiresIn` do `fast-jwt`):
 * um número com uma única unidade opcional (`ms`, `s`/`sec`, `m`/`min`,
 * `h`/`hour`, `d`/`day`, `w`/`week`, `y`/`year`, plurais aceitos); número puro
 * é milissegundos; `year` vale 365,25 dias. Assim o `maxAge` do cookie de
 * sessão acompanha o `exp` do JWT para qualquer valor aceito.
 *
 * Retorna `undefined` para o que o parser rejeita ou para durações abaixo de
 * 1s — nesses casos o cookie fica sem `maxAge` (encerra com o navegador).
 */
export function durationToSeconds(value: string): number | undefined {
  const match =
    /^(-?(?:\d+)?\.?\d+) *(m(?:illiseconds?|s(?:ecs?)?))?(s(?:ec(?:onds?|s)?)?)?(m(?:in(?:utes?|s)?)?)?(h(?:ours?|rs?)?)?(d(?:ays?)?)?(w(?:eeks?|ks?)?)?(y(?:ears?|rs?)?)?$/.exec(
      value.toLowerCase(),
    );
  if (match === null) {
    return undefined;
  }
  const rawAmount = match[1];
  if (rawAmount === undefined) {
    return undefined;
  }
  const amount = Number.parseFloat(rawAmount);
  if (Number.isNaN(amount)) {
    return undefined;
  }
  const SECOND = 1000;
  const MINUTE = 60 * SECOND;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;
  const YEAR = 365.25 * DAY;
  let milliseconds = amount;
  if (match[3] !== undefined) milliseconds = amount * SECOND;
  else if (match[4] !== undefined) milliseconds = amount * MINUTE;
  else if (match[5] !== undefined) milliseconds = amount * HOUR;
  else if (match[6] !== undefined) milliseconds = amount * DAY;
  else if (match[7] !== undefined) milliseconds = amount * 7 * DAY;
  else if (match[8] !== undefined) milliseconds = amount * YEAR;
  const seconds = Math.floor(milliseconds / SECOND);
  return seconds < 1 ? undefined : seconds;
}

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
