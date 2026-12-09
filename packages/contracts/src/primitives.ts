import { z } from "zod";

import {
  ACCOUNT_TYPES,
  ALERT_SEVERITIES,
  ALERT_TYPES,
  ALLOCATION_TARGET_TYPES,
  AMOUNT_MODES,
  GOAL_STATUSES,
  INCOME_SOURCE_TYPES,
  INVOICE_STATUSES,
  PAYMENT_INSTRUMENT_TYPES,
  RECURRING_FREQUENCIES,
  RESTRICTION_MODES,
  TRANSACTION_NATURES,
  TRANSACTION_STATUSES,
} from "@oncontrol/domain-types";

/** Constrói um `z.enum` a partir de um array de valores de domínio (fonte única). */
function enumOf<T extends string>(values: readonly T[]): z.ZodEnum<[T, ...T[]]> {
  return z.enum(values as [T, ...T[]]);
}

// ---------------------------------------------------------------------------
// Primitivas
// ---------------------------------------------------------------------------

export const uuidSchema = z.string().uuid();
export const moneySchema = z
  .string()
  .regex(/^-?\d{1,15}(\.\d{1,4})?$/, "Valor monetário decimal (até 4 casas)");
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data YYYY-MM-DD");
export const datetimeSchema = z.string().datetime({ offset: true });
export const competenceSchema = z.string().regex(/^\d{4}-\d{2}$/, "Competência YYYY-MM");

// ---------------------------------------------------------------------------
// Enums de domínio
// ---------------------------------------------------------------------------

export const natureSchema = enumOf(TRANSACTION_NATURES);
export const statusSchema = enumOf(TRANSACTION_STATUSES);
export const accountTypeSchema = enumOf(ACCOUNT_TYPES);
export const incomeSourceTypeSchema = enumOf(INCOME_SOURCE_TYPES);
export const paymentInstrumentTypeSchema = enumOf(PAYMENT_INSTRUMENT_TYPES);
export const recurringFrequencySchema = enumOf(RECURRING_FREQUENCIES);
export const amountModeSchema = enumOf(AMOUNT_MODES);
export const allocationTargetTypeSchema = enumOf(ALLOCATION_TARGET_TYPES);
export const invoiceStatusSchema = enumOf(INVOICE_STATUSES);
export const goalStatusSchema = enumOf(GOAL_STATUSES);
export const restrictionModeSchema = enumOf(RESTRICTION_MODES);
export const alertTypeSchema = enumOf(ALERT_TYPES);
export const alertSeveritySchema = enumOf(ALERT_SEVERITIES);
