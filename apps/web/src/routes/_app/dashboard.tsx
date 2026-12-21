import { createFileRoute } from "@tanstack/react-router";

import { DashboardTab } from "../../components/relatorios";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard · OnControl" }] }),
  component: DashboardTab,
});
