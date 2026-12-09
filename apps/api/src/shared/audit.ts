import type { FastifyInstance, FastifyRequest } from "fastify";

import type { AuditLogEntry } from "@oncontrol/db";
import { insertAuditLog } from "@oncontrol/db";

/**
 * Helper de auditoria para mutações da API (RNF-004).
 *
 * Resolve `userId` (a partir do token JWT) e `requestId` (id do Fastify), e
 * persiste uma entrada em `audit_logs`. Use imediatamente após a conclusão
 * bem-sucedida da mutação — nada deve ser registrado em caso de erro.
 */
export async function auditMutation(
  app: FastifyInstance,
  request: FastifyRequest,
  entry: Omit<AuditLogEntry, "userId" | "requestId" | "origin">,
): Promise<void> {
  const userId = (request.user?.sub as string | undefined) ?? null;
  await insertAuditLog(app.db, {
    ...entry,
    userId,
    requestId: request.id,
    origin: "api",
  });
}
