import { createFileRoute } from "@tanstack/react-router";

import { InstrumentosTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/instrumentos")({
  head: () => ({ meta: [{ title: "Instrumentos · OnControl" }] }),
  component: InstrumentosTab,
});
