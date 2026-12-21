import { createFileRoute } from "@tanstack/react-router";

import { MetasTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/metas")({
  head: () => ({ meta: [{ title: pageTitle("/metas") }] }),
  component: MetasTab,
});
