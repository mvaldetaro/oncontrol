import { useEffect, useState } from "react";

import {
  ApiRequestError,
  PAYMENT_METHOD_LABELS,
  exportTransactionsCsv,
  getAnnualReport,
  getBenefitsReport,
  getCashNeeds,
  getDashboard,
  getFutureCommitments,
  getPaymentMethods,
} from "../services/api";
import type {
  AnnualReport,
  BenefitsReport,
  CashNeeds,
  Dashboard,
  FutureCommitments,
  PaymentMethods,
  ReportView,
} from "../services/api";
import {
  Alert,
  Badge,
  Button,
  Card,
  ListRow,
  Select,
  Spinner,
  TextInput,
  formatDate,
  formatMoney,
} from "./ui";

function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

function StatCard({
  label,
  value,
  tone,
}: { label: string; value: string; tone?: "positive" | "negative" | "neutral" }) {
  const toneClass =
    tone === "positive" ? "text-success" : tone === "negative" ? "text-error" : "text-ink";
  return (
    <div className="rounded-lg border border-line bg-white p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${toneClass}`}>{value}</p>
    </div>
  );
}

function surplusTone(value: string): "positive" | "negative" | "neutral" {
  return value.startsWith("-") ? "negative" : "positive";
}

/**
 * Aba de relatórios (Etapa 8): dashboard mensal (competência/caixa), visão
 * anual, compromissos futuros, concentração por meio de pagamento, utilização
 * de benefícios, necessidade de caixa por conta e exportação CSV.
 */
