import { createFileRoute } from "@tanstack/react-router";

import { ReceitasTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/receitas")({
  head: () => ({ meta: [{ title: pageTitle("/receitas") }] }),
  component: ReceitasTab,
});
