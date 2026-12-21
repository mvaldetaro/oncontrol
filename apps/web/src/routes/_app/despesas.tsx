import { createFileRoute } from "@tanstack/react-router";

import { DespesasTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/despesas")({
  head: () => ({ meta: [{ title: pageTitle("/despesas") }] }),
  component: DespesasTab,
});
