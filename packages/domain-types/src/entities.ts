/**
 * Modelo de dados canônico do domínio (SPEC §8).
 *
 * Estas interfaces descrevem a forma pura das entidades, sem dependência de
 * framework, ORM ou banco. Valores monetários usam {@link Money}, datas usam
 * {@link ISODateString} / {@link Competence} e relacionamentos usam IDs marcados.
 */

import type { Competence, DateTimeString, ISODateString } from "./dates";
import type {
  AccountType,
  AllocationTargetType,
  AllocationType,
  AmountMode,
  GoalStatus,
  IncomeSourceType,
  InvoiceStatus,
  PaymentInstrumentType,
  RecurringFrequency,
  RestrictionMode,
  SplitType,
  TransactionNature,
  TransactionStatus,
} from "./enums";
import type {
  AccountId,
  AllocationId,
  AllocationRuleId,
  BudgetId,
  CategoryId,
  CreditCardId,
  CreditCardInvoiceId,
  GoalId,
  IncomeSourceId,
  InstallmentId,
  InstallmentLegId,
  InstallmentPlanId,
  PaymentInstrumentId,
  RecurringRuleId,
  TransactionId,
  TransferId,
  UserId,
} from "./ids";
import type { Money } from "./money";

// ---------------------------------------------------------------------------
// Identidade
// ---------------------------------------------------------------------------

export interface User {
  id: UserId;
  name: string;
  email: string;
  createdAt: DateTimeString;
  updatedAt: DateTimeString;
}

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

export interface Account {
  id: AccountId;
  userId: UserId;
  name: string;
  type: AccountType;
  institution: string | null;
  currency: string;
  initialBalance: Money;
  isRestricted: boolean;
  isActive: boolean;
  benefitPayingSource: string | null;
  benefitCreditDay: number | null;
  benefitExpiresAt: ISODateString | null;
  createdAt: DateTimeString;
  updatedAt: DateTimeString;
}

export interface AccountCategoryRestriction {
  accountId: AccountId;
  categoryId: CategoryId;
  mode: RestrictionMode;
}

// ---------------------------------------------------------------------------
// Receita
// ---------------------------------------------------------------------------

export interface IncomeSource {
  id: IncomeSourceId;
  userId: UserId;
  name: string;
  type: IncomeSourceType;
  defaultAccountId: AccountId | null;
  isActive: boolean;
}

// ---------------------------------------------------------------------------
// Instrumentos de pagamento e cartões
// ---------------------------------------------------------------------------

export interface PaymentInstrument {
  id: PaymentInstrumentId;
  userId: UserId;
  name: string;
  type: PaymentInstrumentType;
  accountId: AccountId | null;
  creditCardId: CreditCardId | null;
  isActive: boolean;
}

