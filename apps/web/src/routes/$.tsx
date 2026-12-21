import { Link, createFileRoute } from "@tanstack/react-router";

/**
 * Não encontrado (DEC-043): qualquer caminho fora das rotas do app, de
 * `/login` e de `/register` cai aqui. Página pública e curta, sem a casca do
 * app autenticado e sem redirecionar para `/dashboard`.
 */

export const Route = createFileRoute("/$")({
  head: () => ({ meta: [{ title: "Página não encontrada · OnControl" }] }),
  component: NotFoundPage,
});

function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface px-4">
      <h1 className="font-display text-2xl font-semibold text-ink">Página não encontrada</h1>
      <Link
        to="/dashboard"
        className="inline-flex h-10 items-center justify-center rounded-md bg-secondary px-4 text-sm font-medium text-white transition-colors hover:bg-primary"
      >
        Ir para o Dashboard
      </Link>
    </main>
  );
}
