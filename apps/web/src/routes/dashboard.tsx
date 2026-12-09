import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { TopBar } from "../components/TopBar";
import { AlertsTab } from "../components/alerts";
import { DashboardTab } from "../components/relatorios";
import {
  AlocacoesTab,
  CartoesTab,
  CategoriasTab,
  ContasTab,
  DespesasTab,
  FaturasTab,
  FontesTab,
  InstrumentosTab,
  MetasTab,
  OrcamentoTab,
  PrestacoesTab,
  ReceitasTab,
  RecorrentesTab,
  TransferenciasTab,
} from "../components/tabs";
import { Alert, Button, Spinner, cn } from "../components/ui";
import { ApiRequestError, getMe, logout } from "../services/api";
import type { User } from "../services/api";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

type TabKey =
  | "dashboard"
  | "alertas"
  | "contas"
  | "fontes"
  | "categorias"
  | "instrumentos"
  | "cartoes"
  | "faturas"
  | "receitas"
  | "despesas"
  | "transferencias"
  | "alocacoes"
  | "orcamento"
  | "metas"
  | "recorrentes"
  | "prestacoes";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "dashboard", label: "Dashboard" },
  { key: "alertas", label: "Alertas" },
  { key: "receitas", label: "Receitas" },
  { key: "despesas", label: "Despesas" },
  { key: "transferencias", label: "Transferências" },
  { key: "alocacoes", label: "Alocações" },
  { key: "orcamento", label: "Orçamento" },
  { key: "metas", label: "Metas" },
  { key: "recorrentes", label: "Recorrentes" },
  { key: "prestacoes", label: "Prestações" },
  { key: "contas", label: "Contas" },
  { key: "fontes", label: "Fontes de receita" },
  { key: "categorias", label: "Categorias" },
  { key: "instrumentos", label: "Instrumentos" },
  { key: "cartoes", label: "Cartões" },
  { key: "faturas", label: "Faturas" },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("dashboard");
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
        if (err instanceof ApiRequestError && err.status === 401) {
          void navigate({ to: "/login" });
        } else {
          setAuthError(err instanceof ApiRequestError ? err.message : "Erro ao carregar usuário.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  function handleLogout() {
    setLoggingOut(true);
    void logout()
      .catch(() => {
        // Ignora falha do logout; o redirecionamento ocorre de qualquer forma.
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
        <div className="flex items-center gap-2 text-sm text-muted">
          <Spinner className="h-5 w-5" />
          Carregando…
        </div>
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
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
                tab === item.key
                  ? "border-primary text-primary"
                  : "border-transparent text-ink-soft hover:text-primary",
              )}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="mt-6">
          {tab === "dashboard" ? <DashboardTab /> : null}
          {tab === "alertas" ? <AlertsTab /> : null}
          {tab === "contas" ? <ContasTab /> : null}
          {tab === "fontes" ? <FontesTab /> : null}
          {tab === "categorias" ? <CategoriasTab /> : null}
          {tab === "instrumentos" ? <InstrumentosTab /> : null}
          {tab === "cartoes" ? <CartoesTab /> : null}
          {tab === "faturas" ? <FaturasTab /> : null}
          {tab === "receitas" ? <ReceitasTab /> : null}
          {tab === "despesas" ? <DespesasTab /> : null}
          {tab === "transferencias" ? <TransferenciasTab /> : null}
          {tab === "alocacoes" ? <AlocacoesTab /> : null}
          {tab === "orcamento" ? <OrcamentoTab /> : null}
          {tab === "metas" ? <MetasTab /> : null}
          {tab === "recorrentes" ? <RecorrentesTab /> : null}
          {tab === "prestacoes" ? <PrestacoesTab /> : null}
        </div>
      </main>
    </div>
  );
}
