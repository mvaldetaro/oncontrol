import { createFileRoute } from "@tanstack/react-router";

import { ContasTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/contas")({
  head: () => ({ meta: [{ title: "Contas · OnControl" }] }),
  component: ContasTab,
});
