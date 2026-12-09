/**
 * IDs opacos de domínio.
 *
 * Cada entidade possui um tipo de ID "marcado" (branded), impedindo a troca
 * acidental de um ID de conta por um ID de usuário, por exemplo. A geração usa
 * `crypto.randomUUID()` quando disponível (Node 22 / navegadores modernos).
 */

export type UserId = string & { readonly __brand: "UserId" };
export type AccountId = string & { readonly __brand: "AccountId" };
export type IncomeSourceId = string & { readonly __brand: "IncomeSourceId" };
export type PaymentInstrumentId = string & { readonly __brand: "PaymentInstrumentId" };
export type CreditCardId = string & { readonly __brand: "CreditCardId" };
export type CategoryId = string & { readonly __brand: "CategoryId" };
export type TransactionId = string & { readonly __brand: "TransactionId" };
export type TransferId = string & { readonly __brand: "TransferId" };
export type AllocationRuleId = string & { readonly __brand: "AllocationRuleId" };
export type AllocationId = string & { readonly __brand: "AllocationId" };
export type BudgetId = string & { readonly __brand: "BudgetId" };
export type RecurringRuleId = string & { readonly __brand: "RecurringRuleId" };
export type InstallmentPlanId = string & { readonly __brand: "InstallmentPlanId" };
export type InstallmentLegId = string & { readonly __brand: "InstallmentLegId" };
export type InstallmentId = string & { readonly __brand: "InstallmentId" };
export type CreditCardInvoiceId = string & { readonly __brand: "CreditCardInvoiceId" };
export type GoalId = string & { readonly __brand: "GoalId" };

/** Tipo genérico de ID marcado por um nome de marca. */
export type IdOf<B extends string> = string & { readonly __brand: B };

/** Retorna um UUID v4 usando a implementação nativa quando disponível. */
function randomUuid(): string {
  const cryptoLike = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof cryptoLike?.randomUUID === "function") {
    return cryptoLike.randomUUID();
  }
  // Fallback determinístico o suficiente para IDs opacos em ambientes sem Web Crypto.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Gera um novo ID marcado com a marca informada (ex.: `newId<"UserId">()`). */
export function newId<B extends string>(): IdOf<B> {
  return randomUuid() as IdOf<B>;
}

/** Marca (cast) uma string existente como um ID de domínio. */
export function asId<B extends string>(value: string): IdOf<B> {
  return value as IdOf<B>;
}
