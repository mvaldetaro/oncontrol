import { describe, expect, it } from "vitest";

import { durationToSeconds } from "@oncontrol/config";

/**
 * Conversão do `JWT_EXPIRES_IN` para o `maxAge` do cookie: espelha a gramática
 * do `@lukeed/ms` (parser do `expiresIn` do `fast-jwt`) — número puro é
 * milissegundos, `year` vale 365,25 dias, e durações abaixo de 1s viram
 * `undefined` (cookie sem `maxAge`).
 */
describe("durationToSeconds", () => {
  it("converte as unidades simples", () => {
    expect(durationToSeconds("30s")).toBe(30);
    expect(durationToSeconds("15m")).toBe(900);
    expect(durationToSeconds("1h")).toBe(3600);
    expect(durationToSeconds("7d")).toBe(604_800);
    expect(durationToSeconds("1w")).toBe(604_800);
    expect(durationToSeconds("2 days")).toBe(172_800);
    expect(durationToSeconds("1.5h")).toBe(5400);
    expect(durationToSeconds("1 year")).toBe(31_557_600);
  });

  it("número puro é milissegundos, como no parser do JWT", () => {
    expect(durationToSeconds("900")).toBeUndefined();
    expect(durationToSeconds("3600000")).toBe(3600);
  });

  it("recusa durações inválidas ou abaixo de 1s", () => {
    expect(durationToSeconds("500ms")).toBeUndefined();
    expect(durationToSeconds("1h30m")).toBeUndefined();
    expect(durationToSeconds("logo")).toBeUndefined();
    expect(durationToSeconds("-5m")).toBeUndefined();
    expect(durationToSeconds("")).toBeUndefined();
  });
});
