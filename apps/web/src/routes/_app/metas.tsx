import { createFileRoute } from "@tanstack/react-router";

import { MetasTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/metas")({
  head: () => ({ meta: [{ title: "Metas · OnControl" }] }),
  component: MetasTab,
});
