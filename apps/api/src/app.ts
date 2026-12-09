import Fastify, { type FastifyInstance } from "fastify";

import type { AppEnv } from "@oncontrol/config";
import { DomainError } from "@oncontrol/domain-types";

import { accountsModule } from "./modules/accounts";
import { alertsModule } from "./modules/alerts";
import { allocationsModule } from "./modules/allocations";
import { budgetsModule } from "./modules/budgets";
import { categoriesModule } from "./modules/categories";
import { exportModule } from "./modules/export";
import { goalsModule } from "./modules/goals";
import { identityModule } from "./modules/identity";
import { incomeModule } from "./modules/income";
import { installmentsModule } from "./modules/installments";
import { instrumentsModule } from "./modules/instruments";
import { invoicesModule } from "./modules/invoices";
import { recurringModule } from "./modules/recurring";
import { reportingModule } from "./modules/reporting";
import { transactionsModule } from "./modules/transactions";
import { transfersModule } from "./modules/transfers";
import { httpStatusFor } from "./shared/http/error-handler";
import { dbPlugin } from "./shared/plugins/db";
import { observabilityPlugin } from "./shared/plugins/observability";
import { securityPlugin } from "./shared/plugins/security";

export interface BuildAppOptions {
  env: AppEnv;
}

/**
 * Constrói a instância Fastify da API (usada por `index.ts` no bootstrap e
 * pelos testes de contrato/integração).
 */
export function buildApp({ env }: BuildAppOptions): FastifyInstance {
  const app = Fastify({
    logger: env.NODE_ENV === "test" ? false : { level: env.LOG_LEVEL },
    // Correlaciona requests pela entrada/saída do header `x-request-id`; caso
    // ausente, o Fastify gera um UUID próprio (`request.id`) e o devolve no
    // mesmo header da resposta. Ver DEC-035 (observabilidade).
    requestIdHeader: "x-request-id",
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof DomainError) {
      const status = httpStatusFor(error);
      request.log.warn({ code: error.code, status }, error.message);
      return reply.status(status).send({
        code: error.code,
        message: error.message,
        details: error.details,
      });
    }
    // Erros lançados pelo Fastify/plugins carregam `statusCode` (ex.: 429 do
    // rate-limit, 404 de rota inexistente). Respeita esse status em vez de
    // assumir erro interno.
    const httpError = error as { statusCode?: number; message: string; code?: string };
    const statusCode = httpError.statusCode ?? 500;
    if (statusCode >= 500) {
      request.log.error(error);
      return reply.status(500).send({ code: "INTERNAL", message: "Erro interno" });
    }
    request.log.warn({ statusCode }, httpError.message);
    return reply.status(statusCode).send({
      code: statusCode === 429 ? "RATE_LIMIT" : (httpError.code ?? "ERROR"),
      message: httpError.message,
    });
  });

  app.get("/health", async () => ({
    status: "ok",
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString(),
  }));

  app.register(dbPlugin, { url: env.DATABASE_URL });
  app.register(securityPlugin, { env });
  app.register(observabilityPlugin);

  app.register(identityModule, { env });
  app.register(accountsModule);
  app.register(incomeModule);
  app.register(categoriesModule);
  app.register(instrumentsModule);
  app.register(transactionsModule);
  app.register(transfersModule);
  app.register(invoicesModule);
  app.register(recurringModule);
  app.register(installmentsModule);
  app.register(allocationsModule);
  app.register(budgetsModule);
  app.register(goalsModule);
  app.register(reportingModule);
  app.register(alertsModule);
  app.register(exportModule);

  return app;
}
