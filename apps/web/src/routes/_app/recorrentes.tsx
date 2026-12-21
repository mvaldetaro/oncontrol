import { createFileRoute } from "@tanstack/react-router";

import { RecorrentesTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/recorrentes")({
  head: () => ({ meta: [{ title: pageTitle("/recorrentes") }] }),
  component: RecorrentesTab,
});
