import { defineConfig } from "tsup";

/**
 * Build de produção da API.
 *
 * Empacota o código do app, os pacotes do workspace (`@oncontrol/*`, que
 * exportam fonte `.ts`) e as bibliotecas puras (`zod`, `drizzle-orm`,
 * `postgres`) em um único bundle ESM. O stack do Fastify fica externo (é
 * dependência direta do app, resolvida pelo `node_modules`).
 */
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  noExternal: [/@oncontrol\//],
});
