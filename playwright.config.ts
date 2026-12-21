import { defineConfig, devices } from "@playwright/test";

/**
 * Configuração do Playwright (Etapa 10 — E2E).
 *
 * Orquestra a stack local via `webServer`: sobe a API (3000) e o web (3001)
 * contra um banco dedicado `oncontrol_e2e` (criado/migrado pelo `globalSetup`).
 * Em CI, `reuseExistingServer` é desativado para que o próprio Playwright
 * gerencie os processos.
 */

const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/oncontrol_e2e";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: "http://localhost:3001",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @oncontrol/api dev",
      url: "http://localhost:3000/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        NODE_ENV: "development",
        HOST: "127.0.0.1",
        PORT: "3000",
        DATABASE_URL,
        JWT_SECRET: "e2e-secret-at-least-16-chars",
        JWT_EXPIRES_IN: "15m",
        WEB_ORIGIN: "http://localhost:3001",
        // Todos os testes saem do mesmo IP: sem um teto alto, a suíte esbarra no
        // rate-limit global (mesmo racional do TEST_ENV dos testes de contrato).
        RATE_LIMIT_MAX: "10000",
      },
    },
    {
      command: "pnpm --filter @oncontrol/web dev",
      url: "http://localhost:3001",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        VITE_API_URL: "http://localhost:3000",
      },
    },
  ],
});
