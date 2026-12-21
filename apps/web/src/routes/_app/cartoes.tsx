import { createFileRoute } from "@tanstack/react-router";

import { CartoesTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/cartoes")({
  head: () => ({ meta: [{ title: "Cartões · OnControl" }] }),
  component: CartoesTab,
});
