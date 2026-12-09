import { describe, expect, it } from "vitest";

import type { AccountCategoryRestriction } from "./entities";
import type { CategoryId } from "./ids";
import { asId } from "./ids";
import { isCategoryAllowedByRestrictions } from "./restrictions";

/**
 * Testes da regra de restrição de categoria de conta de benefício (RN-007).
 */

const accountId = asId<"AccountId">("account-1");
const category = (id: string) => asId<"CategoryId">(id);

function restriction(categoryId: CategoryId, mode: "ALLOW" | "DENY"): AccountCategoryRestriction {
  return { accountId, categoryId, mode };
}

describe("isCategoryAllowedByRestrictions (RN-007)", () => {
  it("permite qualquer categoria quando não há restrições", () => {
    expect(isCategoryAllowedByRestrictions([], category("mercado"))).toBe(true);
  });

  it("permite apenas categorias da lista ALLOW (whitelist)", () => {
    const restrictions = [
      restriction(category("mercado"), "ALLOW"),
      restriction(category("feira"), "ALLOW"),
    ];
    expect(isCategoryAllowedByRestrictions(restrictions, category("mercado"))).toBe(true);
    expect(isCategoryAllowedByRestrictions(restrictions, category("feira"))).toBe(true);
    expect(isCategoryAllowedByRestrictions(restrictions, category("lazer"))).toBe(false);
  });

  it("bloqueia categorias da lista DENY (blacklist) e permite as demais", () => {
    const restrictions = [restriction(category("lazer"), "DENY")];
    expect(isCategoryAllowedByRestrictions(restrictions, category("lazer"))).toBe(false);
    expect(isCategoryAllowedByRestrictions(restrictions, category("mercado"))).toBe(true);
  });

  it("DENY prevalece sobre ALLOW quando a mesma categoria aparece nos dois modos", () => {
    const restrictions = [
      restriction(category("mercado"), "ALLOW"),
      restriction(category("mercado"), "DENY"),
    ];
    expect(isCategoryAllowedByRestrictions(restrictions, category("mercado"))).toBe(false);
  });

  it("combina whitelist e blacklist de forma independente", () => {
    const restrictions = [
      restriction(category("mercado"), "ALLOW"),
      restriction(category("feira"), "ALLOW"),
      restriction(category("lazer"), "DENY"),
    ];
    // Dentro da whitelist e fora da blacklist.
    expect(isCategoryAllowedByRestrictions(restrictions, category("mercado"))).toBe(true);
    expect(isCategoryAllowedByRestrictions(restrictions, category("feira"))).toBe(true);
    // Fora da whitelist.
    expect(isCategoryAllowedByRestrictions(restrictions, category("saude"))).toBe(false);
    // Na blacklist (mesmo se também estivesse na whitelist).
    expect(isCategoryAllowedByRestrictions(restrictions, category("lazer"))).toBe(false);
  });
});
