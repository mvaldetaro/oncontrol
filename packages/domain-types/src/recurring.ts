/**
 * Recorrências (RF-017 / RF-018 / RN-012).
 *
 * Materialização de ocorrências futuras a partir de uma {@link RecurringRule}.
 * A geração é idempotente (RNF-010): cada ocorrência carrega uma chave estável
 * (`recurrenceKey`) usada pela persistência como chave de idempotência.
 *
 * Escopo do MVP (Etapa 6): a geração cobre a frequência `MONTHLY` — o cenário
 * das contas mensais (débito automático, boleto) dos critérios de aceite
 * CA-006/CA-007. As demais frequências (`DAILY`, `WEEKLY`, `QUARTERLY`,
 * `YEARLY`) são persistidas pela regra, mas a materialização automática fica
 * para uma etapa futura.
 */

import type { Competence, ISODateString } from "./dates";
import { asISODate, compareDates, daysInMonth, shiftCompetence } from "./dates";
import type { RecurringRule } from "./entities";

/** Ocorrência materializada a partir de uma regra de recorrência. */
export interface RecurringOccurrence {
  /** Chave de idempotência estável (para `MONTHLY`, a competência `YYYY-MM`). */
  recurrenceKey: string;
  competenceDate: Competence;
  dueDate: ISODateString;
}

/**
 * Calcula as ocorrências de uma regra recorrente dentro de uma janela de
 * competências (inclusive). Função pura e determinística: a mesma janela produz
 * exatamente as mesmas ocorrências, o que permite reexecutar a geração sem
 * duplicar lançamentos.
 */
export function computeRecurringOccurrences(
  rule: RecurringRule,
  options: { fromCompetence: Competence; toCompetence: Competence },
): RecurringOccurrence[] {
  if (rule.frequency !== "MONTHLY") {
    return [];
  }
  // A comparação lexicográfica de competências (`YYYY-MM` com zeros) é cronológica.
  if (options.fromCompetence > options.toCompetence) {
    return [];
  }

  const occurrences: RecurringOccurrence[] = [];
  for (
    let competence = options.fromCompetence;
    competence <= options.toCompetence;
    competence = shiftCompetence(competence, 1)
  ) {
    const dueDate = buildDueDate(competence, rule.dueDay);
    // Só materializa ocorrências dentro da vigência [startDate, endDate] da regra.
    if (compareDates(dueDate, rule.startDate) < 0) {
      continue;
    }
    if (rule.endDate !== null && compareDates(dueDate, rule.endDate) > 0) {
      continue;
    }
    occurrences.push({
      recurrenceKey: competence,
      competenceDate: competence,
      dueDate,
    });
  }
  return occurrences;
}

/**
 * Monta a data de vencimento `YYYY-MM-DD` a partir da competência e do dia de
 * vencimento, limitando o dia ao último dia do mês (dias inexistentes).
 */
function buildDueDate(competence: Competence, dueDay: number): ISODateString {
  const [yearStr, monthStr] = competence.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Math.min(dueDay, daysInMonth(year, month));
  return asISODate(`${yearStr}-${monthStr}-${String(day).padStart(2, "0")}`);
}
