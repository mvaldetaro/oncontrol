import { describe, expect, it } from "vitest";

import { moneySchema } from "./primitives";
import { createAccountSchema, createExpenseSchema, createIncomeSchema } from "./resources";

describe("contracts de entrada", () => {
  it("valida valores monetários decimais", () => {
    expect(moneySchema.safeParse("1234.56").success).toBe(true);
    expect(moneySchema.safeParse("0").success).toBe(true);
    expect(moneySchema.safeParse("1.23456").success).toBe(false);
    expect(moneySchema.safeParse("abc").success).toBe(false);
  });

  it("valida criação de conta", () => {
    const result = createAccountSchema.safeParse({
      name: "Conta corrente",
      type: "CHECKING",
    });
    expect(result.success).toBe(true);
    expect(result.data?.initialBalance).toBe("0");
  });

  it("rejeita tipo de conta inválido", () => {
    const result = createAccountSchema.safeParse({ name: "X", type: "INVALIDO" });
    expect(result.success).toBe(false);
  });

  it("valida receita com conta de destino", () => {
    const result = createIncomeSchema.safeParse({
      description: "Salário",
      amount: "6000",
      transactionDate: "2026-08-15",
      competenceDate: "2026-08",
      accountId: "00000000-0000-4000-8000-000000000001",
    });
    expect(result.success).toBe(true);
  });

  it("valida despesa com categoria e instrumento", () => {
    const result = createExpenseSchema.safeParse({
      description: "Mercado",
      amount: "180.50",
      transactionDate: "2026-08-15",
      competenceDate: "2026-08",
      categoryId: "00000000-0000-4000-8000-000000000101",
      paymentInstrumentId: "00000000-0000-4000-8000-000000000201",
    });
    expect(result.success).toBe(true);
  });

  it("rejeita despesa sem categoria", () => {
    const result = createExpenseSchema.safeParse({
      description: "Mercado",
      amount: "180.50",
      transactionDate: "2026-08-15",
      competenceDate: "2026-08",
      paymentInstrumentId: "00000000-0000-4000-8000-000000000201",
    });
    expect(result.success).toBe(false);
  });
});
