import type { FastifyPluginAsync } from "fastify";

import {
  getAccountBalance,
  getReservedBalance,
  listAccountsByUser,
  listBudgetsByUser,
  listCategoriesByUser,
  listCreditCardsByUser,
  listInstallmentsByUser,
  listInvoicesByCreditCard,
  listRecurringRulesByUser,
  sumAllocatedByPeriod,
  sumExpensesByCategoryForPeriod,
  sumExpensesByRecurringRuleForPeriod,
  sumExpensesRealizedForAccount,
  sumIncomeByPeriod,
} from "@oncontrol/db";
import {
  AlertSeverity,
  AlertType,
  InvariantViolationError,
  Money,
  asCompetence,
  asId,
  benefitProjectionRunsOut,
  budgetConsumptionSeverity,
  competenceDiff,
  currentCompetence,
  daysUntilBenefitCreditDay,
  isRecurringCostIncrease,
  shiftCompetence,
  todayISODate,
} from "@oncontrol/domain-types";
import type { Competence, InstallmentPlanId, Money as MoneyType } from "@oncontrol/domain-types";

import { percentOfTotal } from "../../shared/money-percent";

/** Ordem canônica para ordenação por severidade (CRITICAL primeiro, INFO por último). */
const SEVERITY_ORDER: Record<AlertSeverity, number> = {
  CRITICAL: 0,
  WARNING: 1,
  INFO: 2,
};

/** Estrutura interna do alerta antes de virar DTO de resposta. */
interface AlertDto {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  accountId: string | null;
  creditCardId: string | null;
  categoryId: string | null;
  installmentPlanId: string | null;
  recurringRuleId: string | null;
  period: Competence | null;
  amount: string | null;
  percent: string | null;
}

/**
 * Módulo de alertas operacionais (Etapa 9).
 *
 * Read-model derivado do ledger: `GET /alerts?period=YYYY-MM` reavalia todas as
 * condições a cada requisição, sem persistência própria e sem ciclo de vida
 * (sem acks/resolves). Reaproveita as funções canônicas do repositório de
 * reporting e dos helpers puros de `@oncontrol/domain-types/alerts`.
 */
