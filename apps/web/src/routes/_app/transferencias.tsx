import { createFileRoute } from "@tanstack/react-router";

import { TransferenciasTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/transferencias")({
  head: () => ({ meta: [{ title: pageTitle("/transferencias") }] }),
  component: TransferenciasTab,
});
