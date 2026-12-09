import type { FastifyPluginAsync } from "fastify";

import {
  getAccountBalance,
  getReservedBalance,
  listAccountsByUser,
  listInstallmentsByUser,
  sumAllocatedToGoalsInvestments,
  sumCostOfLivingByMonth,
  sumCostOfLivingRealized,
  sumEssentialExpensesRealized,
  sumExpensesByInstrumentType,
  sumExpensesConfirmed,
  sumExpensesPlanned,
  sumExpensesRealized,
  sumExpensesRealizedByMonth,
  sumExpensesRealizedForAccount,
  sumFreeBalanceAcrossAccounts,
  sumIncomePlanned,
  sumIncomeRealized,
  sumIncomeRealizedByMonth,
  sumIncomeRealizedForAccount,
  sumInvoicesDueInPeriod,
} from "@oncontrol/db";
import type { ReportView } from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  asCompetence,
  asId,
  currentCompetence,
} from "@oncontrol/domain-types";
import type { Competence, PaymentInstrumentType } from "@oncontrol/domain-types";

import { percentOfTotal } from "../../shared/money-percent";

/** Agrupa tipos de instrumento nos buckets de meio de pagamento do RF-040. */
const METHOD_BUCKETS: Record<PaymentInstrumentType, string> = {
  CREDIT_CARD: "CREDITO",
  DEBIT: "DEBITO",
  AUTOMATIC_DEBIT: "DEBITO",
  PIX: "PIX",
  BENEFIT_CARD: "BENEFICIO",
  CASH: "DINHEIRO",
  BOLETO: "OUTROS",
};

/**
 * Módulo de reporting (RF-035..RF-041 / SPEC §9 e §10).
 *
 * Produz leituras consolidadas sobre o ledger sem duplicar regras financeiras:
 * o dashboard mensal, a visão anual e os relatórios de compromissos futuros,
 * concentração por meio de pagamento, utilização de benefícios e necessidade de
 * caixa por conta. Suporta as visões `competence` (econômica) e `cash`.
 */
