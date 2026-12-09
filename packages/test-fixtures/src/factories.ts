import {
  type Account,
  type Category,
  type CreditCard,
  type IncomeSource,
  Money,
  type PaymentInstrument,
  type Transaction,
  type Transfer,
  type User,
  asCompetence,
  asISODate,
  newId,
  toDateTimeString,
} from "@oncontrol/domain-types";

/**
 * Factories de dados de teste.
 *
 * Cada factory retorna uma entidade de domínio com valores padrão válidos e
 * permite sobrescrever campos específicos (`overrides`), evitando boilerplate
 * repetitivo nos testes de domínio, integração e contrato.
 */

export function aUser(overrides: Partial<User> = {}): User {
  return {
    id: newId<"UserId">(),
    name: "Usuário de Teste",
    email: "user@example.com",
    createdAt: toDateTimeString(new Date("2026-01-01T00:00:00.000Z")),
    updatedAt: toDateTimeString(new Date("2026-01-01T00:00:00.000Z")),
    ...overrides,
  };
}

export function anAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: newId<"AccountId">(),
    userId: newId<"UserId">(),
    name: "Conta corrente",
    type: "CHECKING",
    institution: null,
    currency: "BRL",
    initialBalance: Money.zero(),
    isRestricted: false,
    isActive: true,
    benefitPayingSource: null,
    benefitCreditDay: null,
    benefitExpiresAt: null,
    createdAt: toDateTimeString(new Date("2026-01-01T00:00:00.000Z")),
    updatedAt: toDateTimeString(new Date("2026-01-01T00:00:00.000Z")),
    ...overrides,
  };
}

export function aCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: newId<"CategoryId">(),
    userId: newId<"UserId">(),
    parentId: null,
    name: "Alimentação",
    type: null,
    isActive: true,
    ...overrides,
  };
}

export function anIncomeSource(overrides: Partial<IncomeSource> = {}): IncomeSource {
  return {
    id: newId<"IncomeSourceId">(),
    userId: newId<"UserId">(),
    name: "Salário",
    type: "SALARY",
    defaultAccountId: null,
    isActive: true,
    ...overrides,
  };
}

export function aPaymentInstrument(overrides: Partial<PaymentInstrument> = {}): PaymentInstrument {
  return {
    id: newId<"PaymentInstrumentId">(),
    userId: newId<"UserId">(),
    name: "Cartão de crédito",
    type: "CREDIT_CARD",
    accountId: null,
    creditCardId: null,
    isActive: true,
    ...overrides,
  };
}

export function aCreditCard(overrides: Partial<CreditCard> = {}): CreditCard {
  return {
    id: newId<"CreditCardId">(),
    userId: newId<"UserId">(),
    name: "Nubank",
    institution: null,
    limitAmount: Money.fromDecimal("5000"),
    closingDay: 1,
    dueDay: 10,
    defaultSettlementAccountId: null,
    isActive: true,
    ...overrides,
  };
}

export function aTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: newId<"TransactionId">(),
    userId: newId<"UserId">(),
    nature: "EXPENSE",
    description: "Despesa de teste",
    amount: Money.fromDecimal("100"),
    transactionDate: asISODate("2026-01-15"),
    competenceDate: asCompetence("2026-01"),
    dueDate: null,
    settledAt: null,
    status: "REALIZED",
    accountId: null,
    incomeSourceId: null,
    paymentInstrumentId: null,
    categoryId: null,
    isEssential: false,
    isCostOfLiving: false,
    isPlanned: false,
    recurringRuleId: null,
    installmentId: null,
    invoiceId: null,
    tags: [],
    notes: null,
    reversalOfId: null,
    createdAt: toDateTimeString(new Date("2026-01-01T00:00:00.000Z")),
    updatedAt: toDateTimeString(new Date("2026-01-01T00:00:00.000Z")),
    ...overrides,
  };
}

export function aTransfer(overrides: Partial<Transfer> = {}): Transfer {
  return {
    id: newId<"TransferId">(),
    userId: newId<"UserId">(),
    fromAccountId: newId<"AccountId">(),
    toAccountId: newId<"AccountId">(),
    amount: Money.fromDecimal("100"),
    feeAmount: Money.zero(),
    date: asISODate("2026-01-15"),
    status: "REALIZED",
    description: null,
    ...overrides,
  };
}
