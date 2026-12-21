import { createFileRoute } from "@tanstack/react-router";

import { CategoriasTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/categorias")({
  head: () => ({ meta: [{ title: pageTitle("/categorias") }] }),
  component: CategoriasTab,
});
