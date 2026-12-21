import { createFileRoute } from "@tanstack/react-router";

import { OrcamentoTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/orcamento")({
  head: () => ({ meta: [{ title: "Orçamento · OnControl" }] }),
  component: OrcamentoTab,
});