export const alertsModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  function parsePeriod(raw: string | undefined): Competence {
    if (raw === undefined || raw === "") {
      return currentCompetence();
    }
    try {
      return asCompetence(raw);
    } catch {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "O parâmetro 'period' deve estar no formato YYYY-MM",
      );
    }
  }

  app.get("/alerts", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const query = request.query as { period?: string };
    const period = parsePeriod(query.period);

    const [accounts, cards, budgets, categories, recurringRules, installments] = await Promise.all([
      listAccountsByUser(app.db, userId),
      listCreditCardsByUser(app.db, userId),
      listBudgetsByUser(app.db, userId, { period }),
      listCategoriesByUser(app.db, userId),
      listRecurringRulesByUser(app.db, userId),
      listInstallmentsByUser(app.db, userId),
    ]);

    const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

    const [totalIncome, totalAllocated, expensesByCategory, currentByRule, previousByRule] =
      await Promise.all([
        sumIncomeByPeriod(app.db, userId, period),
        sumAllocatedByPeriod(app.db, userId, period),
        sumExpensesByCategoryForPeriod(app.db, userId, period),
        sumExpensesByRecurringRuleForPeriod(app.db, userId, period),
        sumExpensesByRecurringRuleForPeriod(app.db, userId, shiftCompetence(period, -1)),
      ]);

    const alerts: AlertDto[] = [];

    // AL-001 INSUFFICIENT_BALANCE (CRITICAL) — saldo livre negativo por conta ativa.
    for (const account of accounts) {
      if (!account.isActive) continue;
      const balance = await getAccountBalance(app.db, userId, account.id, account.initialBalance);
      const reserved = await getReservedBalance(app.db, userId, account.id);
      const free = balance.subtract(reserved);
      if (free.isNegative()) {
        const absFree = free.abs();
        alerts.push({
          id: `${AlertType.INSUFFICIENT_BALANCE}:${account.id}`,
          type: AlertType.INSUFFICIENT_BALANCE,
          severity: AlertSeverity.CRITICAL,
          title: "Saldo insuficiente para obrigações",
          message: `A conta "${account.name}" não tem saldo livre para cobrir R$ ${absFree.toString()} em obrigações confirmadas.`,
          accountId: account.id,
          creditCardId: null,
          categoryId: null,
          installmentPlanId: null,
          recurringRuleId: null,
          period: null,
          amount: free.toDecimal(),
          percent: null,
        });
      }
    }

    // AL-002 INVOICE_OVER_LIMIT (WARNING) — total da fatura em aberto > limite do cartão.
    for (const card of cards) {
      if (!card.isActive) continue;
      const invoices = await listInvoicesByCreditCard(app.db, card.id);
      for (const invoice of invoices) {
        if (invoice.status === "PAID" || invoice.status === "CANCELLED") continue;
        if (invoice.totalAmount.compareTo(card.limitAmount) > 0) {
          alerts.push({
            id: `${AlertType.INVOICE_OVER_LIMIT}:${invoice.id}`,
            type: AlertType.INVOICE_OVER_LIMIT,
            severity: AlertSeverity.WARNING,
            title: "Fatura acima do limite do cartão",
            message: `A fatura de "${card.name}" (R$ ${invoice.totalAmount.toString()}) ultrapassa o limite de R$ ${card.limitAmount.toString()}.`,
            accountId: null,
            creditCardId: card.id,
            categoryId: null,
            installmentPlanId: null,
            recurringRuleId: null,
            period: invoice.period,
            amount: invoice.totalAmount.toDecimal(),
            percent: null,
          });
        }
      }
    }

    // AL-003 OVER_ALLOCATION (WARNING) — total alocado > receita no período.
    if (totalAllocated.compareTo(totalIncome) > 0) {
      const over = totalAllocated.subtract(totalIncome);
      alerts.push({
        id: `${AlertType.OVER_ALLOCATION}:${period}`,
        type: AlertType.OVER_ALLOCATION,
        severity: AlertSeverity.WARNING,
        title: "Sobrealocação da receita",
        message: `As alocações de ${period} (R$ ${totalAllocated.toString()}) excedem a receita do período (R$ ${totalIncome.toString()}) em R$ ${over.toString()}.`,
        accountId: null,
        creditCardId: null,
        categoryId: null,
        installmentPlanId: null,
        recurringRuleId: null,
        period,
        amount: over.toDecimal(),
        percent: null,
      });
    }

    // AL-004 BUDGET_THRESHOLD (WARNING | CRITICAL) — consumo ≥ warning% ou ≥ critical%.
    for (const budget of budgets) {
      const realized = expensesByCategory.get(budget.categoryId) ?? Money.zero();
      const severity = budgetConsumptionSeverity(budget.plannedAmount, realized);
      if (severity === null) continue;
      const percent = percentOfTotal(realized, budget.plannedAmount);
      const categoryName = categoryNameById.get(budget.categoryId) ?? "categoria";
      alerts.push({
        id: `${AlertType.BUDGET_THRESHOLD}:${budget.id}`,
        type: AlertType.BUDGET_THRESHOLD,
        severity,
        title: "Orçamento próximo do limite",
        message: `A categoria "${categoryName}" consumiu ${percent}% do orçamento planejado (R$ ${realized.toString()} de R$ ${budget.plannedAmount.toString()}).`,
        accountId: null,
        creditCardId: null,
        categoryId: budget.categoryId,
        installmentPlanId: null,
        recurringRuleId: null,
        period,
        amount: realized.toDecimal(),
        percent,
      });
    }

    // AL-005 BENEFIT_ACCELERATED_SPENDING (WARNING) — projeção diária esgota saldo antes do próximo crédito.
    const today = todayISODate();
    const todayDate = new Date(`${today}T00:00:00Z`);
    const daysElapsed = todayDate.getUTCDate();
    for (const account of accounts) {
      if (account.type !== "BENEFIT") continue;
      if (account.benefitCreditDay === null) continue;
      const balance = await getAccountBalance(app.db, userId, account.id, account.initialBalance);
      const spent = await sumExpensesRealizedForAccount(app.db, userId, account.id, period);
      const daysUntilNext = daysUntilBenefitCreditDay(account.benefitCreditDay, today);
      if (
        benefitProjectionRunsOut({
          balance,
          spentThisMonth: spent,
          daysElapsedInMonth: daysElapsed,
          daysUntilNextCredit: daysUntilNext,
        })
      ) {
        alerts.push({
          id: `${AlertType.BENEFIT_ACCELERATED_SPENDING}:${account.id}`,
          type: AlertType.BENEFIT_ACCELERATED_SPENDING,
          severity: AlertSeverity.WARNING,
          title: "Consumo acelerado do benefício",
          message: `O benefício "${account.name}" projeta saldo negativo antes do próximo crédito (gasto de R$ ${spent.toString()} em ${daysElapsed} dias).`,
          accountId: account.id,
          creditCardId: null,
          categoryId: null,
          installmentPlanId: null,
          recurringRuleId: null,
          period,
          amount: balance.toDecimal(),
          percent: null,
        });
      }
    }

    // AL-006 INSTALLMENT_ENDING (INFO) — última prestação restante ocorre dentro de 2 meses do período.
    const remainingByPlan = new Map<
      InstallmentPlanId,
      { lastCompetence: Competence; lastAmount: MoneyType; lastSequence: number }
    >();
    for (const item of installments) {
      if (item.installment.status !== "PLANNED" && item.installment.status !== "CONFIRMED") {
        continue;
      }
      const current = remainingByPlan.get(item.planId);
      if (current === undefined) {
        remainingByPlan.set(item.planId, {
          lastCompetence: item.installment.competenceDate,
          lastAmount: item.installment.amount,
          lastSequence: item.installment.sequence,
        });
        continue;
      }
      const cmp =
        item.installment.competenceDate > current.lastCompetence
          ? 1
          : item.installment.competenceDate < current.lastCompetence
            ? -1
            : item.installment.sequence - current.lastSequence;
      if (cmp > 0) {
        current.lastCompetence = item.installment.competenceDate;
        current.lastAmount = item.installment.amount;
        current.lastSequence = item.installment.sequence;
      }
    }
    for (const item of installments) {
      const remaining = remainingByPlan.get(item.planId);
      if (remaining === undefined) continue;
      if (competenceDiff(remaining.lastCompetence, period) <= 2) {
        alerts.push({
          id: `${AlertType.INSTALLMENT_ENDING}:${item.planId}`,
          type: AlertType.INSTALLMENT_ENDING,
          severity: AlertSeverity.INFO,
          title: "Prestação terminando",
          message: `O compromisso "${item.planDescription}" termina em ${remaining.lastCompetence}; a última prestação (R$ ${remaining.lastAmount.toString()}) será liberada em breve.`,
          accountId: null,
          creditCardId: null,
          categoryId: null,
          installmentPlanId: item.planId,
          recurringRuleId: null,
          period: remaining.lastCompetence,
          amount: remaining.lastAmount.toDecimal(),
          percent: null,
        });
        // Evita duplicar o mesmo plano — remove após emitir.
        remainingByPlan.delete(item.planId);
      }
    }

    // AL-007 RECURRING_COST_INCREASE (WARNING) — regra VARIABLE ativa com aumento > 20% vs mês anterior.
    for (const rule of recurringRules) {
      if (rule.amountMode !== "VARIABLE") continue;
      if (!rule.isActive) continue;
      const current = currentByRule.get(rule.id) ?? Money.zero();
      const previous = previousByRule.get(rule.id) ?? Money.zero();
      if (!isRecurringCostIncrease(current, previous)) continue;
      const delta = current.subtract(previous);
      const percent = percentOfTotal(delta, previous);
      alerts.push({
        id: `${AlertType.RECURRING_COST_INCREASE}:${rule.id}`,
        type: AlertType.RECURRING_COST_INCREASE,
        severity: AlertSeverity.WARNING,
        title: "Aumento de custo recorrente",
        message: `A despesa recorrente "${rule.description}" subiu de R$ ${previous.toString()} para R$ ${current.toString()} (${percent}%).`,
        accountId: null,
        creditCardId: null,
        categoryId: null,
        installmentPlanId: null,
        recurringRuleId: rule.id,
        period,
        amount: delta.toDecimal(),
        percent,
      });
    }

    // Ordenação canônica: severidade ascendente, depois tipo, depois id (estável).
    alerts.sort((a, b) => {
      const sev = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
      if (sev !== 0) return sev;
      const type = a.type.localeCompare(b.type);
      if (type !== 0) return type;
      return a.id.localeCompare(b.id);
    });

    return { period, alerts };
  });
};