export function DashboardTab() {
  const [period, setPeriod] = useState(currentPeriod());
  const [view, setView] = useState<ReportView>("competence");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethods | null>(null);
  const [future, setFuture] = useState<FutureCommitments | null>(null);
  const [cashNeeds, setCashNeeds] = useState<CashNeeds | null>(null);
  const [benefits, setBenefits] = useState<BenefitsReport | null>(null);
  const [annual, setAnnual] = useState<AnnualReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const year = period.slice(0, 4);
    Promise.all([
      getDashboard(period, view),
      getPaymentMethods(period),
      getFutureCommitments(),
      getCashNeeds(),
      getBenefitsReport(period),
      getAnnualReport(year),
    ])
      .then(([d, pm, f, cn, b, a]) => {
        if (cancelled) return;
        setDashboard(d);
        setPaymentMethods(pm);
        setFuture(f);
        setCashNeeds(cn);
        setBenefits(b);
        setAnnual(a);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiRequestError ? err.message : "Erro ao carregar os relatórios.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period, view]);

  async function handleExport() {
    setExporting(true);
    setExportError(null);
    try {
      const blob = await exportTransactionsCsv();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "movimentacoes.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof ApiRequestError ? err.message : "Erro ao exportar.");
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
        <Spinner className="h-5 w-5" />
        Carregando relatórios…
      </div>
    );
  }

  if (error !== null || dashboard === null) {
    return (
      <div className="space-y-3">
        <Alert>{error ?? "Não foi possível carregar o dashboard."}</Alert>
        <Button variant="secondary" onClick={() => setPeriod(currentPeriod())}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <TextInput
            label="Período"
            name="dashboard-period"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
            placeholder="AAAA-MM"
            className="w-32"
          />
          <Select
            label="Visão"
            name="dashboard-view"
            value={view}
            onChange={(event) => setView(event.target.value as ReportView)}
            options={[
              { value: "competence", label: "Competência (econômica)" },
              { value: "cash", label: "Caixa" },
            ]}
            className="w-56"
          />
        </div>
        <div className="flex items-end gap-2">
          {exportError !== null ? <span className="text-xs text-error">{exportError}</span> : null}
          <Button variant="secondary" loading={exporting} onClick={() => void handleExport()}>
            Exportar CSV
          </Button>
        </div>
      </div>

      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-semibold text-ink">
            Resumo de {period} · {view === "competence" ? "competência" : "caixa"}
          </h2>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Receita realizada"
            value={formatMoney(dashboard.incomeRealized)}
            tone="positive"
          />
          <StatCard label="Receita prevista" value={formatMoney(dashboard.incomePlanned)} />
          <StatCard
            label="Despesas de consumo"
            value={formatMoney(dashboard.consumptionExpenses)}
          />
          <StatCard label="Custo de vida" value={formatMoney(dashboard.costOfLiving)} />
          <StatCard label="Despesas essenciais" value={formatMoney(dashboard.essentialExpenses)} />
          <StatCard label="Não essenciais" value={formatMoney(dashboard.nonEssentialExpenses)} />
          <StatCard
            label="Alocado p/ metas/invest."
            value={formatMoney(dashboard.allocatedToGoalsInvestments)}
          />
          <StatCard label="Faturas a vencer" value={formatMoney(dashboard.invoicesDue)} />
          <StatCard label="Débito automático" value={formatMoney(dashboard.automaticDebits)} />
          <StatCard
            label="Saldo livre"
            value={formatMoney(dashboard.freeBalance)}
            tone="positive"
          />
          <StatCard
            label="Sobra projetada"
            value={formatMoney(dashboard.projectedSurplus)}
            tone={surplusTone(dashboard.projectedSurplus)}
          />
          <StatCard
            label="Sobra realizada"
            value={formatMoney(dashboard.realizedSurplus)}
            tone={surplusTone(dashboard.realizedSurplus)}
          />
          <StatCard label="Taxa de alocação" value={`${dashboard.allocationRate}%`} />
        </div>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Meios de pagamento</h2>
          </div>
          <div className="p-5">
            {paymentMethods === null || paymentMethods.breakdown.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma despesa no período.</p>
            ) : (
              <ul className="divide-y divide-line">
                {paymentMethods.breakdown.map((item) => (
                  <ListRow
                    key={item.method}
                    title={PAYMENT_METHOD_LABELS[item.method] ?? item.method}
                    meta={`${formatMoney(item.amount)} (${item.percent}%)`}
                  />
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Necessidade de caixa</h2>
          </div>
          <div className="p-5">
            {cashNeeds === null || cashNeeds.accounts.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma conta cadastrada.</p>
            ) : (
              <ul className="divide-y divide-line">
                {cashNeeds.accounts.map((account) => (
                  <ListRow
                    key={account.accountId}
                    title={account.name}
                    subtitle={`Reservado ${formatMoney(account.reservedBalance)}`}
                    meta={`Livre ${formatMoney(account.freeBalance)}`}
                    badge={<Badge tone="green">{formatMoney(account.balance)}</Badge>}
                  />
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">Compromissos futuros</h2>
            <p className="mt-0.5 text-xs text-muted">
              Total comprometido: {future !== null ? formatMoney(future.totalCommitted) : "—"}
            </p>
          </div>
          <div className="p-5">
            {future === null || future.items.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma prestação futura.</p>
            ) : (
              <ul className="divide-y divide-line">
                {future.items.slice(0, 12).map((item) => (
                  <ListRow
                    key={item.id}
                    title={item.planDescription}
                    subtitle={`${item.sequence}ª · vence ${formatDate(item.dueDate)}`}
                    meta={formatMoney(item.amount)}
                  />
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card>
          <div className="border-b border-line px-5 py-4">
            <h2 className="font-display text-base font-semibold text-ink">
              Utilização de benefícios
            </h2>
          </div>
          <div className="p-5">
            {benefits === null || benefits.accounts.length === 0 ? (
              <p className="text-sm text-muted">Nenhuma conta de benefício.</p>
            ) : (
              <ul className="divide-y divide-line">
                {benefits.accounts.map((account) => (
                  <ListRow
                    key={account.accountId}
                    title={account.name}
                    subtitle={`Crédito ${formatMoney(account.creditReceived)} · gasto ${formatMoney(account.spent)}`}
                    meta={`${account.percentUsed}% usado`}
                    badge={<Badge tone="green">{formatMoney(account.currentBalance)}</Badge>}
                  />
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-semibold text-ink">
            Visão anual de {annual?.year ?? period.slice(0, 4)}
          </h2>
        </div>
        <div className="p-5">
          {annual === null ? null : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="py-2 pr-4 font-medium">Mês</th>
                    <th className="py-2 pr-4 font-medium">Receita</th>
                    <th className="py-2 pr-4 font-medium">Despesas</th>
                    <th className="py-2 pr-4 font-medium">Custo de vida</th>
                    <th className="py-2 font-medium">Sobra</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {annual.months.map((month) => (
                    <tr key={month.period}>
                      <td className="py-2 pr-4 text-ink">{month.period}</td>
                      <td className="py-2 pr-4 text-ink">{formatMoney(month.incomeRealized)}</td>
                      <td className="py-2 pr-4 text-ink">
                        {formatMoney(month.consumptionExpenses)}
                      </td>
                      <td className="py-2 pr-4 text-ink">{formatMoney(month.costOfLiving)}</td>
                      <td className={`py-2 font-medium ${surplusTone(month.realizedSurplus)}`}>
                        {formatMoney(month.realizedSurplus)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
