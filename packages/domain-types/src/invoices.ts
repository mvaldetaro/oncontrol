/**
 * Regras puras de fatura de cartão de crédito (SPEC §RF-027 / RN-018).
 *
 * A resolução da fatura é uma regra de domínio pura (sem framework) que, a
 * partir dos dias de fechamento/vencimento do cartão e da data da compra,
 * determina a competência, a data de fechamento e a data de vencimento da
 * fatura à qual a compra pertence (RF-027).
 */

import { asISODate, competenceOf, daysInMonth } from "./dates";
import type { Competence, ISODateString } from "./dates";

export interface InvoiceDates {
  /** Competência (YYYY-MM) do mês de fechamento da fatura. */
  period: Competence;
  /** Data de fechamento da fatura. */
  closingDate: ISODateString;
  /** Data de vencimento da fatura. */
  dueDate: ISODateString;
}

/** Constrói uma data `YYYY-MM-DD`, limitando o dia ao último dia do mês. */
function buildDate(year: number, month: number, day: number): ISODateString {
  const clampedDay = Math.min(day, daysInMonth(year, month));
  return asISODate(
    `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(
      clampedDay,
    ).padStart(2, "0")}`,
  );
}

/**
 * Resolve a fatura correspondente a uma compra no cartão (RF-027).
 *
 * Convenção de ciclo adotada (ver DEC-025):
 * - compra em dia estritamente anterior ao `closingDay` fecha no próprio mês;
 * - compra em dia igual ou posterior ao `closingDay` fecha no mês seguinte;
 * - `period` é a competência (YYYY-MM) do mês de fechamento;
 * - `dueDate` é o `dueDay` do mês seguinte ao fechamento.
 *
 * Dias inexistentes no calendário (ex.: fechamento dia 31 em mês de 30 dias)
 * são limitados ao último dia do mês.
 */
export function computeInvoiceDates(input: {
  closingDay: number;
  dueDay: number;
  purchaseDate: ISODateString;
}): InvoiceDates {
  const [yearStr, monthStr, dayStr] = input.purchaseDate.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  // Compra antes do fechamento fecha no mês corrente; no dia do fechamento ou
  // depois, fecha no mês seguinte.
  const closingTotalMonths = year * 12 + (month - 1) + (day < input.closingDay ? 0 : 1);
  const closingYear = Math.floor(closingTotalMonths / 12);
  const closingMonth = closingTotalMonths - closingYear * 12 + 1;

  const closingDate = buildDate(closingYear, closingMonth, input.closingDay);
  const period = competenceOf(closingDate);

  // Vencimento no mês seguinte ao fechamento.
  const dueTotalMonths = closingYear * 12 + (closingMonth - 1) + 1;
  const dueYear = Math.floor(dueTotalMonths / 12);
  const dueMonth = dueTotalMonths - dueYear * 12 + 1;
  const dueDate = buildDate(dueYear, dueMonth, input.dueDay);

  return { period, closingDate, dueDate };
}
