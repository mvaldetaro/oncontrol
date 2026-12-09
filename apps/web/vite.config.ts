import { defineConfig } from "vite";

import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";

export default defineConfig({
  // Lê o `.env` da raiz do monorepo (fonte única de variáveis, inclusive VITE_API_URL).
  envDir: "../..",
  server: {
    port: 3001,
  },
  plugins: [nitro(), tailwindcss(), tanstackStart(), viteReact()],
});
