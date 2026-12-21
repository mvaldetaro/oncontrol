import { createFileRoute } from "@tanstack/react-router";

import { InstrumentosTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/instrumentos")({
  head: () => ({ meta: [{ title: pageTitle("/instrumentos") }] }),
  component: InstrumentosTab,
});
