import { createFileRoute } from "@tanstack/react-router";

import { FontesTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/fontes")({
  head: () => ({ meta: [{ title: "Fontes de receita · OnControl" }] }),
  component: FontesTab,
});
