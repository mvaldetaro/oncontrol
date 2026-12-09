import { describe, expect, it } from "vitest";

import { Money } from "./money";

describe("Money", () => {
  it("constrói a partir de string decimal e mantém escala fixa", () => {
    expect(Money.fromDecimal("1234.56").toDecimal()).toBe("1234.5600");
    expect(Money.fromDecimal("100").toDecimal()).toBe("100.0000");
    expect(Money.fromDecimal("0").toDecimal()).toBe("0.0000");
    expect(Money.fromDecimal("-12.5").toDecimal()).toBe("-12.5000");
  });

  it("rejeita valores com mais de 4 casas decimais", () => {
    expect(() => Money.fromDecimal("1.23456")).toThrow();
    expect(() => Money.fromDecimal("abc")).toThrow();
    expect(() => Money.fromDecimal("1,5")).toThrow();
  });

  it("soma e subtrai sem erro de ponto flutuante", () => {
    const total = Money.fromDecimal("0.1").add(Money.fromDecimal("0.2"));
    expect(total.toDecimal()).toBe("0.3000");
    expect(Money.fromDecimal("10").subtract(Money.fromDecimal("0.01")).toDecimal()).toBe("9.9900");
  });

  it("divide igualmente distribuindo o resto pelas primeiras partes", () => {
    // 100.00 / 3 -> 33.3333, 33.3333, 33.3334
    const parts = Money.fromDecimal("100").divideInto(3);
    expect(parts.map((p) => p.toDecimal())).toEqual(["33.3334", "33.3333", "33.3333"]);
    expect(Money.sum(parts).toDecimal()).toBe("100.0000");
  });

  it("aloca proporcionalmente por pesos mantendo a soma exata", () => {
    // 2400 por pesos 1:1 -> 1200 + 1200
    const parts = Money.fromDecimal("2400").allocate([1n, 1n]);
    expect(parts.map((p) => p.toDecimal())).toEqual(["1200.0000", "1200.0000"]);

    // 100 por pesos 1:2 -> 33.3333 + 66.6667
    const parts2 = Money.fromDecimal("100").allocate([1n, 2n]);
    expect(Money.sum(parts2).toDecimal()).toBe("100.0000");
  });

  it("compara e testa sinais", () => {
    expect(Money.fromDecimal("5").compareTo(Money.fromDecimal("5"))).toBe(0);
    expect(Money.fromDecimal("5").compareTo(Money.fromDecimal("6"))).toBe(-1);
    expect(Money.fromDecimal("6").compareTo(Money.fromDecimal("5"))).toBe(1);
    expect(Money.fromDecimal("-1").isNegative()).toBe(true);
    expect(Money.zero().isZero()).toBe(true);
  });

  it("rejeita operações entre moedas diferentes", () => {
    const brl = Money.fromDecimal("10", "BRL");
    const fake = Money.fromUnits(100n, "USD" as never);
    expect(() => brl.add(fake)).toThrow();
  });

  it("calcula percentual tratando o parâmetro como porcentagem decimal (10 = 10%)", () => {
    expect(Money.fromDecimal("6000").percentOf(Money.fromDecimal("10")).toDecimal()).toBe(
      "600.0000",
    );
    expect(Money.fromDecimal("100").percentOf(Money.fromDecimal("50")).toDecimal()).toBe("50.0000");
    expect(Money.fromDecimal("100").percentOf(Money.fromDecimal("0")).toDecimal()).toBe("0.0000");
  });

  it("trunca o percentual na divisão inteira (sem arredondamento)", () => {
    // 10% de 1.00 -> 0.1000
    expect(Money.fromDecimal("1").percentOf(Money.fromDecimal("10")).toDecimal()).toBe("0.1000");
  });
});
