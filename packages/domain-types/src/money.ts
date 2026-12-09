/**
 * Representação monetária de precisão decimal exata.
 *
 * Os valores são armazenados como inteiros de escala fixa (`units`) multiplicados
 * por `10^MONEY_SCALE` (baseline `NUMERIC(19,4)` da ARCHITECTURE), usando `bigint`
 * para evitar qualquer erro de ponto flutuante binário.
 *
 * Regra canônica (RNF-001 / SPEC §3): valores monetários nunca são representados
 * por `number` em cálculos.
 */

import { DomainError } from "./errors";

export type CurrencyCode = "BRL";

export const MONEY_SCALE = 4;
const SCALE_FACTOR = 10n ** BigInt(MONEY_SCALE); // 10000n

export class Money {
  /** Unidades monetárias escaladas por `10^MONEY_SCALE`. */
  readonly units: bigint;
  readonly currency: CurrencyCode;

  private constructor(units: bigint, currency: CurrencyCode) {
    this.units = units;
    this.currency = currency;
  }

  static zero(currency: CurrencyCode = "BRL"): Money {
    return new Money(0n, currency);
  }

  /** Constrói a partir de unidades inteiras já escaladas (uso interno/persistência). */
  static fromUnits(units: bigint, currency: CurrencyCode = "BRL"): Money {
    return new Money(units, currency);
  }

  /**
   * Constrói a partir de uma string decimal canônica (ex.: "1234.56", "100").
   * Rejeita mais de {@link MONEY_SCALE} casas decimais.
   */
  static fromDecimal(value: string, currency: CurrencyCode = "BRL"): Money {
    const normalized = value.trim();
    if (normalized.length === 0) {
      throw new DomainError("MONEY_INVALID", "Valor monetário vazio");
    }
    if (!/^-?\d+(\.\d*)?$/.test(normalized)) {
      throw new DomainError("MONEY_INVALID", `Valor monetário inválido: "${value}"`);
    }
    const negative = normalized.startsWith("-");
    const unsigned = negative ? normalized.slice(1) : normalized;
    const [intStr, fracStr] = unsigned.split(".");
    const frac = fracStr ?? "";
    if (frac.length > MONEY_SCALE) {
      throw new DomainError(
        "MONEY_INVALID",
        `Valor monetário excede ${MONEY_SCALE} casas decimais: "${value}"`,
      );
    }
    const intUnits = BigInt(intStr ?? "0") * SCALE_FACTOR;
    const fracUnits = BigInt(frac.padEnd(MONEY_SCALE, "0") || "0");
    const magnitude = intUnits + fracUnits;
    return new Money(negative ? -magnitude : magnitude, currency);
  }

  /** Soma de vários valores (mesma moeda obrigatória). */
  static sum(values: readonly Money[]): Money {
    if (values.length === 0) {
      return Money.zero();
    }
    const currency = values[0]?.currency ?? "BRL";
    let total = 0n;
    for (const value of values) {
      if (value.currency !== currency) {
        throw new DomainError(
          "MONEY_CURRENCY_MISMATCH",
          `Moedas incompatíveis: ${currency} vs ${value.currency}`,
        );
      }
      total += value.units;
    }
    return new Money(total, currency);
  }

  /** String decimal canônica com escala fixa (ex.: "1234.5600"). */
  toDecimal(): string {
    const sign = this.units < 0n ? "-" : "";
    const abs = this.units < 0n ? -this.units : this.units;
    const intPart = abs / SCALE_FACTOR;
    const fracPart = (abs % SCALE_FACTOR).toString().padStart(MONEY_SCALE, "0");
    return `${sign}${intPart}.${fracPart}`;
  }

  /** Serialização JSON segura (evita expor o `BigInt` interno). */
  toJSON(): string {
    return this.toDecimal();
  }

