import { createFileRoute } from "@tanstack/react-router";

import { CartoesTab } from "../../components/tabs";
import { pageTitle } from "../../nav";

export const Route = createFileRoute("/_app/cartoes")({
  head: () => ({ meta: [{ title: pageTitle("/cartoes") }] }),
  component: CartoesTab,
});
