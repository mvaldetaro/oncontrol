import { createRouter as createTanStackRouter } from "@tanstack/react-router";

import { setUnauthorizedHandler } from "./services/api";

import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
  });
  // Sessão expirada (401) vira troca de rota SPA, não reload de página.
  setUnauthorizedHandler(() => {
    void router.navigate({ to: "/login" });
  });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
