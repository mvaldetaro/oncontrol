import { createFileRoute } from "@tanstack/react-router";

import { AlertsTab } from "../../components/alerts";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/alertas")({
  head: () => ({ meta: [{ title: pageTitle("/alertas") }] }),
  component: AlertsTab,
});
