import { createFileRoute } from "@tanstack/react-router";

import { FaturasTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/faturas")({
  head: () => ({ meta: [{ title: pageTitle("/faturas") }] }),
  component: FaturasTab,
});
