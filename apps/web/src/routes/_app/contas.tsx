import { createFileRoute } from "@tanstack/react-router";

import { ContasTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/contas")({
  head: () => ({ meta: [{ title: pageTitle("/contas") }] }),
  component: ContasTab,
});
