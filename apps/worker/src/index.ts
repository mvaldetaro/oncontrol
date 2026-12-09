import { loadEnv } from "@oncontrol/config";
import { createDb } from "@oncontrol/db";
import { currentCompetence, shiftCompetence } from "@oncontrol/domain-types";

import { runRecurringGeneration } from "./recurring/generation";

/**
 * Ponto de entrada do worker.
 *
 * Reutiliza a camada de aplicação/domínio e os adapters de persistência da API
 * (sem duplicar regras financeiras). Nesta etapa executa o job idempotente de
 * materialização de recorrências (RNF-010) na inicialização e, a partir daí,
 * em um intervalo periódico. Demais jobs (prestações, faturas, alertas) são
 * registrados nas etapas seguintes.
 */

const env = loadEnv();
const { db, client } = createDb(env.DATABASE_URL);
console.log(`[worker] pronto (ambiente: ${env.NODE_ENV})`);

const GENERATION_INTERVAL_MS = 60 * 60 * 1000;

async function runOnce(): Promise<void> {
  const fromCompetence = currentCompetence();
  const toCompetence = shiftCompetence(fromCompetence, 1);
  try {
    const result = await runRecurringGeneration(db, fromCompetence, toCompetence);
    console.log(
      `[worker] recorrências: ${result.occurrencesGenerated} ocorrências geradas (${result.rulesProcessed} regras)`,
    );
  } catch (error) {
    console.error("[worker] falha ao materializar recorrências", error);
  }
}

await runOnce();
const timer = setInterval(() => {
  void runOnce();
}, GENERATION_INTERVAL_MS);

function shutdown(signal: NodeJS.Signals): void {
  console.log(`[worker] encerrando (${signal})`);
  clearInterval(timer);
  void client.end().then(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
