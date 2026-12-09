import type { Money } from "@oncontrol/domain-types";

/**
 * Percentual de `part` sobre `whole` com 2 casas decimais (ex.: `"75.00"`).
 *
 * Cálculo em `bigint` sobre as unidades escaladas para preservar a precisão
 * decimal exata (RNF-001), sem converter para `number`.
 */
export function percentOfTotal(part: Money, whole: Money): string {
  if (whole.isZero()) {
    return "0.00";
  }
  // (part / whole) * 100, com 2 casas: multiplica por 10000 e divide.
  const basisPoints = (part.units * 10000n) / whole.units;
  const integerPart = basisPoints / 100n;
  const fractionPart = basisPoints % 100n;
  return `${integerPart}.${fractionPart.toString().padStart(2, "0")}`;
}
