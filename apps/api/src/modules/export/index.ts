import type { FastifyPluginAsync } from "fastify";

import { transactionFilterSchema } from "@oncontrol/contracts";
import { listSplitsByTransactionIds, listTransactionsByUser } from "@oncontrol/db";
import { InvariantViolationError, asId } from "@oncontrol/domain-types";

import { groupSplitsByTransaction, toTransactionDto } from "../../shared/transaction-dto";
import { buildTransactionFilters } from "../../shared/transaction-filters";

/** Mapa coluna CSV (snake_case) → campo do DTO (camelCase). */
const CSV_COLUMNS: Array<{ header: string; key: keyof ReturnType<typeof toTransactionDto> }> = [
  { header: "id", key: "id" },
  { header: "nature", key: "nature" },
  { header: "description", key: "description" },
  { header: "amount", key: "amount" },
  { header: "transaction_date", key: "transactionDate" },
  { header: "competence_date", key: "competenceDate" },
  { header: "due_date", key: "dueDate" },
  { header: "status", key: "status" },
  { header: "account_id", key: "accountId" },
  { header: "income_source_id", key: "incomeSourceId" },
  { header: "payment_instrument_id", key: "paymentInstrumentId" },
  { header: "category_id", key: "categoryId" },
  { header: "invoice_id", key: "invoiceId" },
  { header: "is_essential", key: "isEssential" },
  { header: "is_cost_of_living", key: "isCostOfLiving" },
  { header: "is_planned", key: "isPlanned" },
  { header: "tags", key: "tags" },
  { header: "notes", key: "notes" },
  { header: "reversal_of_id", key: "reversalOfId" },
];

/** Escapa uma célula CSV (aspas duplas quando contém vírgula, aspas ou quebra de linha). */
function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function toCsv(rows: ReturnType<typeof toTransactionDto>[]): string {
  const lines = [CSV_COLUMNS.map((column) => column.header).join(",")];
  for (const row of rows) {
    const cells = CSV_COLUMNS.map((column) => {
      if (column.key === "tags") {
        return csvCell(row.tags.join("|"));
      }
      const value = row[column.key] ?? "";
      return csvCell(String(value));
    });
    lines.push(cells.join(","));
  }
  return lines.join("\n");
}

/**
 * Módulo de exportação (RF-042 / RNF-007).
 *
 * Exporta as movimentações do usuário em formato aberto (CSV ou JSON),
 * aplicando os mesmos filtros combináveis da listagem (RF-036).
 */
export const exportModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.get("/export/transactions", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const rawQuery = request.query as { format?: string };
    const format = rawQuery.format === "csv" ? "csv" : "json";

    const parsed = transactionFilterSchema.safeParse(request.query);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Filtros inválidos",
        parsed.error.flatten(),
      );
    }

    const filters = buildTransactionFilters({ ...parsed.data, limit: 100000 });
    const transactions = await listTransactionsByUser(app.db, userId, filters);
    const splits = await listSplitsByTransactionIds(
      app.db,
      transactions.map((tx) => tx.id),
    );
    const splitsByTx = groupSplitsByTransaction(splits);
    const dtos = transactions.map((tx) => toTransactionDto(tx, splitsByTx.get(tx.id) ?? []));

    if (format === "csv") {
      reply.header("Content-Type", "text/csv; charset=utf-8");
      reply.header("Content-Disposition", 'attachment; filename="movimentacoes.csv"');
      return toCsv(dtos);
    }

    reply.header("Content-Type", "application/json; charset=utf-8");
    return dtos;
  });
};
