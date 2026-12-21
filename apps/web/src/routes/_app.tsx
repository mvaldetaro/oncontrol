import { Link, Outlet, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { TopBar } from "../components/TopBar";
import { Alert, Button, Spinner, cn } from "../components/ui";
import { NAV_ITEMS } from "../nav";
import { ApiRequestError, getMe, logout } from "../services/api";
import type { User } from "../services/api";

/**
 * Casca compartilhada do app autenticado (DEC-043): barra de topo, cabeçalho
 * "Financeiro" e a navegação entre as telas, com o item ativo vindo da URL. A
 * checagem de sessão acontece uma única vez aqui — trocar de rota não a repete
 * nem pisca "Carregando…". Sem sessão (401), o cliente HTTP redireciona para
 * `/login`; aqui permanece o erro que não é 401.
 */

export const Route = createFileRoute("/_app")({
  component: AppShell,
});

function AppShell() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getMe()
      .then((me) => {
        if (!cancelled) {
          setUser(me);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        // 401 já dispara o redirecionamento para /login no cliente HTTP.
        if (!(err instanceof ApiRequestError && err.status === 401)) {
          setAuthError(err instanceof ApiRequestError ? err.message : "Erro ao carregar usuário.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handleLogout() {
    setLoggingOut(true);
    void logout()
      .catch((err: unknown) => {
        // A falha não impede o redirecionamento, mas não pode ficar silenciosa.
        console.error("Falha ao encerrar a sessão; redirecionando mesmo assim.", err);
      })
      .finally(() => navigate({ to: "/login" }));
  }

  if (authError !== null) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface px-4">
        <Alert>{authError}</Alert>
        <Button variant="secondary" onClick={() => window.location.reload()}>
          Tentar novamente
        </Button>
      </main>
    );
  }

  if (user === null) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface">
        <output className="flex items-center gap-2 text-sm text-muted">
          <Spinner className="h-5 w-5" />
          Carregando…
        </output>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-surface">
      <TopBar user={user} loggingOut={loggingOut} onLogout={handleLogout} />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="font-display text-2xl font-semibold text-ink">Financeiro</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Registre receitas, despesas e transferências e configure seus cadastros.
        </p>
        <nav className="mt-6 flex flex-wrap gap-1 border-b border-line">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              aria-current={pathname === item.to ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
                pathname === item.to
                  ? "border-primary text-primary"
                  : "border-transparent text-ink-soft hover:text-primary",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
