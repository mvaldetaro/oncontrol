import { defineConfig } from "vitest/config";

/**
 * Configuração do Vitest para a API.
 *
 * Os testes rodam contra um PostgreSQL real (`oncontrol_test`), preparado pelo
 * `globalSetup` e truncado entre testes. `fileParallelism: false` garante que os
 * arquivos rodem em sequência, evitando que o `TRUNCATE` de um arquivo interfira
 * em outro que compartilha o mesmo banco.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: "./tests/globalSetup.ts",
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 15000,
  },
});
