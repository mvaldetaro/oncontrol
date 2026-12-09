import { and, eq, gte, inArray, isNotNull, like, lt, ne, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { Money, asCompetence, asId, shiftCompetence } from "@oncontrol/domain-types";
import type {
  AccountId,
  Competence,
  ISODateString,
  RecurringRuleId,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import {
  accounts,
  allocations,
  creditCardInvoices,
  creditCards,
  paymentInstruments,
  transactions,
} from "../schema";
import { getAccountBalance, getReservedBalance } from "./transactions";

/**
 * Agregações de reporting (read models) sobre o ledger transacional.
 *
 * A fonte de verdade continua sendo o ledger; estes agregados são derivados e
 * reconstruíveis. `view` seleciona a leitura: `competence` filtra por
 * `competenceDate` (visão econômica) e `cash` filtra por `transactionDate`
 * (visão de caixa) — SPEC §RN-018.
 */

export type ReportView = "competence" | "cash";

function sumSql(column: AnyPgColumn) {
  return sql<string>`coalesce(sum(${column}), 0)::text`;
}

/** Limites [inclusive, exclusivo) do mês de uma competência, para filtrar colunas `date`. */
function monthDateRange(period: Competence): { from: ISODateString; to: ISODateString } {
  return {
    from: `${period}-01` as ISODateString,
    to: `${shiftCompetence(period, 1)}-01` as ISODateString,
  };
}

function periodCondition(view: ReportView, period: Competence) {
  if (view === "cash") {
    const { from, to } = monthDateRange(period);
    return and(gte(transactions.transactionDate, from), lt(transactions.transactionDate, to));
  }
  return eq(transactions.competenceDate, period);
}

function toCompetenceMap(
  rows: Array<{ competence: string | null; total: string | null }>,
): Map<Competence, Money> {
  const result = new Map<Competence, Money>();
  for (const row of rows) {
    if (row.competence !== null) {
      result.set(asCompetence(row.competence), Money.fromDecimal(row.total ?? "0"));
    }
  }
  return result;
}

/** Σ Transaction(INCOME, REALIZED) no período (SPEC §9.1). */
export async function sumIncomeRealized(
  db: Db,
  userId: UserId,
  period: Competence,
  view: ReportView,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "INCOME"),
        eq(transactions.status, "REALIZED"),
        periodCondition(view, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ Transaction(INCOME, status != CANCELLED) no período — receita prevista + realizada. */
export async function sumIncomePlanned(
  db: Db,
  userId: UserId,
  period: Competence,
  view: ReportView,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "INCOME"),
        ne(transactions.status, "CANCELLED"),
        periodCondition(view, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ Transaction(EXPENSE, REALIZED) no período — despesas de consumo (SPEC §9.2). */
export async function sumExpensesRealized(
  db: Db,
  userId: UserId,
  period: Competence,
  view: ReportView,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        periodCondition(view, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ Transaction(EXPENSE, status != CANCELLED) no período — despesa prevista + realizada. */
export async function sumExpensesPlanned(
  db: Db,
  userId: UserId,
  period: Competence,
  view: ReportView,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        ne(transactions.status, "CANCELLED"),
        periodCondition(view, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ EXPENSE REALIZED com `isCostOfLiving = true` no período (SPEC §9.3 / RN-010). */
export async function sumCostOfLivingRealized(
  db: Db,
  userId: UserId,
  period: Competence,
  view: ReportView,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        eq(transactions.isCostOfLiving, true),
        periodCondition(view, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ EXPENSE REALIZED com `isEssential = true` no período (SPEC §9.5). */
export async function sumEssentialExpensesRealized(
  db: Db,
  userId: UserId,
  period: Competence,
  view: ReportView,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        eq(transactions.isEssential, true),
        periodCondition(view, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ EXPENSE CONFIRMED no período — débitos automáticos confirmados (RN-019). */
export async function sumExpensesConfirmed(
  db: Db,
  userId: UserId,
  period: Competence,
  view: ReportView,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "CONFIRMED"),
        periodCondition(view, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ ALLOCATION destinadas a metas, reservas e investimentos no período (SPEC §9.6). */
export async function sumAllocatedToGoalsInvestments(
  db: Db,
  userId: UserId,
  period: Competence,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(allocations.amount) })
    .from(allocations)
    .where(
      and(
        eq(allocations.userId, userId),
        eq(allocations.period, period),
        inArray(allocations.targetType, ["GOAL", "INVESTMENT", "RESERVE"]),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ faturas a vencer no mês do período (não pagas/canceladas), por vencimento. */
export async function sumInvoicesDueInPeriod(
  db: Db,
  userId: UserId,
  period: Competence,
): Promise<Money> {
  const { from, to } = monthDateRange(period);
  const rows = await db
    .select({ total: sumSql(creditCardInvoices.totalAmount) })
    .from(creditCardInvoices)
    .innerJoin(creditCards, eq(creditCardInvoices.creditCardId, creditCards.id))
    .where(
      and(
        eq(creditCards.userId, userId),
        gte(creditCardInvoices.dueDate, from),
        lt(creditCardInvoices.dueDate, to),
        ne(creditCardInvoices.status, "PAID"),
        ne(creditCardInvoices.status, "CANCELLED"),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ do saldo livre (saldo atual − reservado) de todas as contas do usuário. */
export async function sumFreeBalanceAcrossAccounts(db: Db, userId: UserId): Promise<Money> {
  const rows = await db.select().from(accounts).where(eq(accounts.userId, userId));
  let total = Money.zero();
  for (const row of rows) {
    const accountId = asId<"AccountId">(row.id);
    const balance = await getAccountBalance(
      db,
      userId,
      accountId,
      Money.fromDecimal(row.initialBalance),
    );
    const reserved = await getReservedBalance(db, userId, accountId);
    total = total.add(balance.subtract(reserved));
  }
  return total;
}

/** Σ receita realizada agrupada por competência no ano (visão anual — RF-038). */
export async function sumIncomeRealizedByMonth(
  db: Db,
  userId: UserId,
  year: string,
): Promise<Map<Competence, Money>> {
  const rows = await db
    .select({ competence: transactions.competenceDate, total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "INCOME"),
        eq(transactions.status, "REALIZED"),
        like(transactions.competenceDate, `${year}-%`),
      ),
    )
    .groupBy(transactions.competenceDate);
  return toCompetenceMap(rows);
}

/** Σ despesa realizada agrupada por competência no ano (visão anual — RF-038). */
export async function sumExpensesRealizedByMonth(
  db: Db,
  userId: UserId,
  year: string,
): Promise<Map<Competence, Money>> {
  const rows = await db
    .select({ competence: transactions.competenceDate, total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        like(transactions.competenceDate, `${year}-%`),
      ),
    )
    .groupBy(transactions.competenceDate);
  return toCompetenceMap(rows);
}

/** Σ custo de vida realizado agrupado por competência no ano (visão anual — RF-038). */
export async function sumCostOfLivingByMonth(
  db: Db,
  userId: UserId,
  year: string,
): Promise<Map<Competence, Money>> {
  const rows = await db
    .select({ competence: transactions.competenceDate, total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        eq(transactions.isCostOfLiving, true),
        like(transactions.competenceDate, `${year}-%`),
      ),
    )
    .groupBy(transactions.competenceDate);
  return toCompetenceMap(rows);
}

/** Σ despesas realizadas agrupadas por tipo de instrumento (RF-040). */
export async function sumExpensesByInstrumentType(
  db: Db,
  userId: UserId,
  period: Competence,
  view: ReportView,
): Promise<Map<string, Money>> {
  const rows = await db
    .select({
      type: paymentInstruments.type,
      total: sumSql(transactions.amount),
    })
    .from(transactions)
    .innerJoin(paymentInstruments, eq(transactions.paymentInstrumentId, paymentInstruments.id))
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        periodCondition(view, period),
      ),
    )
    .groupBy(paymentInstruments.type);

  const result = new Map<string, Money>();
  for (const row of rows) {
    const type = row.type;
    const amount = Money.fromDecimal(row.total ?? "0");
    result.set(type, (result.get(type) ?? Money.zero()).add(amount));
  }
  return result;
}

/** Σ receita realizada creditada em uma conta no período (competência). */
export async function sumIncomeRealizedForAccount(
  db: Db,
  userId: UserId,
  accountId: AccountId,
  period: Competence,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.accountId, accountId),
        eq(transactions.nature, "INCOME"),
        eq(transactions.status, "REALIZED"),
        eq(transactions.competenceDate, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ despesa realizada debitada de uma conta no período (competência). */
export async function sumExpensesRealizedForAccount(
  db: Db,
  userId: UserId,
  accountId: AccountId,
  period: Competence,
): Promise<Money> {
  const rows = await db
    .select({ total: sumSql(transactions.amount) })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.accountId, accountId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        eq(transactions.competenceDate, period),
      ),
    );
  return Money.fromDecimal(rows[0]?.total ?? "0");
}

/** Σ despesas REALIZADAS agrupadas por regra recorrente em um período (competência) — AL-007. */
export async function sumExpensesByRecurringRuleForPeriod(
  db: Db,
  userId: UserId,
  period: Competence,
): Promise<Map<RecurringRuleId, Money>> {
  const rows = await db
    .select({
      recurringRuleId: transactions.recurringRuleId,
      total: sumSql(transactions.amount),
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.userId, userId),
        eq(transactions.nature, "EXPENSE"),
        eq(transactions.status, "REALIZED"),
        eq(transactions.competenceDate, period),
        isNotNull(transactions.recurringRuleId),
      ),
    )
    .groupBy(transactions.recurringRuleId);

  const result = new Map<RecurringRuleId, Money>();
  for (const row of rows) {
    if (row.recurringRuleId !== null) {
      result.set(asId<"RecurringRuleId">(row.recurringRuleId), Money.fromDecimal(row.total));
    }
  }
  return result;
}

/** Contadores de divergência estrutural (canários de integridade) — Etapa 10. */
export interface FinancialDivergences {
  splitDivergences: number;
  installmentDivergences: number;
  invoiceDivergences: number;
}

/**
 * Conta divergências estruturais do ledger (RNF):
 * - splits cuja soma difere do valor da transação;
 * - partes de parcelamento cuja soma de prestações difere do valor financiado;
 * - faturas cujo total difere da soma das transações vinculadas.
 *
 * Estas somas são validadas na escrita e travadas pela suíte financial-invariants;
 * os contadores servem como canário de runtime para dados que tenham divergido
 * por edição manual ou bug. Computados sob demanda (scrape do `/metrics`).
 */
export async function countFinancialDivergences(db: Db): Promise<FinancialDivergences> {
  async function count(query: string): Promise<number> {
    const rows = (await db.execute(sql.raw(query))) as unknown as Array<{ n: number }>;
    return rows[0]?.n ?? 0;
  }

  const [splitDivergences, installmentDivergences, invoiceDivergences] = await Promise.all([
    count(
      "SELECT count(*)::int AS n FROM (SELECT t.id FROM transactions t JOIN transaction_splits s ON s.transaction_id = t.id GROUP BY t.id, t.amount HAVING t.amount <> SUM(s.amount)) d",
    ),
    count(
      "SELECT count(*)::int AS n FROM (SELECT l.id FROM installment_legs l JOIN installments i ON i.installment_leg_id = l.id GROUP BY l.id, l.financed_amount HAVING l.financed_amount <> SUM(i.amount)) d",
    ),
    count(
      "SELECT count(*)::int AS n FROM (SELECT v.id FROM credit_card_invoices v LEFT JOIN transactions t ON t.invoice_id = v.id GROUP BY v.id, v.total_amount HAVING v.total_amount <> COALESCE(SUM(t.amount), 0)) d",
    ),
  ]);

  return { splitDivergences, installmentDivergences, invoiceDivergences };
}
