import { createFileRoute } from "@tanstack/react-router";

import { OrcamentoTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/orcamento")({
  head: () => ({ meta: [{ title: pageTitle("/orcamento") }] }),
  component: OrcamentoTab,
});
