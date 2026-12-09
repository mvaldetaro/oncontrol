/**
 * Parcelamentos (RF-021 / RF-022 / RF-023 / RF-025 / RN-014 / RN-015 / RN-016).
 *
 * Um {@link InstallmentPlan} (compromisso econômico consolidado) é financiado por
 * uma ou mais {@link InstallmentLeg} (parte paga por um instrumento). Cada parte
 * gera {@link Installment} (ocorrência individual de pagamento) com competência e
 * vencimento mensais.
 *
 * A geração é pura e determinística (RNF-010): a mesma entrada produz exatamente
 * as mesmas prestações, e a soma das prestações de uma parte é exatamente igual ao
 * valor financiado (o resto da divisão é distribuído pelas primeiras prestações).
 */

import { addMonths, competenceDiff, shiftCompetence } from "./dates";
import type { Competence, ISODateString } from "./dates";
import type { Installment, InstallmentPlan } from "./entities";
import { Money } from "./money";

/** Prestação computada (ainda sem identidade de persistência). */
export interface ComputedInstallment {
  /** Número da prestação dentro da parte (1-based). */
  sequence: number;
  amount: Money;
  competenceDate: Competence;
  dueDate: ISODateString;
}

/**
 * Calcula as prestações de uma parte parcelada (RF-023).
 *
 * O valor financiado é dividido igualmente entre as `installmentCount` prestações,
 * distribuindo o resíduo de centavos pelas primeiras prestações (precisão decimal
 * exata — a soma é sempre igual ao valor financiado). A competência e o vencimento
 * avançam um mês por prestação, atravessando o ano naturalmente (RN-016).
 */
export function computeInstallments(input: {
  financedAmount: Money;
  installmentCount: number;
  firstCompetenceDate: Competence;
  firstDueDate: ISODateString;
}): ComputedInstallment[] {
  if (input.installmentCount <= 0) {
    return [];
  }

  // `divideInto` exige valor não negativo e distribui o resto nas primeiras partes.
  const amounts = input.financedAmount.divideInto(input.installmentCount);

  const installments: ComputedInstallment[] = [];
  for (let index = 0; index < input.installmentCount; index++) {
    const amount = amounts[index];
    if (amount === undefined) {
      continue;
    }
    installments.push({
      sequence: index + 1,
      amount,
      competenceDate: shiftCompetence(input.firstCompetenceDate, index),
      dueDate: addMonths(input.firstDueDate, index),
    });
  }
  return installments;
}

/** Resumo consolidado de um compromisso parcelado (RF-025). */
export interface InstallmentPlanSummary {
  /** Valor total original do compromisso. */
  totalAmount: Money;
  /** Soma das prestações já realizadas (pagas). */
  paidAmount: Money;
  /** Valor ainda não realizado (total − pago). */
  remainingAmount: Money;
  /** Número total de prestações (todas as partes). */
  totalCount: number;
  /** Número de prestações já realizadas. */
  paidCount: number;
  /** Número de prestações restantes (total − realizadas). */
  remainingCount: number;
  /** Data de vencimento da última prestação (término previsto). */
  endDate: ISODateString;
  /** Duração em meses, da primeira à última prestação (SPEC §9.13). */
  durationMonths: number;
  /** Próxima prestação a vencer (ainda não realizada nem cancelada), ou `null`. */
  nextInstallment: Installment | null;
}

/**
 * Resume um compromisso parcelado a partir das suas prestações (RF-025).
 *
 * Regra de reporting (RN-017): o valor total do compromisso **nunca** é somado às
 * prestações — o resumo distingue o valor total comprometido do impacto mensal
 * (representado pelas prestações). `remainingAmount` é derivado de
 * `totalAmount − paidAmount`, e não da soma das prestações restantes.
 */
export function summarizeInstallmentPlan(
  plan: InstallmentPlan,
  installments: Installment[],
): InstallmentPlanSummary {
  const sorted = [...installments].sort((a, b) => {
    if (a.dueDate !== b.dueDate) {
      return a.dueDate < b.dueDate ? -1 : 1;
    }
    return a.sequence - b.sequence;
  });

  let paidAmount = Money.zero();
  let paidCount = 0;
  for (const installment of installments) {
    if (installment.status === "REALIZED") {
      paidAmount = paidAmount.add(installment.amount);
      paidCount += 1;
    }
  }

  const totalCount = installments.length;
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  // A próxima prestação é a primeira (por vencimento e sequência) que ainda não foi
  // realizada nem cancelada.
  const nextInstallment =
    sorted.find(
      (installment) => installment.status !== "REALIZED" && installment.status !== "CANCELLED",
    ) ?? null;

  const endDate = last?.dueDate ?? plan.startDate;
  const durationMonths =
    first !== undefined && last !== undefined
      ? competenceDiff(last.competenceDate, first.competenceDate) + 1
      : 1;

  return {
    totalAmount: plan.totalAmount,
    paidAmount,
    remainingAmount: plan.totalAmount.subtract(paidAmount),
    totalCount,
    paidCount,
    remainingCount: totalCount - paidCount,
    endDate,
    durationMonths,
    nextInstallment,
  };
}
