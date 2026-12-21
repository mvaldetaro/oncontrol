/**
 * Navegação do app autenticado (DEC-043): rótulos e títulos de documento num
 * único lugar — a casca e o `head` de cada rota derivam daqui.
 */

export const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/alertas", label: "Alertas" },
  { to: "/receitas", label: "Receitas" },
  { to: "/despesas", label: "Despesas" },
  { to: "/transferencias", label: "Transferências" },
  { to: "/alocacoes", label: "Alocações" },
  { to: "/orcamento", label: "Orçamento" },
  { to: "/metas", label: "Metas" },
  { to: "/recorrentes", label: "Recorrentes" },
  { to: "/prestacoes", label: "Prestações" },
  { to: "/contas", label: "Contas" },
  { to: "/fontes", label: "Fontes de receita" },
  { to: "/categorias", label: "Categorias" },
  { to: "/instrumentos", label: "Instrumentos" },
  { to: "/cartoes", label: "Cartões" },
  { to: "/faturas", label: "Faturas" },
] as const;

export type AppPath = (typeof NAV_ITEMS)[number]["to"];

/** Título de documento de uma rota do app: `{rótulo} · OnControl`. */
export function pageTitle(path: AppPath): string {
  return `${NAV_ITEMS.find((item) => item.to === path)?.label ?? "OnControl"} · OnControl`;
}
