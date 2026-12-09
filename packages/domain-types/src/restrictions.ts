import type { AccountCategoryRestriction } from "./entities";
import type { CategoryId } from "./ids";

/**
 * Regras de restrição de uso de conta de benefício (SPEC §RN-007).
 *
 * Uma conta de benefício pode restringir as categorias econômicas em que o seu
 * saldo pode ser consumido. Cada restrição possui um `mode`:
 *
 * - `ALLOW` — a categoria é explicitamente permitida (lista de permissão).
 * - `DENY` — a categoria é explicitamente proibida (lista de negação).
 *
 * Decisão de permissão para uma categoria `categoryId`:
 *
 * 1. Se houver ao menos uma entrada `ALLOW`, a categoria deve estar nessa lista
 *    (whitelist). Uma lista `ALLOW` vazia não restringe nada.
 * 2. A categoria nunca pode estar em uma entrada `DENY` (blacklist), que se
 *    sobrepõe à whitelist.
 */

/**
 * Verifica se uma categoria é permitida pelas restrições de uma conta de benefício.
 *
 * @param restrictions restrições configuradas na conta (pode ser vazio).
 * @param categoryId categoria econômica da despesa.
 * @returns `true` se a categoria é permitida; `false` caso contrário.
 */
export function isCategoryAllowedByRestrictions(
  restrictions: readonly AccountCategoryRestriction[],
  categoryId: CategoryId,
): boolean {
  // Separa as restrições em conjuntos de permissão (ALLOW) e negação (DENY).
  const allowSet = new Set<string>();
  const denySet = new Set<string>();
  let hasAllow = false;

  for (const restriction of restrictions) {
    if (restriction.mode === "ALLOW") {
      hasAllow = true;
      allowSet.add(restriction.categoryId);
    } else if (restriction.mode === "DENY") {
      denySet.add(restriction.categoryId);
    }
  }

  // Whitelist ativa: a categoria precisa estar explicitamente permitida.
  if (hasAllow && !allowSet.has(categoryId)) {
    return false;
  }

  // Blacklist sempre prevalece sobre a whitelist.
  if (denySet.has(categoryId)) {
    return false;
  }

  return true;
}
