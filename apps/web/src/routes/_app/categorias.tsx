import { createFileRoute } from "@tanstack/react-router";

import { CategoriasTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/categorias")({
  head: () => ({ meta: [{ title: "Categorias · OnControl" }] }),
  component: CategoriasTab,
});