export interface CreditCard {
  id: CreditCardId;
  userId: UserId;
  name: string;
  institution: string | null;
  limitAmount: Money;
  closingDay: number;
  dueDay: number;
  defaultSettlementAccountId: AccountId | null;
  isActive: boolean;
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export interface Category {
  id: CategoryId;
  userId: UserId;
  parentId: CategoryId | null;
  name: string;
  type: string | null;
  isActive: boolean;
}

// ---------------------------------------------------------------------------
// Transações e splits
// ---------------------------------------------------------------------------

export interface Transaction {
  id: TransactionId;
  userId: UserId;
  nature: TransactionNature;
  description: string;
  amount: Money;
  transactionDate: ISODateString;
  competenceDate: Competence;
  dueDate: ISODateString | null;
  settledAt: DateTimeString | null;
  status: TransactionStatus;
  accountId: AccountId | null;
  incomeSourceId: IncomeSourceId | null;
  paymentInstrumentId: PaymentInstrumentId | null;
  categoryId: CategoryId | null;
  isEssential: boolean;
  isCostOfLiving: boolean;
  isPlanned: boolean;
  recurringRuleId: RecurringRuleId | null;
  installmentId: InstallmentId | null;
  invoiceId: CreditCardInvoiceId | null;
  tags: string[];
  notes: string | null;
  /** Lançamento original revertido por este estorno (RN-026). */
  reversalOfId: TransactionId | null;
  createdAt: DateTimeString;
  updatedAt: DateTimeString;
}

export interface TransactionSplit {
  id: TransactionId;
  transactionId: TransactionId;
  splitType: SplitType;
  categoryId: CategoryId | null;
  paymentInstrumentId: PaymentInstrumentId | null;
  amount: Money;
}

// ---------------------------------------------------------------------------
// Transferências
// ---------------------------------------------------------------------------

export interface Transfer {
  id: TransferId;
  userId: UserId;
  fromAccountId: AccountId;
  /** Nulo em liquidações de fatura (transferência de saída sem conta de destino). */
  toAccountId: AccountId | null;
  amount: Money;
  feeAmount: Money;
  date: ISODateString;
  status: TransactionStatus;
  description: string | null;
}

// ---------------------------------------------------------------------------
// Alocações e orçamento
// ---------------------------------------------------------------------------

export interface AllocationRule {
  id: AllocationRuleId;
  userId: UserId;
  incomeSourceId: IncomeSourceId | null;
  sourceAccountId: AccountId | null;
  targetType: AllocationTargetType;
  targetId: string | null;
  allocationType: AllocationType;
  allocationValue: Money;
  priority: number;
  startsAt: ISODateString | null;
  endsAt: ISODateString | null;
  isActive: boolean;
}

export interface Allocation {
  id: AllocationId;
  userId: UserId;
  sourceTransactionId: TransactionId | null;
  targetType: AllocationTargetType;
  targetId: string | null;
  amount: Money;
  period: Competence;
  transferId: TransferId | null;
}

export interface Budget {
  id: BudgetId;
  userId: UserId;
  period: Competence;
  categoryId: CategoryId;
  plannedAmount: Money;
}

// ---------------------------------------------------------------------------
// Recorrência
// ---------------------------------------------------------------------------

export interface RecurringRule {
  id: RecurringRuleId;
  userId: UserId;
  description: string;
  categoryId: CategoryId | null;
  frequency: RecurringFrequency;
  amountMode: AmountMode;
  expectedAmount: Money;
  startDate: ISODateString;
  endDate: ISODateString | null;
  dueDay: number;
  paymentInstrumentId: PaymentInstrumentId | null;
  isEssential: boolean;
  isCostOfLiving: boolean;
  isActive: boolean;
}

// ---------------------------------------------------------------------------
// Parcelamentos
// ---------------------------------------------------------------------------

export interface InstallmentPlan {
  id: InstallmentPlanId;
  userId: UserId;
  description: string;
  categoryId: CategoryId | null;
  totalAmount: Money;
  purchaseDate: ISODateString;
  startDate: ISODateString;
  isEssential: boolean;
  isCostOfLiving: boolean;
  status: TransactionStatus;
}

export interface InstallmentLeg {
  id: InstallmentLegId;
  installmentPlanId: InstallmentPlanId;
  paymentInstrumentId: PaymentInstrumentId;
  financedAmount: Money;
  installmentCount: number;
  firstCompetenceDate: Competence;
  firstDueDate: ISODateString;
}

export interface Installment {
  id: InstallmentId;
  installmentLegId: InstallmentLegId;
  sequence: number;
  amount: Money;
  competenceDate: Competence;
  dueDate: ISODateString;
  status: TransactionStatus;
  invoiceId: CreditCardInvoiceId | null;
  transactionId: TransactionId | null;
}

// ---------------------------------------------------------------------------
// Faturas
// ---------------------------------------------------------------------------

export interface CreditCardInvoice {
  id: CreditCardInvoiceId;
  creditCardId: CreditCardId;
  period: Competence;
  closingDate: ISODateString;
  dueDate: ISODateString;
  totalAmount: Money;
  status: InvoiceStatus;
  settledByTransferId: TransferId | null;
}

// ---------------------------------------------------------------------------
// Metas
// ---------------------------------------------------------------------------

export interface Goal {
  id: GoalId;
  userId: UserId;
  name: string;
  targetAmount: Money;
  targetDate: ISODateString | null;
  linkedAccountId: AccountId | null;
  status: GoalStatus;
}
