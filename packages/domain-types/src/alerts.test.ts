import { describe, expect, it } from "vitest";

import {
  benefitProjectionRunsOut,
  budgetConsumptionSeverity,
  daysUntilBenefitCreditDay,
  isRecurringCostIncrease,
} from "./alerts";
import { asISODate } from "./dates";
import { AlertSeverity } from "./enums";
import { Money } from "./money";

describe("budgetConsumptionSeverity", () => {
  it("retorna null abaixo do limiar de warning (80% padrão)", () => {
    const planned = Money.fromDecimal("100");
    const realized = Money.fromDecimal("79");
    expect(budgetConsumptionSeverity(planned, realized)).toBeNull();
  });

  it("retorna WARNING exatamente no limiar (80%)", () => {
    const planned = Money.fromDecimal("100");
    const realized = Money.fromDecimal("80");
    expect(budgetConsumptionSeverity(planned, realized)).toBe(AlertSeverity.WARNING);
  });

  it("retorna WARNING em 99% (entre warning e critical)", () => {
    const planned = Money.fromDecimal("100");
    const realized = Money.fromDecimal("99");
    expect(budgetConsumptionSeverity(planned, realized)).toBe(AlertSeverity.WARNING);
  });

  it("retorna CRITICAL exatamente no limiar (100%)", () => {
    const planned = Money.fromDecimal("100");
    const realized = Money.fromDecimal("100");
    expect(budgetConsumptionSeverity(planned, realized)).toBe(AlertSeverity.CRITICAL);
  });

  it("retorna CRITICAL acima do limiar (120%)", () => {
    const planned = Money.fromDecimal("100");
    const realized = Money.fromDecimal("120");
    expect(budgetConsumptionSeverity(planned, realized)).toBe(AlertSeverity.CRITICAL);
  });

  it("respeita thresholds customizados (warning=50, critical=90)", () => {
    const planned = Money.fromDecimal("100");
    expect(
      budgetConsumptionSeverity(planned, Money.fromDecimal("49"), {
        warningPercent: 50,
        criticalPercent: 90,
      }),
    ).toBeNull();
    expect(
      budgetConsumptionSeverity(planned, Money.fromDecimal("50"), {
        warningPercent: 50,
        criticalPercent: 90,
      }),
    ).toBe(AlertSeverity.WARNING);
    expect(
      budgetConsumptionSeverity(planned, Money.fromDecimal("90"), {
        warningPercent: 50,
        criticalPercent: 90,
      }),
    ).toBe(AlertSeverity.CRITICAL);
  });

  it("retorna null quando o orçamento planejado é zero (sem base)", () => {
    expect(budgetConsumptionSeverity(Money.zero(), Money.fromDecimal("100"))).toBeNull();
  });
});

describe("benefitProjectionRunsOut", () => {
  it("retorna true quando a projeção diária esgota o saldo antes do próximo crédito", () => {
    // Gastou 100 em 10 dias (10/dia); faltam 20 dias para o crédito.
    // Projeção até o próximo crédito = 200; saldo = 150 → esgota.
    const projection = {
      balance: Money.fromDecimal("150"),
      spentThisMonth: Money.fromDecimal("100"),
      daysElapsedInMonth: 10,
      daysUntilNextCredit: 20,
    };
    expect(benefitProjectionRunsOut(projection)).toBe(true);
  });

  it("retorna false quando a projeção cabe no saldo", () => {
    // 100 em 10 dias = 10/dia; 10 dias até crédito = 100 projetado; saldo 150.
    const projection = {
      balance: Money.fromDecimal("150"),
      spentThisMonth: Money.fromDecimal("100"),
      daysElapsedInMonth: 10,
      daysUntilNextCredit: 10,
    };
    expect(benefitProjectionRunsOut(projection)).toBe(false);
  });

  it("retorna false quando spentThisMonth é zero (sem consumo mensurável)", () => {
    const projection = {
      balance: Money.fromDecimal("150"),
      spentThisMonth: Money.zero(),
      daysElapsedInMonth: 10,
      daysUntilNextCredit: 20,
    };
    expect(benefitProjectionRunsOut(projection)).toBe(false);
  });

  it("retorna false quando daysElapsedInMonth é zero (sem ritmo)", () => {
    const projection = {
      balance: Money.fromDecimal("150"),
      spentThisMonth: Money.fromDecimal("100"),
      daysElapsedInMonth: 0,
      daysUntilNextCredit: 20,
    };
    expect(benefitProjectionRunsOut(projection)).toBe(false);
  });
});

