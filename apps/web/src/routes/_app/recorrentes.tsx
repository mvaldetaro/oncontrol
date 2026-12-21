import { createFileRoute } from "@tanstack/react-router";

import { RecorrentesTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/recorrentes")({
  head: () => ({ meta: [{ title: "Recorrentes · OnControl" }] }),
  component: RecorrentesTab,
});
