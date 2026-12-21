import { createFileRoute } from "@tanstack/react-router";

import { PrestacoesTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/prestacoes")({
  head: () => ({ meta: [{ title: pageTitle("/prestacoes") }] }),
  component: PrestacoesTab,
});