describe("isRecurringCostIncrease", () => {
  it("retorna false abaixo do limiar padrão (20%)", () => {
    expect(isRecurringCostIncrease(Money.fromDecimal("100"), Money.fromDecimal("100"))).toBe(false);
    expect(isRecurringCostIncrease(Money.fromDecimal("119"), Money.fromDecimal("100"))).toBe(false);
  });

  it("retorna false exatamente no limiar (current === previous * 1.20)", () => {
    // 100 * 1.20 = 120 → exatamente no limiar, sem ultrapassar.
    expect(isRecurringCostIncrease(Money.fromDecimal("120"), Money.fromDecimal("100"))).toBe(false);
  });

  it("retorna true acima do limiar", () => {
    expect(isRecurringCostIncrease(Money.fromDecimal("121"), Money.fromDecimal("100"))).toBe(true);
  });

  it("retorna false quando previous é zero (sem base de comparação)", () => {
    expect(isRecurringCostIncrease(Money.fromDecimal("500"), Money.zero())).toBe(false);
  });

  it("respeita thresholdPercent customizado", () => {
    // thresholdPercent = 10 → current > previous * 1.10 dispara
    expect(isRecurringCostIncrease(Money.fromDecimal("110"), Money.fromDecimal("100"), 10)).toBe(
      false,
    );
    expect(isRecurringCostIncrease(Money.fromDecimal("111"), Money.fromDecimal("100"), 10)).toBe(
      true,
    );
    // thresholdPercent = 0 → qualquer current > previous dispara
    expect(isRecurringCostIncrease(Money.fromDecimal("101"), Money.fromDecimal("100"), 0)).toBe(
      true,
    );
  });
});

describe("daysUntilBenefitCreditDay", () => {
  it("conta dias no mesmo mês quando o dia atual é anterior ao dia de crédito", () => {
    // 2026-08-10, creditDay=15 → 5 dias restantes.
    expect(daysUntilBenefitCreditDay(15, asISODate("2026-08-10"))).toBe(5);
  });

  it("conta dias no próximo mês quando o dia atual é igual ou posterior ao dia de crédito", () => {
    // 2026-08-15, creditDay=15 → próximo crédito em 2026-09-15 → 31 dias.
    expect(daysUntilBenefitCreditDay(15, asISODate("2026-08-15"))).toBe(31);
    // 2026-08-20, creditDay=15 → próximo crédito em 2026-09-15 → 26 dias.
    expect(daysUntilBenefitCreditDay(15, asISODate("2026-08-20"))).toBe(26);
  });

  it("faz clamp no último dia do mês quando creditDay > dias do mês", () => {
    // creditDay=31 em abril (30 dias) → alvo = 30. today=2026-04-10 → 20 dias.
    expect(daysUntilBenefitCreditDay(31, asISODate("2026-04-10"))).toBe(20);
    // creditDay=31 em abril, today=2026-04-30 (depois do alvo 30) → próximo crédito em 31 de maio.
    expect(daysUntilBenefitCreditDay(31, asISODate("2026-04-30"))).toBe(31);
  });

  it("lida com virada de ano no próximo mês", () => {
    // 2026-12-20, creditDay=5 → próximo crédito em 2027-01-05 → 16 dias.
    expect(daysUntilBenefitCreditDay(5, asISODate("2026-12-20"))).toBe(16);
  });
});