  /** Representação legível, sem zeros à direita (ex.: "1234.56", "100"). */
  toString(): string {
    return this.toDecimal().replace(/\.?0+$/, "");
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new DomainError(
        "MONEY_CURRENCY_MISMATCH",
        `Moedas incompatíveis: ${this.currency} vs ${other.currency}`,
      );
    }
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.units + other.units, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return new Money(this.units - other.units, this.currency);
  }

  negate(): Money {
    return new Money(-this.units, this.currency);
  }

  abs(): Money {
    return this.units < 0n ? this.negate() : this;
  }

  /** Multiplica por um inteiro (não introduz erro de arredondamento). */
  multiply(scalar: bigint): Money {
    return new Money(this.units * scalar, this.currency);
  }

  /**
   * Percentual do valor. O parâmetro é interpretado como um número percentual
   * decimal em que `"10"` representa 10% (não `0.10`).
   *
   * Ex.: `Money.fromDecimal("6000").percentOf(Money.fromDecimal("10"))` = `600`.
   *
   * A divisão é inteira (trunca); a diferença residual deve ser tratada pelo
   * chamador (ex.: compor o "não alocado" no motor de alocações).
   */
  percentOf(percentage: Money): Money {
    this.assertSameCurrency(percentage);
    this.assertNonNegative("percentOf");
    if (percentage.units < 0n) {
      throw new DomainError("MONEY_ALLOCATION", "Percentual não pode ser negativo");
    }
    // percentage.units está em escala 10^MONEY_SCALE (ex.: "10.0000" = 10%).
    // resultado = this * percentage / 100.
    const denominator = 100n * SCALE_FACTOR;
    const amountUnits = (this.units * percentage.units) / denominator;
    return new Money(amountUnits, this.currency);
  }

  isZero(): boolean {
    return this.units === 0n;
  }

  isPositive(): boolean {
    return this.units > 0n;
  }

  isNegative(): boolean {
    return this.units < 0n;
  }

  compareTo(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other);
    if (this.units < other.units) return -1;
    if (this.units > other.units) return 1;
    return 0;
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.units === other.units;
  }

  /**
   * Divide igualmente em `parts` partes inteiras, distribuindo o resto pelas
   * primeiras partes de modo que a soma seja exatamente igual ao valor original.
   * Exige valor não negativo.
   */
  divideInto(parts: number): Money[] {
    if (!Number.isInteger(parts) || parts <= 0) {
      throw new DomainError("MONEY_DIVISION", `Número de partes inválido: ${parts}`);
    }
    this.assertNonNegative("divideInto");
    const n = BigInt(parts);
    const quotient = this.units / n;
    let remainder = this.units % n;
    const result: Money[] = [];
    for (let i = 0; i < parts; i++) {
      let unit = quotient;
      if (remainder > 0n) {
        unit += 1n;
        remainder -= 1n;
      }
      result.push(new Money(unit, this.currency));
    }
    return result;
  }

  /**
   * Alocação proporcional por pesos inteiros. A soma dos resultados é exatamente
   * igual ao valor original (o resto é absorvido pela última parte). Exige valor
   * e pesos não negativos.
   */
  allocate(weights: readonly bigint[]): Money[] {
    if (weights.length === 0) {
      throw new DomainError("MONEY_ALLOCATION", "Alocação exige ao menos um peso");
    }
    this.assertNonNegative("allocate");
    const totalWeight = weights.reduce((acc, w) => acc + w, 0n);
    if (totalWeight === 0n) {
      throw new DomainError("MONEY_ALLOCATION", "Soma dos pesos não pode ser zero");
    }
    let remaining = this.units;
    const result: Money[] = [];
    for (let i = 0; i < weights.length; i++) {
      const weight = weights[i] ?? 0n;
      if (weight < 0n) {
        throw new DomainError("MONEY_ALLOCATION", "Pesos negativos não são aceitos");
      }
      if (i === weights.length - 1) {
        result.push(new Money(remaining, this.currency));
      } else {
        const part = (this.units * weight) / totalWeight;
        remaining -= part;
        result.push(new Money(part, this.currency));
      }
    }
    return result;
  }

  private assertNonNegative(op: string): void {
    if (this.units < 0n) {
      throw new DomainError(
        "MONEY_ALLOCATION",
        `Operação ${op} exige valor não negativo; recebido ${this.toString()}`,
      );
    }
  }
}
