import { describe, expect, it } from "vitest";

import type { RecurringRule } from "./entities";
import { Money, asCompetence, asISODate, asId } from "./index";
import { computeRecurringOccurrences } from "./recurring";

/** Constrói uma regra recorrente de teste com defaults mensais. */
function makeRule(overrides: Partial<RecurringRule> = {}): RecurringRule {
  return {
    id: asId<"RecurringRuleId">("rule-1"),
    userId: asId<"UserId">("user-1"),
    description: "Internet",
    categoryId: null,
    frequency: "MONTHLY",
    amountMode: "FIXED",
    expectedAmount: Money.fromDecimal("120"),
    startDate: asISODate("2026-01-01"),
    endDate: null,
    dueDay: 20,
    paymentInstrumentId: null,
    isEssential: true,
    isCostOfLiving: true,
    isActive: true,
    ...overrides,
  };
}

describe("computeRecurringOccurrences", () => {
  it("gera uma ocorrência por competência dentro da janela (MONTHLY)", () => {
    const rule = makeRule();
    const occurrences = computeRecurringOccurrences(rule, {
      fromCompetence: asCompetence("2026-08"),
      toCompetence: asCompetence("2026-09"),
    });

    expect(occurrences).toHaveLength(2);
    expect(occurrences[0]).toEqual({
      recurrenceKey: "2026-08",
      competenceDate: "2026-08",
      dueDate: "2026-08-20",
    });
    expect(occurrences[1]).toEqual({
      recurrenceKey: "2026-09",
      competenceDate: "2026-09",
      dueDate: "2026-09-20",
    });
  });

  it("limita o dia de vencimento ao último dia do mês (fevereiro)", () => {
    const rule = makeRule({ dueDay: 31 });
    const occurrences = computeRecurringOccurrences(rule, {
      fromCompetence: asCompetence("2026-02"),
      toCompetence: asCompetence("2026-02"),
    });

    expect(occurrences).toHaveLength(1);
    // 2026 não é bissexto: fevereiro tem 28 dias.
    expect(occurrences[0]?.dueDate).toBe("2026-02-28");
  });

  it("não gera ocorrência com vencimento anterior à data de início", () => {
    const rule = makeRule({ startDate: asISODate("2026-08-25"), dueDay: 20 });
    const occurrences = computeRecurringOccurrences(rule, {
      fromCompetence: asCompetence("2026-08"),
      toCompetence: asCompetence("2026-08"),
    });

    // 2026-08-20 é anterior ao início (2026-08-25), então agosto é pulado.
    expect(occurrences).toHaveLength(0);
  });

  it("respeita a data final (inclusive)", () => {
    const rule = makeRule({ endDate: asISODate("2026-09-20"), dueDay: 20 });
    const occurrences = computeRecurringOccurrences(rule, {
      fromCompetence: asCompetence("2026-09"),
      toCompetence: asCompetence("2026-10"),
    });

    expect(occurrences).toHaveLength(1);
    // Setembro (2026-09-20 <= fim) entra; outubro (2026-10-20 > fim) não.
    expect(occurrences[0]?.competenceDate).toBe("2026-09");
  });

  it("retorna vazio para frequências ainda não suportadas na geração", () => {
    const rule = makeRule({ frequency: "WEEKLY" });
    const occurrences = computeRecurringOccurrences(rule, {
      fromCompetence: asCompetence("2026-08"),
      toCompetence: asCompetence("2026-09"),
    });

    expect(occurrences).toHaveLength(0);
  });

  it("retorna vazio quando a janela é invertida", () => {
    const rule = makeRule();
    const occurrences = computeRecurringOccurrences(rule, {
      fromCompetence: asCompetence("2026-09"),
      toCompetence: asCompetence("2026-08"),
    });

    expect(occurrences).toHaveLength(0);
  });
});
