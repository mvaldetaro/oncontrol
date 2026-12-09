/**
 * Datas financeiras.
 *
 * O domínio distingue explicitamente (SPEC §RNF-005):
 * - data da transação (`transactionDate`);
 * - competência (`competenceDate`);
 * - vencimento (`dueDate`);
 * - liquidação (`settledAt`).
 *
 * Representação canônica: string `YYYY-MM-DD` (tipo marcado `ISODateString`) e
 * competência mensal `YYYY-MM` (tipo marcado `Competence`).
 */

import { DateError } from "./errors";

export type ISODateString = string & { readonly __brand: "ISODateString" };
export type Competence = string & { readonly __brand: "Competence" };
export type DateTimeString = string & { readonly __brand: "DateTimeString" };

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Valida e marca uma data `YYYY-MM-DD`. Lança {@link DateError} se inválida. */
export function asISODate(value: string): ISODateString {
  if (!ISO_DATE_RE.test(value)) {
    throw new DateError(`Data inválida (esperado YYYY-MM-DD): "${value}"`);
  }
  const [, year, month, day] = ISO_DATE_RE.exec(value) ?? [];
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    throw new DateError(`Data inexistente no calendário: "${value}"`);
  }
  return value as ISODateString;
}

/** Converte um `Date` (UTC) em {@link ISODateString}. */
export function toISODate(date: Date): ISODateString {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
    date.getUTCDate(),
  ).padStart(2, "0")}` as ISODateString;
}

/** Converte um `Date` em {@link DateTimeString} (formato ISO 8601 com timezone). */
export function toDateTimeString(date: Date): DateTimeString {
  return date.toISOString() as DateTimeString;
}

/** Data de hoje em UTC como {@link ISODateString}. */
export function todayISODate(): ISODateString {
  return toISODate(new Date());
}

/** Valida e marca uma competência `YYYY-MM`. Lança {@link DateError} se inválida. */
export function asCompetence(value: string): Competence {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new DateError(`Competência inválida (esperado YYYY-MM): "${value}"`);
  }
  return value as Competence;
}

/** Extrai a competência `YYYY-MM` de uma data. */
export function competenceOf(date: ISODateString): Competence {
  return date.slice(0, 7) as Competence;
}

/** Competência atual em UTC. */
export function currentCompetence(): Competence {
  return competenceOf(todayISODate());
}

/**
 * Desloca uma competência em `n` meses (negativo retrocede).
 * Ex.: "2026-01" + 1 = "2026-02"; "2026-01" - 1 = "2025-12".
 */
export function shiftCompetence(competence: Competence, months: number): Competence {
  const [yearStr, monthStr] = competence.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const total = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = total - targetYear * 12 + 1;
  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(2, "0")}` as Competence;
}

/** Soma `n` meses a uma data, mantendo o dia (limitado ao último dia do mês). */
export function addMonths(date: ISODateString, months: number): ISODateString {
  const [yearStr, monthStr, dayStr] = date.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const total = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(total / 12);
  const targetMonth = total - targetYear * 12 + 1;
  const lastDay = daysInMonth(targetYear, targetMonth);
  const targetDay = Math.min(day, lastDay);
  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}` as ISODateString;
}

/** Número de dias em um mês/ano. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Comparação cronológica de duas datas (`-1 | 0 | 1`). */
export function compareDates(a: ISODateString, b: ISODateString): -1 | 0 | 1 {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Diferença em meses entre duas competências (`a - b`). */
export function competenceDiff(a: Competence, b: Competence): number {
  const aParts = splitCompetence(a);
  const bParts = splitCompetence(b);
  return (aParts.year - bParts.year) * 12 + (aParts.month - bParts.month);
}

function splitCompetence(competence: Competence): { year: number; month: number } {
  const [year, month] = competence.split("-").map(Number);
  return { year: year ?? 0, month: month ?? 0 };
}
