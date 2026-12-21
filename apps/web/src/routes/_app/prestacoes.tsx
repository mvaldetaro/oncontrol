import { createFileRoute } from "@tanstack/react-router";

import { PrestacoesTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/prestacoes")({
  head: () => ({ meta: [{ title: "Prestações · OnControl" }] }),
  component: PrestacoesTab,
});
