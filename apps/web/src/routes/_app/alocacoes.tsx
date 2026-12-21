import { createFileRoute } from "@tanstack/react-router";

import { AlocacoesTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/alocacoes")({
  head: () => ({ meta: [{ title: pageTitle("/alocacoes") }] }),
  component: AlocacoesTab,
});
