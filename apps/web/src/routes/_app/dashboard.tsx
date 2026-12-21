import { createFileRoute } from "@tanstack/react-router";

import { DashboardTab } from "../../components/relatorios";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({ meta: [{ title: pageTitle("/dashboard") }] }),
  component: DashboardTab,
});
