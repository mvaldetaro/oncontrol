import { useCallback, useEffect, useState } from "react";

import { ALERT_SEVERITY_LABELS, ApiRequestError, getAlerts } from "../services/api";
import type { Alert as AlertItem, AlertSeverity } from "../services/api";
import { Alert, Badge, Button, Card, EmptyState, ListRow, Spinner, TextInput } from "./ui";

function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

const severityRank: Record<AlertSeverity, number> = {
  CRITICAL: 0,
  WARNING: 1,
  INFO: 2,
};

function severityTone(severity: AlertSeverity): "red" | "amber" | "neutral" {
  if (severity === "CRITICAL") return "red";
  if (severity === "WARNING") return "amber";
  return "neutral";
}

/**
 * Aba de alertas operacionais (Etapa 9): lista, ordenada por severidade, das
 * condições operacionais acionadas no período (saldo insuficiente, fatura
 * acima do limite, sobrealocação, etc.).
 */
export function AlertsTab() {
  const [period, setPeriod] = useState(currentPeriod());
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (target: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAlerts(target);
      setAlerts(data.alerts);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Erro ao carregar os alertas.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(period);
  }, [period, load]);

  const sortedAlerts = [...alerts].sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <TextInput
          label="Período"
          name="alerts-period"
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          placeholder="AAAA-MM"
          className="w-32"
        />
        <Button variant="secondary" loading={loading} onClick={() => void load(period)}>
          Atualizar
        </Button>
      </div>

      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-semibold text-ink">Alertas operacionais</h2>
          <p className="mt-0.5 text-xs text-muted">Período {period}</p>
        </div>
        <div className="p-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
              <Spinner className="h-4 w-4" />
              Carregando…
            </div>
          ) : error !== null ? (
            <div className="flex flex-col items-start gap-3">
              <Alert>{error}</Alert>
              <Button variant="secondary" onClick={() => void load(period)}>
                Tentar novamente
              </Button>
            </div>
          ) : alerts.length === 0 ? (
            <EmptyState
              message="Nenhum alerta no período"
              hint="Tudo certo — nenhuma condição operacional foi acionada."
            />
          ) : (
            <>
              <p className="text-xs text-muted">{alerts.length} alerta(s)</p>
              <ul className="divide-y divide-line">
                {sortedAlerts.map((alert) => (
                  <ListRow
                    key={alert.id}
                    title={alert.title}
                    subtitle={alert.message}
                    badge={
                      <Badge tone={severityTone(alert.severity)}>
                        {ALERT_SEVERITY_LABELS[alert.severity]}
                      </Badge>
                    }
                  />
                ))}
              </ul>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}
