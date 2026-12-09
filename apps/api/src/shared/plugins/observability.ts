import fp from "fastify-plugin";

import { countFinancialDivergences } from "@oncontrol/db";

/**
 * Plugin de observabilidade: correlação de requests, logging estruturado de
 * `onResponse` e um endpoint `/metrics` em texto Prometheus para scraping.
 *
 * Mantido 100% em-processo (sem `prom-client`): os contadores vivem em memória
 * e são zerados a cada restart — o suficiente para a Etapa 10. Nenhum dado
 * sensível (body, query string, headers, valores financeiros) é registrado.
 */

interface Counter {
  value: number;
}

export class MetricsRegistry {
  private readonly counters: Map<string, Counter> = new Map();
  private errorsTotal = 0;
  private durationSumMs = 0;
  private durationCount = 0;
  private readonly gauges = new Map<string, number>();
  private readonly namedDurations = new Map<string, { sum: number; count: number }>();

  /** Incrementa um counter rotulado. Labels são serializadas como parte da chave. */
  incLabeled(name: string, labels: Record<string, string>): void {
    const key = `${name}|${labelsKey(labels)}`;
    const existing = this.counters.get(key);
    if (existing !== undefined) {
      existing.value += 1;
    } else {
      this.counters.set(key, { value: 1 });
    }
  }

  /** Incrementa um counter sem labels. */
  inc(name: string): void {
    this.incLabeled(name, {});
  }

  /** Registra uma observação de duração em milissegundos. */
  observeDuration(ms: number): void {
    this.durationSumMs += ms;
    this.durationCount += 1;
  }

  /** Define uma métrica gauge (valor corrente, ex.: canários de divergência). */
  setGauge(name: string, value: number): void {
    this.gauges.set(name, value);
  }

  /** Registra uma duração nomeada (ex.: tempo de consulta do dashboard). */
  observeNamed(name: string, ms: number): void {
    const existing = this.namedDurations.get(name);
    if (existing !== undefined) {
      existing.sum += ms;
      existing.count += 1;
    } else {
      this.namedDurations.set(name, { sum: ms, count: 1 });
    }
  }

  /** Serializa todas as métricas no formato Prometheus text exposition. */
  toPrometheusText(): string {
    const lines: string[] = [];

    lines.push("# HELP http_requests_total Total de requisições HTTP processadas.");
    lines.push("# TYPE http_requests_total counter");
    for (const [key, counter] of this.counters) {
      const parsed = parseKey(key);
      if (parsed === null || parsed.name !== "http_requests_total") continue;
      lines.push(`http_requests_total${formatLabels(parsed.labels)} ${counter.value}`);
    }

    lines.push("# HELP http_errors_total Total de respostas com status >= 500.");
    lines.push("# TYPE http_errors_total counter");
    lines.push(`http_errors_total ${this.errorsTotal}`);

    lines.push("# HELP http_request_duration_ms Soma e contagem da duração das requisições em ms.");
    lines.push("# TYPE http_request_duration_ms summary");
    lines.push(`http_request_duration_ms_sum ${this.durationSumMs}`);
    lines.push(`http_request_duration_ms_count ${this.durationCount}`);

    for (const [name, value] of [...this.gauges.entries()].sort()) {
      lines.push(`# TYPE ${name} gauge`);
      lines.push(`${name} ${value}`);
    }

    for (const [name, duration] of [...this.namedDurations.entries()].sort()) {
      lines.push(`# TYPE ${name} summary`);
      lines.push(`${name}_sum ${duration.sum}`);
      lines.push(`${name}_count ${duration.count}`);
    }

    return `${lines.join("\n")}\n`;
  }
}

/** Serializa labels de forma estável para uso como chave de Map. */
function labelsKey(labels: Record<string, string>): string {
  return Object.keys(labels)
    .sort()
    .map((k) => `${k}=${labels[k]}`)
    .join(",");
}

/** Parseia uma chave serializada (`name|labelKey`) de volta para `{name,labels}`. */
function parseKey(key: string): { name: string; labels: Record<string, string> } | null {
  const sep = key.indexOf("|");
  if (sep === -1) {
    return { name: key, labels: {} };
  }
  const name = key.slice(0, sep);
  const labelStr = key.slice(sep + 1);
  if (labelStr === "") {
    return { name, labels: {} };
  }
  const labels: Record<string, string> = {};
  for (const pair of labelStr.split(",")) {
    const eq = pair.indexOf("=");
    if (eq === -1) continue;
    labels[pair.slice(0, eq)] = pair.slice(eq + 1);
  }
  return { name, labels };
}

/** Renderiza labels no formato Prometheus: `{k1="v1",k2="v2"}` (ou vazio). */
function formatLabels(labels: Record<string, string>): string {
  const keys = Object.keys(labels).sort();
  if (keys.length === 0) return "";
  const parts = keys.map((k) => `${k}="${labels[k]}"`);
  return `{${parts.join(",")}}`;
}

/** Deriva a classe de status (`2xx`, `5xx`, ...) a partir do código HTTP. */
function statusClassOf(code: number): string {
  return `${Math.floor(code / 100)}xx`;
}

export const observabilityPlugin = fp(async (app) => {
  const registry = new MetricsRegistry();

  app.addHook("onResponse", async (request, reply) => {
    // Padrão da rota (ex.: `/transactions/:id`); para requests sem rota
    // casada, usa o path sem query string (nenhum dado de filtro é logado).
    const route = request.routeOptions?.url ?? request.url.split("?")[0] ?? request.method;
    const statusCode = reply.statusCode;
    const statusClass = statusClassOf(statusCode);
    // `reply.elapsedTime` é o tempo (ms) desde o início do handling no Fastify.
    const durationMs = reply.elapsedTime;

    registry.incLabeled("http_requests_total", {
      method: request.method,
      route,
      status_class: statusClass,
    });
    registry.observeDuration(durationMs);

    if (statusCode >= 500) {
      registry.inc("http_errors_total");
    }

    // Linha estruturada: reqId + method + url + status + duração; userId só
    // quando a rota já autenticou (request.user preenchido pelo jwtVerify).
    const logFields: Record<string, unknown> = {
      reqId: request.id,
      method: request.method,
      url: route,
      statusCode,
      durationMs,
    };
    if (request.user?.sub !== undefined) {
      logFields.userId = request.user.sub;
    }
    request.log.info(logFields, "request completed");
  });

  app.decorate("metrics", registry);

  // /metrics é excluído do rate-limit (scrapers batem em intervalos curtos).
  app.get("/metrics", { config: { rateLimit: false } }, async (_request, reply) => {
    // Atualiza os canários de integridade sob demanda (scrape).
    try {
      const divergences = await countFinancialDivergences(app.db);
      registry.setGauge("oncontrol_split_divergences", divergences.splitDivergences);
      registry.setGauge("oncontrol_installment_divergences", divergences.installmentDivergences);
      registry.setGauge("oncontrol_invoice_divergences", divergences.invoiceDivergences);
    } catch {
      // Mantém os últimos valores se o banco estiver indisponível no momento.
    }
    reply.header("content-type", "text/plain; charset=utf-8");
    return registry.toPrometheusText();
  });
});
