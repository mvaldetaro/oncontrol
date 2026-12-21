import { createFileRoute } from "@tanstack/react-router";

import { AlertsTab } from "../../components/alerts";

export const Route = createFileRoute("/_app/alertas")({
  head: () => ({ meta: [{ title: "Alertas · OnControl" }] }),
  component: AlertsTab,
});
