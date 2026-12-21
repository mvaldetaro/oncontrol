import { createFileRoute } from "@tanstack/react-router";

import { FontesTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/fontes")({
  head: () => ({ meta: [{ title: pageTitle("/fontes") }] }),
  component: FontesTab,
});
