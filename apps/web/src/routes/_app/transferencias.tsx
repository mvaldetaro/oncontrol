import { createFileRoute } from "@tanstack/react-router";

import { TransferenciasTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/transferencias")({
  head: () => ({ meta: [{ title: "Transferências · OnControl" }] }),
  component: TransferenciasTab,
});
