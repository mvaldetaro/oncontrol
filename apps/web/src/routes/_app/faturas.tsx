import { createFileRoute } from "@tanstack/react-router";

import { FaturasTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/faturas")({
  head: () => ({ meta: [{ title: "Faturas · OnControl" }] }),
  component: FaturasTab,
});
