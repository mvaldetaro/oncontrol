import { desc, eq } from "drizzle-orm";

import { newId } from "@oncontrol/domain-types";

import type { Db } from "../client";
import { auditLogs } from "../schema";

/**
 * Entrada de auditoria (RNF-004).
 *
 * `previousValue` e `newValue` são serializados em JSON antes de serem
 * persistidos nas colunas `text` correspondentes.
 */
export interface AuditLogEntry {
  userId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  previousValue?: unknown;
  newValue?: unknown;
  origin?: string;
  requestId?: string;
}

/** Linha bruta de `audit_logs` retornada por uma consulta. */
export type AuditLogRow = typeof auditLogs.$inferSelect;

/**
 * Insere um registro na trilha de auditoria (RNF-004).
 *
 * Apenas as colunas definidas em `entry` são populadas; `userId`, `origin` e
 * `requestId` aceitam `null`/`undefined`. Valores estruturados são convertidos
 * para JSON antes da inserção.
 */
export async function insertAuditLog(db: Db, entry: AuditLogEntry): Promise<void> {
  await db.insert(auditLogs).values({
    id: newId<"AuditLogId">(),
    userId: entry.userId ?? null,
    entityType: entry.entityType,
    entityId: entry.entityId,
    action: entry.action,
    previousValue: entry.previousValue === undefined ? null : JSON.stringify(entry.previousValue),
    newValue: entry.newValue === undefined ? null : JSON.stringify(entry.newValue),
    origin: entry.origin ?? null,
    requestId: entry.requestId ?? null,
  });
}

/** Lista os registros de auditoria do usuário, do mais recente para o mais antigo. */
export async function listAuditLogsByUser(db: Db, userId: string): Promise<AuditLogRow[]> {
  return db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.userId, userId))
    .orderBy(desc(auditLogs.createdAt));
}
