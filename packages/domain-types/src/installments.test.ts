import { describe, expect, it } from "vitest";

import { asCompetence, asISODate } from "./dates";
import type { Installment, InstallmentPlan } from "./entities";
import { asId } from "./ids";
import { computeInstallments, summarizeInstallmentPlan } from "./installments";
import { Money } from "./money";

/** Monta uma prestação mínima para os testes de resumo. */
function installment(overrides: Partial<Installment> = {}): Installment {
  return {
    id: asId<"InstallmentId">("inst"),
    installmentLegId: asId<"InstallmentLegId">("leg"),
    sequence: 1,
    amount: Money.fromDecimal("100"),
    competenceDate: asCompetence("2026-08"),
    dueDate: asISODate("2026-08-10"),
    status: "PLANNED",
    invoiceId: null,
    transactionId: null,
    ...overrides,
  };
}

function plan(overrides: Partial<InstallmentPlan> = {}): InstallmentPlan {
  return {
    id: asId<"InstallmentPlanId">("plan"),
    userId: asId<"UserId">("user"),
    description: "TV",
    categoryId: null,
    totalAmount: Money.fromDecimal("1200"),
    purchaseDate: asISODate("2026-08-01"),
    startDate: asISODate("2026-08-01"),
    isEssential: false,
    isCostOfLiving: false,
    status: "PLANNED",
    ...overrides,
  };
}

describe("computeInstallments", () => {
  it("divide o valor financiado em N prestações com soma exata", () => {
    const installments = computeInstallments({
      financedAmount: Money.fromDecimal("1200"),
      installmentCount: 12,
      firstCompetenceDate: asCompetence("2026-08"),
      firstDueDate: asISODate("2026-08-10"),
    });

    expect(installments).toHaveLength(12);
    expect(installments[0]?.sequence).toBe(1);
    expect(installments[11]?.sequence).toBe(12);
    // 1200 / 12 = 100 exato em cada prestação.
    expect(installments.every((inst) => inst.amount.equals(Money.fromDecimal("100")))).toBe(true);
    const total = Money.sum(installments.map((inst) => inst.amount));
    expect(total.equals(Money.fromDecimal("1200"))).toBe(true);
  });

  it("distribui o resíduo de centavos pelas primeiras prestações", () => {
    // R$ 100 em 3x não divide exatamente (33.3334 + 33.3333 + 33.3333 = 100).
    const installments = computeInstallments({
      financedAmount: Money.fromDecimal("100"),
      installmentCount: 3,
      firstCompetenceDate: asCompetence("2026-08"),
      firstDueDate: asISODate("2026-08-01"),
    });

    expect(installments).toHaveLength(3);
    expect(installments[0]?.amount.toDecimal()).toBe("33.3334");
    expect(installments[1]?.amount.toDecimal()).toBe("33.3333");
    expect(installments[2]?.amount.toDecimal()).toBe("33.3333");
    const total = Money.sum(installments.map((inst) => inst.amount));
    expect(total.toDecimal()).toBe("100.0000");
  });

  it("avança competência e vencimento atravessando o ano (RN-016)", () => {
    const installments = computeInstallments({
      financedAmount: Money.fromDecimal("600"),
      installmentCount: 3,
      firstCompetenceDate: asCompetence("2026-11"),
      firstDueDate: asISODate("2026-11-15"),
    });

    expect(installments[0]?.competenceDate).toBe("2026-11");
    expect(installments[0]?.dueDate).toBe("2026-11-15");
    expect(installments[1]?.competenceDate).toBe("2026-12");
    expect(installments[1]?.dueDate).toBe("2026-12-15");
    expect(installments[2]?.competenceDate).toBe("2027-01");
    expect(installments[2]?.dueDate).toBe("2027-01-15");
  });

  it("limita o dia de vencimento ao último dia do mês (31 em fevereiro)", () => {
    const installments = computeInstallments({
      financedAmount: Money.fromDecimal("200"),
      installmentCount: 2,
      firstCompetenceDate: asCompetence("2026-01"),
      firstDueDate: asISODate("2026-01-31"),
    });

    expect(installments[1]?.dueDate).toBe("2026-02-28");
  });

  it("retorna lista vazia para contagem não positiva", () => {
    const installments = computeInstallments({
      financedAmount: Money.fromDecimal("100"),
      installmentCount: 0,
      firstCompetenceDate: asCompetence("2026-08"),
      firstDueDate: asISODate("2026-08-01"),
    });
    expect(installments).toHaveLength(0);
  });
});

describe("summarizeInstallmentPlan", () => {
  it("compromisso sem nada pago tem restante igual ao total (CA-009)", () => {
    const p = plan({ totalAmount: Money.fromDecimal("1200") });
    const installments = Array.from({ length: 12 }, (_, index) =>
      installment({
        id: asId<"InstallmentId">(`inst-${index}`),
        sequence: index + 1,
        amount: Money.fromDecimal("100"),
        competenceDate: asCompetence(`2026-${String((index % 12) + 1).padStart(2, "0")}`),
        dueDate: asISODate(`2026-${String((index % 12) + 1).padStart(2, "0")}-10`),
      }),
    );

    const summary = summarizeInstallmentPlan(p, installments);
    expect(summary.totalAmount.toDecimal()).toBe("1200.0000");
    expect(summary.paidAmount.toDecimal()).toBe("0.0000");
    expect(summary.remainingAmount.toDecimal()).toBe("1200.0000");
    expect(summary.totalCount).toBe(12);
    expect(summary.paidCount).toBe(0);
    expect(summary.remainingCount).toBe(12);
    expect(summary.nextInstallment?.sequence).toBe(1);
  });

  it("calcula restante, duração e próxima prestação (RN-017)", () => {
    const p = plan({ totalAmount: Money.fromDecimal("300") });
    const installments = [
      installment({
        id: asId<"InstallmentId">("i1"),
        sequence: 1,
        amount: Money.fromDecimal("100"),
        competenceDate: asCompetence("2026-08"),
        dueDate: asISODate("2026-08-10"),
        status: "REALIZED",
      }),
      installment({
        id: asId<"InstallmentId">("i2"),
        sequence: 2,
        amount: Money.fromDecimal("100"),
        competenceDate: asCompetence("2026-09"),
        dueDate: asISODate("2026-09-10"),
        status: "PLANNED",
      }),
      installment({
        id: asId<"InstallmentId">("i3"),
        sequence: 3,
        amount: Money.fromDecimal("100"),
        competenceDate: asCompetence("2026-10"),
        dueDate: asISODate("2026-10-10"),
        status: "CANCELLED",
      }),
    ];

    const summary = summarizeInstallmentPlan(p, installments);
    expect(summary.paidAmount.toDecimal()).toBe("100.0000");
    expect(summary.remainingAmount.toDecimal()).toBe("200.0000");
    expect(summary.paidCount).toBe(1);
    expect(summary.remainingCount).toBe(2);
    expect(summary.endDate).toBe("2026-10-10");
    expect(summary.durationMonths).toBe(3);
    // A próxima prestação é a sequência 2 (a cancelada é ignorada).
    expect(summary.nextInstallment?.sequence).toBe(2);
  });

  it("sem prestações retorna restante igual ao total e próxima nula", () => {
    const summary = summarizeInstallmentPlan(plan({ totalAmount: Money.fromDecimal("500") }), []);
    expect(summary.remainingAmount.toDecimal()).toBe("500.0000");
    expect(summary.totalCount).toBe(0);
    expect(summary.durationMonths).toBe(1);
    expect(summary.nextInstallment).toBeNull();
  });
});