export const reportingModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  function parseView(raw: string | undefined): ReportView {
    return raw === "cash" ? "cash" : "competence";
  }

  function parsePeriod(raw: string | undefined): Competence {
    if (raw === undefined || raw === "") {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "O parâmetro 'period' (YYYY-MM) é obrigatório",
      );
    }
    return asCompetence(raw);
  }

  app.get("/dashboard", async (request) => {
    const start = Date.now();
    const userId = asId<"UserId">(request.user.sub);
    const query = request.query as { period?: string; view?: string };
    const period = parsePeriod(query.period);
    const view = parseView(query.view);

    const [
      incomeRealized,
      incomePlanned,
      consumptionExpenses,
      expensesPlanned,
      costOfLiving,
      essentialExpenses,
      automaticDebits,
      allocatedToGoalsInvestments,
      invoicesDue,
      freeBalance,
    ] = await Promise.all([
      sumIncomeRealized(app.db, userId, period, view),
      sumIncomePlanned(app.db, userId, period, view),
      sumExpensesRealized(app.db, userId, period, view),
      sumExpensesPlanned(app.db, userId, period, view),
      sumCostOfLivingRealized(app.db, userId, period, view),
      sumEssentialExpensesRealized(app.db, userId, period, view),
      sumExpensesConfirmed(app.db, userId, period, view),
      sumAllocatedToGoalsInvestments(app.db, userId, period),
      sumInvoicesDueInPeriod(app.db, userId, period),
      sumFreeBalanceAcrossAccounts(app.db, userId),
    ]);

    const nonEssentialExpenses = consumptionExpenses.subtract(essentialExpenses);
    const projectedSurplus = incomePlanned.subtract(expensesPlanned);
    const realizedSurplus = incomeRealized.subtract(consumptionExpenses);

    app.metrics.observeNamed("dashboard_request_duration_ms", Date.now() - start);

    return {
      period,
      view,
      incomeRealized: incomeRealized.toDecimal(),
      incomePlanned: incomePlanned.toDecimal(),
      consumptionExpenses: consumptionExpenses.toDecimal(),
      costOfLiving: costOfLiving.toDecimal(),
      essentialExpenses: essentialExpenses.toDecimal(),
      nonEssentialExpenses: nonEssentialExpenses.toDecimal(),
      allocatedToGoalsInvestments: allocatedToGoalsInvestments.toDecimal(),
      invoicesDue: invoicesDue.toDecimal(),
      automaticDebits: automaticDebits.toDecimal(),
      freeBalance: freeBalance.toDecimal(),
      projectedSurplus: projectedSurplus.toDecimal(),
      realizedSurplus: realizedSurplus.toDecimal(),
      allocationRate: percentOfTotal(allocatedToGoalsInvestments, incomeRealized),
    };
  });

  app.get("/reports/annual", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const query = request.query as { year?: string };
    if (query.year === undefined || !/^\d{4}$/.test(query.year)) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "O parâmetro 'year' (YYYY) é obrigatório",
      );
    }
    const year = query.year;

    const [incomeByMonth, expenseByMonth, costOfLivingByMonthMap] = await Promise.all([
      sumIncomeRealizedByMonth(app.db, userId, year),
      sumExpensesRealizedByMonth(app.db, userId, year),
      sumCostOfLivingByMonth(app.db, userId, year),
    ]);

    const months = [];
    for (let month = 1; month <= 12; month++) {
      const period = `${year}-${String(month).padStart(2, "0")}` as Competence;
      const income = incomeByMonth.get(period) ?? Money.zero();
      const expenses = expenseByMonth.get(period) ?? Money.zero();
      const costOfLiving = costOfLivingByMonthMap.get(period) ?? Money.zero();
      months.push({
        period,
        incomeRealized: income.toDecimal(),
        consumptionExpenses: expenses.toDecimal(),
        costOfLiving: costOfLiving.toDecimal(),
        realizedSurplus: income.subtract(expenses).toDecimal(),
      });
    }

    return { year, months };
  });

  app.get("/reports/future-commitments", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const query = request.query as { from?: string };
    const fromCompetence =
      query.from === undefined || query.from === ""
        ? currentCompetence()
        : asCompetence(query.from);
    const all = await listInstallmentsByUser(app.db, userId);

    const items = all
      .filter(
        (item) =>
          item.installment.competenceDate >= fromCompetence &&
          (item.installment.status === "PLANNED" || item.installment.status === "CONFIRMED"),
      )
      .map((item) => ({
        id: item.installment.id,
        planId: item.planId,
        planDescription: item.planDescription,
        paymentInstrumentId: item.paymentInstrumentId,
        sequence: item.installment.sequence,
        amount: item.installment.amount.toDecimal(),
        competenceDate: item.installment.competenceDate,
        dueDate: item.installment.dueDate,
        status: item.installment.status,
      }));

    const totalCommitted = Money.sum(items.map((item) => Money.fromDecimal(item.amount)));
    return { totalCommitted: totalCommitted.toDecimal(), items };
  });

  app.get("/reports/payment-methods", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const query = request.query as { period?: string; view?: string };
    const period = parsePeriod(query.period);
    const view = parseView(query.view);

    const byType = await sumExpensesByInstrumentType(app.db, userId, period, view);

    const bucketTotals = new Map<string, Money>();
    for (const [type, amount] of byType) {
      const bucket = METHOD_BUCKETS[type as PaymentInstrumentType] ?? "OUTROS";
      bucketTotals.set(bucket, (bucketTotals.get(bucket) ?? Money.zero()).add(amount));
    }

    const total = Money.sum([...bucketTotals.values()]);
    const breakdown = [...bucketTotals.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([method, amount]) => ({
        method,
        amount: amount.toDecimal(),
        percent: percentOfTotal(amount, total),
      }));

    return { period, view, total: total.toDecimal(), breakdown };
  });

  app.get("/reports/benefits", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const query = request.query as { period?: string };
    const period = parsePeriod(query.period);

    const accounts = await listAccountsByUser(app.db, userId);
    const benefitAccounts = accounts.filter((account) => account.type === "BENEFIT");

    const result = [];
    for (const account of benefitAccounts) {
      const creditReceived = await sumIncomeRealizedForAccount(app.db, userId, account.id, period);
      const spent = await sumExpensesRealizedForAccount(app.db, userId, account.id, period);
      const currentBalance = await getAccountBalance(
        app.db,
        userId,
        account.id,
        account.initialBalance,
      );
      result.push({
        accountId: account.id,
        name: account.name,
        creditReceived: creditReceived.toDecimal(),
        spent: spent.toDecimal(),
        currentBalance: currentBalance.toDecimal(),
        percentUsed: percentOfTotal(spent, creditReceived),
      });
    }

    return { period, accounts: result };
  });

  app.get("/reports/cash-needs", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const accounts = await listAccountsByUser(app.db, userId);

    const result = [];
    for (const account of accounts) {
      const balance = await getAccountBalance(app.db, userId, account.id, account.initialBalance);
      const reserved = await getReservedBalance(app.db, userId, account.id);
      result.push({
        accountId: account.id,
        name: account.name,
        balance: balance.toDecimal(),
        reservedBalance: reserved.toDecimal(),
        freeBalance: balance.subtract(reserved).toDecimal(),
      });
    }

    return { accounts: result };
  });
};
