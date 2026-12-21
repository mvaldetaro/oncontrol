import { createFileRoute } from "@tanstack/react-router";

import { DespesasTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/despesas")({
  head: () => ({ meta: [{ title: "Despesas · OnControl" }] }),
  component: DespesasTab,
});
