import { createFileRoute } from "@tanstack/react-router";

import { ReceitasTab } from "../../components/tabs";

export const Route = createFileRoute("/_app/receitas")({
  head: () => ({ meta: [{ title: "Receitas · OnControl" }] }),
  component: ReceitasTab,
});
