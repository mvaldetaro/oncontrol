import { describe, expect, it } from "vitest";

import { computeAllocations, isAllocationRuleApplicable } from "./allocation";
import { asISODate } from "./dates";
import type { AllocationRule } from "./entities";
import { type AllocationTargetType, AllocationType } from "./enums";
import { asId } from "./ids";
import { Money } from "./money";

function aRule(overrides: Partial<AllocationRule> = {}): AllocationRule {
  return {
    id: asId<"AllocationRuleId">("rule-1"),
    userId: asId<"UserId">("user-1"),
    incomeSourceId: null,
    sourceAccountId: null,
    targetType: "RESERVE" as AllocationTargetType,
    targetId: null,
    allocationType: AllocationType.FIXED,
    allocationValue: Money.fromDecimal("100"),
    priority: 0,
    startsAt: null,
    endsAt: null,
    isActive: true,
    ...overrides,
  };
}

describe("isAllocationRuleApplicable", () => {
  const context = {
    incomeSourceId: asId<"IncomeSourceId">("source-1"),
    sourceAccountId: asId<"AccountId">("account-1"),
    date: asISODate("2026-08-15"),
  };

  it("aplica quando não há escopo restritivo", () => {
    expect(isAllocationRuleApplicable(aRule(), context)).toBe(true);
  });

  it("não aplica regra inativa", () => {
    expect(isAllocationRuleApplicable(aRule({ isActive: false }), context)).toBe(false);
  });

  it("aplica por fonte de receita específica", () => {
    const rule = aRule({ incomeSourceId: asId<"IncomeSourceId">("source-1") });
    expect(isAllocationRuleApplicable(rule, context)).toBe(true);
    expect(
      isAllocationRuleApplicable(
        aRule({ incomeSourceId: asId<"IncomeSourceId">("source-2") }),
        context,
      ),
    ).toBe(false);
  });

  it("aplica por conta específica", () => {
    const rule = aRule({ sourceAccountId: asId<"AccountId">("account-1") });
    expect(isAllocationRuleApplicable(rule, context)).toBe(true);
    expect(
      isAllocationRuleApplicable(
        aRule({ sourceAccountId: asId<"AccountId">("account-2") }),
        context,
      ),
    ).toBe(false);
  });

  it("respeita o período de validade", () => {
    expect(isAllocationRuleApplicable(aRule({ startsAt: asISODate("2026-08-01") }), context)).toBe(
      true,
    );
    expect(isAllocationRuleApplicable(aRule({ startsAt: asISODate("2026-09-01") }), context)).toBe(
      false,
    );
    expect(isAllocationRuleApplicable(aRule({ endsAt: asISODate("2026-08-31") }), context)).toBe(
      true,
    );
    expect(isAllocationRuleApplicable(aRule({ endsAt: asISODate("2026-07-31") }), context)).toBe(
      false,
    );
  });
});

describe("computeAllocations", () => {
  it("sem regras aplicáveis deixa tudo não alocado", () => {
    const result = computeAllocations(Money.fromDecimal("6000"), []);
    expect(result.allocations).toHaveLength(0);
    expect(result.totalAllocated.toDecimal()).toBe("0.0000");
    expect(result.unallocated.toDecimal()).toBe("6000.0000");
    expect(result.isOverAllocated).toBe(false);
  });

  it("aloca valor fixo e deixa o restante não alocado", () => {
    const result = computeAllocations(Money.fromDecimal("6000"), [
      aRule({ allocationType: AllocationType.FIXED, allocationValue: Money.fromDecimal("1500") }),
    ]);
    expect(result.allocations).toHaveLength(1);
    expect(result.allocations[0]?.amount.toDecimal()).toBe("1500.0000");
    expect(result.unallocated.toDecimal()).toBe("4500.0000");
    expect(result.isOverAllocated).toBe(false);
  });

  it("aloca percentual da receita (10% = 10)", () => {
    const result = computeAllocations(Money.fromDecimal("6000"), [
      aRule({
        allocationType: AllocationType.PERCENTAGE,
        allocationValue: Money.fromDecimal("10"),
      }),
    ]);
    expect(result.allocations[0]?.amount.toDecimal()).toBe("600.0000");
    expect(result.unallocated.toDecimal()).toBe("5400.0000");
  });

  it("ordena regras por prioridade (menor primeiro)", () => {
    const result = computeAllocations(Money.fromDecimal("100"), [
      aRule({
        id: asId<"AllocationRuleId">("low"),
        priority: 10,
        allocationValue: Money.fromDecimal("10"),
      }),
      aRule({
        id: asId<"AllocationRuleId">("high"),
        priority: 1,
        allocationValue: Money.fromDecimal("20"),
      }),
    ]);
    expect(result.allocations.map((a) => a.ruleId)).toEqual([
      asId<"AllocationRuleId">("high"),
      asId<"AllocationRuleId">("low"),
    ]);
  });

  it("soma múltiplas regras no total alocado", () => {
    const result = computeAllocations(Money.fromDecimal("1000"), [
      aRule({ allocationValue: Money.fromDecimal("200") }),
      aRule({
        allocationType: AllocationType.PERCENTAGE,
        allocationValue: Money.fromDecimal("50"),
      }),
    ]);
    expect(result.totalAllocated.toDecimal()).toBe("700.0000");
    expect(result.unallocated.toDecimal()).toBe("300.0000");
  });

  it("sinaliza sobrealocação quando o total excede a receita", () => {
    const result = computeAllocations(Money.fromDecimal("1000"), [
      aRule({ allocationValue: Money.fromDecimal("1200") }),
    ]);
    expect(result.isOverAllocated).toBe(true);
    expect(result.unallocated.isNegative()).toBe(true);
    expect(result.unallocated.toDecimal()).toBe("-200.0000");
  });
});
