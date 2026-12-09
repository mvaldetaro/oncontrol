import { describe, expect, it } from "vitest";

import { asISODate } from "./dates";
import { computeInvoiceDates } from "./invoices";

describe("computeInvoiceDates", () => {
  it("compra antes do fechamento fecha no próprio mês", () => {
    const result = computeInvoiceDates({
      closingDay: 10,
      dueDay: 5,
      purchaseDate: asISODate("2026-08-03"),
    });
    expect(result.period).toBe("2026-08");
    expect(result.closingDate).toBe("2026-08-10");
    expect(result.dueDate).toBe("2026-09-05");
  });

  it("compra no dia do fechamento fecha no mês seguinte", () => {
    const result = computeInvoiceDates({
      closingDay: 10,
      dueDay: 5,
      purchaseDate: asISODate("2026-08-10"),
    });
    expect(result.period).toBe("2026-09");
    expect(result.closingDate).toBe("2026-09-10");
    expect(result.dueDate).toBe("2026-10-05");
  });

  it("compra depois do fechamento fecha no mês seguinte", () => {
    const result = computeInvoiceDates({
      closingDay: 10,
      dueDay: 5,
      purchaseDate: asISODate("2026-08-25"),
    });
    expect(result.period).toBe("2026-09");
    expect(result.closingDate).toBe("2026-09-10");
    expect(result.dueDate).toBe("2026-10-05");
  });

  it("atravessa a virada de ano (dezembro fecha em janeiro)", () => {
    const result = computeInvoiceDates({
      closingDay: 20,
      dueDay: 10,
      purchaseDate: asISODate("2026-12-25"),
    });
    expect(result.period).toBe("2027-01");
    expect(result.closingDate).toBe("2027-01-20");
    expect(result.dueDate).toBe("2027-02-10");
  });

  it("limita o dia de fechamento ao último dia do mês (31 em fevereiro)", () => {
    const result = computeInvoiceDates({
      closingDay: 31,
      dueDay: 5,
      purchaseDate: asISODate("2026-02-15"),
    });
    // Dia 15 >= 31? Não: 15 < 31, então fecha no próprio mês (fev), limitado a 28.
    expect(result.closingDate).toBe("2026-02-28");
    expect(result.period).toBe("2026-02");
    expect(result.dueDate).toBe("2026-03-05");
  });

  it("fechamento dia 31 em janeiro empurra para fevereiro (com clamp)", () => {
    const result = computeInvoiceDates({
      closingDay: 31,
      dueDay: 7,
      purchaseDate: asISODate("2026-01-31"),
    });
    // 31 >= 31 → fecha no mês seguinte (fev), limitado a 28.
    expect(result.closingDate).toBe("2026-02-28");
    expect(result.period).toBe("2026-02");
    expect(result.dueDate).toBe("2026-03-07");
  });
});
