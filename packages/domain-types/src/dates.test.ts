import { describe, expect, it } from "vitest";

import { asCompetence, asISODate, competenceOf, shiftCompetence } from "./dates";

describe("datas financeiras", () => {
  it("valida datas ISO", () => {
    expect(asISODate("2026-08-15")).toBe("2026-08-15");
    expect(() => asISODate("2026-02-30")).toThrow();
    expect(() => asISODate("15/08/2026")).toThrow();
  });

  it("valida competência", () => {
    expect(asCompetence("2026-08")).toBe("2026-08");
    expect(() => asCompetence("2026-13")).toThrow();
  });

  it("extrai competência de uma data", () => {
    expect(competenceOf(asISODate("2026-08-15"))).toBe("2026-08");
  });

  it("desloca competência através do ano", () => {
    expect(shiftCompetence(asCompetence("2026-01"), -1)).toBe("2025-12");
    expect(shiftCompetence(asCompetence("2026-12"), 1)).toBe("2027-01");
  });
});
