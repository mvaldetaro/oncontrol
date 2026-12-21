import { createFileRoute } from "@tanstack/react-router";

import { AlocacoesTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/alocacoes")({
  head: () => ({ meta: [{ title: "Alocações · OnControl" }] }),
  component: AlocacoesTab,
});
