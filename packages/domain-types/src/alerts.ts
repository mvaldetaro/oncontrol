/**
 * Funções puras de avaliação dos alertas operacionais (Etapa 9).
 *
 * Cada alerta é um read-model derivado do ledger: as funções abaixo encapsulam
 * as comparações numéricas (Money/bigint) sem persistir estado, de modo que a
 * rota `GET /alerts` reavalia tudo a cada requisição, sem ciclo de vida próprio
 * (sem acks/resolves). Esta camada não conhece I/O.
 */

import { daysInMonth } from "./dates";
import type { ISODateString } from "./dates";
import { AlertSeverity } from "./enums";
import { Money } from "./money";

/** Limiares padrão para consumo de orçamento (AL-004). */
export interface BudgetThresholds {
  warningPercent: number;
  criticalPercent: number;
}

/** 80% dispara WARNING; 100% (ou mais) dispara CRITICAL. */
export const DEFAULT_BUDGET_THRESHOLDS: BudgetThresholds = {
  warningPercent: 80,
  criticalPercent: 100,
};

/**
 * Severidade do consumo de um orçamento (AL-004).
 *
 * `plannedAmount` é o valor orçado; `realizedAmount` é o realizado no período.
 * Retorna `null` se o consumo ainda não atingiu o `warningPercent` dos
 * `thresholds` (padrão 80%). Acima desse limiar retorna `WARNING`; ao
 * alcançar/exceder `criticalPercent` (padrão 100%) retorna `CRITICAL`.
 *
 * `Money.percentOf` recebe o percentual como `Money` decimal em que `"80"`
 * representa 80% (não `0.80`).
 */
export function budgetConsumptionSeverity(
  plannedAmount: Money,
  realizedAmount: Money,
  thresholds: BudgetThresholds = DEFAULT_BUDGET_THRESHOLDS,
): AlertSeverity | null {
  if (plannedAmount.isZero()) {
    return null;
  }
  const warningThreshold = plannedAmount.percentOf(
    Money.fromDecimal(String(thresholds.warningPercent)),
  );
  const criticalThreshold = plannedAmount.percentOf(
    Money.fromDecimal(String(thresholds.criticalPercent)),
  );
  if (realizedAmount.compareTo(criticalThreshold) >= 0) {
    return AlertSeverity.CRITICAL;
  }
  if (realizedAmount.compareTo(warningThreshold) >= 0) {
    return AlertSeverity.WARNING;
  }
  return null;
}

/** Dados necessários para projetar o consumo de benefício até o próximo crédito (AL-005). */
export interface BenefitProjection {
  /** Saldo atual da conta de benefício. */
  balance: Money;
  /** Despesas já realizadas no mês corrente (vinculadas à conta). */
  spentThisMonth: Money;
  /** Dias transcorridos no mês corrente (1..diasNoMês). */
  daysElapsedInMonth: number;
  /** Dias restantes até o próximo crédito do benefício (≥0). */
  daysUntilNextCredit: number;
}

/**
 * Indica se o ritmo de consumo atual do benefício esgotará o saldo antes do
 * próximo crédito (AL-005).
 *
 * Projeção diária = `spentThisMonth / daysElapsedInMonth`. Projeção até o
 * próximo crédito = projeção diária × `daysUntilNextCredit`. Retorna `true`
 * quando a projeção for estritamente maior que o saldo disponível.
 *
 * Guardas:
 * - `daysElapsedInMonth <= 0` ⇒ impossível estimar ritmo ⇒ `false`.
 * - `spentThisMonth` não positivo ⇒ sem consumo mensurável ⇒ `false`.
 *
 * A projeção é feita em `bigint` sobre as unidades escaladas (`units`) e
 * admite divisão inteira — é uma estimativa, não um valor monetário canônico.
 */
export function benefitProjectionRunsOut(projection: BenefitProjection): boolean {
  if (projection.daysElapsedInMonth <= 0) {
    return false;
  }
  if (!projection.spentThisMonth.isPositive()) {
    return false;
  }
  // Projeção diária inteira (unidades/dia). daysUntilNextCredit e elapsed são
  // contadores puros — não usam Money.
  const dailyUnits = projection.spentThisMonth.units / BigInt(projection.daysElapsedInMonth);
  const projectedUnits = dailyUnits * BigInt(projection.daysUntilNextCredit);
  const projectedBalance = Money.fromUnits(projectedUnits, projection.balance.currency);
  return projectedBalance.compareTo(projection.balance) > 0;
}

/**
 * Detecta aumento de custo recorrente (AL-007).
 *
 * Considera-se "aumento" quando `previous > 0` e `current` excede
 * `previous * (1 + thresholdPercent/100)`. Limiar padrão: 20%.
 * `previous === 0` ⇒ sem base de comparação ⇒ `false`.
 */
export function isRecurringCostIncrease(
  current: Money,
  previous: Money,
  thresholdPercent = 20,
): boolean {
  if (!previous.isPositive()) {
    return false;
  }
  // Multiplicador inteiro (ex.: 120 para thresholdPercent=20). Calculado em
  // bigint sobre as unidades escaladas para preservar precisão.
  const hundredUnits = 100n * 10n ** BigInt(4); // 100 em escala MONEY_SCALE
  const multiplier = hundredUnits + BigInt(thresholdPercent) * 10n ** BigInt(4);
  const thresholdUnits = (previous.units * multiplier) / hundredUnits;
  const threshold = Money.fromUnits(thresholdUnits, previous.currency);
  return current.compareTo(threshold) > 0;
}

/**
 * Dias restantes até a próxima ocorrência do dia de crédito do benefício (AL-005).
 *
 * Regra: se o dia corrente `< creditDay`, o próximo crédito é no mês atual;
 * caso contrário, é no mês seguinte. `creditDay` é clampado ao último dia do
 * mês-alvo para suportar valores como 31 em meses de 30 dias.
 *
 * `today` deve ser uma `ISODateString` válida (`YYYY-MM-DD`).
 *
 * @returns número inteiro ≥ 0.
 */
export function daysUntilBenefitCreditDay(creditDay: number, today: ISODateString): number {
  const [yearStr, monthStr, dayStr] = today.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const currentDay = Number(dayStr);

  const lastDayCurrentMonth = daysInMonth(year, month);
  const targetDayCurrent = Math.min(creditDay, lastDayCurrentMonth);

  let targetYear: number;
  let targetMonth: number;
  let targetDay: number;
  if (currentDay < targetDayCurrent) {
    targetYear = year;
    targetMonth = month;
    targetDay = targetDayCurrent;
  } else {
    if (month === 12) {
      targetYear = year + 1;
      targetMonth = 1;
    } else {
      targetYear = year;
      targetMonth = month + 1;
    }
    const lastDayNextMonth = daysInMonth(targetYear, targetMonth);
    targetDay = Math.min(creditDay, lastDayNextMonth);
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const todayMs = Date.UTC(year, month - 1, currentDay);
  const targetMs = Date.UTC(targetYear, targetMonth - 1, targetDay);
  return Math.round((targetMs - todayMs) / msPerDay);
}
