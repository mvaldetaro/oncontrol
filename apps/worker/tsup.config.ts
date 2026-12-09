import { defineConfig } from "tsup";

/**
 * Build de produção do worker.
 *
 * Mesma estratégia da API: empacota `@oncontrol/*` (fonte `.ts`) e as
 * bibliotecas puras no bundle, mantendo apenas dependências diretas externas.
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
