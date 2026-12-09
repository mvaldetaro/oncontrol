/**
 * Motor de alocações de receita (SPEC §RF-013/§RF-014/§RF-015, RN-021..RN-024).
 *
 * Funções puras, sem framework, que determinam se uma regra de alocação se
 * aplica a uma receita e calculam as alocações derivadas (fixa e/ou percentual),
 * o total alocado e o valor não alocado. A sobrealocação (RN-024) é sinalizada
 * pelo campo {@link AllocationComputation.isOverAllocated}.
 */

import type { ISODateString } from "./dates";
import type { AllocationRule } from "./entities";
import { AllocationType } from "./enums";
import type { AllocationTargetType } from "./enums";
import type { AccountId, AllocationRuleId, IncomeSourceId } from "./ids";
import { Money } from "./money";

/** Contexto de uma receita usado para avaliar a aplicabilidade das regras. */
export interface AllocationRuleContext {
  incomeSourceId: IncomeSourceId | null;
  sourceAccountId: AccountId | null;
  date: ISODateString;
}

/**
 * Verifica se uma regra se aplica à receita descrita pelo contexto.
 *
 * Uma regra se aplica quando está ativa, seu escopo de fonte/conta coincide
 * (`null` = qualquer) e a data está dentro do período de validade, se definido.
 */
export function isAllocationRuleApplicable(
  rule: AllocationRule,
  context: AllocationRuleContext,
): boolean {
  if (!rule.isActive) return false;
  if (rule.incomeSourceId !== null && rule.incomeSourceId !== context.incomeSourceId) return false;
  if (rule.sourceAccountId !== null && rule.sourceAccountId !== context.sourceAccountId)
    return false;
  if (rule.startsAt !== null && rule.startsAt > context.date) return false;
  if (rule.endsAt !== null && rule.endsAt < context.date) return false;
  return true;
}

/** Uma alocação derivada de uma regra. */
export interface DerivedAllocation {
  ruleId: AllocationRuleId;
  targetType: AllocationTargetType;
  targetId: string | null;
  amount: Money;
}

export interface AllocationComputation {
  allocations: DerivedAllocation[];
  totalAllocated: Money;
  unallocated: Money;
  isOverAllocated: boolean;
}

/**
 * Calcula as alocações de uma receita a partir das regras aplicáveis.
 *
 * Regras são ordenadas por `priority` (menor primeiro). Regras `FIXED` alocam o
 * valor fixo; regras `PERCENTAGE` alocam o percentual da receita. O valor não
 * alocado é a receita menos o total alocado. Quando o total alocado excede a
 * receita, `unallocated` é negativo e `isOverAllocated` é `true` (RN-024).
 */
export function computeAllocations(income: Money, rules: AllocationRule[]): AllocationComputation {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority);
  const allocations: DerivedAllocation[] = [];
  let totalAllocated = Money.zero(income.currency);

  for (const rule of sorted) {
    const amount =
      rule.allocationType === AllocationType.FIXED
        ? rule.allocationValue
        : income.percentOf(rule.allocationValue);
    // Alocações de valor nulo ou negativo não fazem sentido: são ignoradas.
    if (!amount.isPositive()) {
      continue;
    }
    allocations.push({
      ruleId: rule.id,
      targetType: rule.targetType,
      targetId: rule.targetId,
      amount,
    });
    totalAllocated = totalAllocated.add(amount);
  }

  const unallocated = income.subtract(totalAllocated);
  return {
    allocations,
    totalAllocated,
    unallocated,
    isOverAllocated: unallocated.isNegative(),
  };
}
