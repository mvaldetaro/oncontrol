// Cliente HTTP tipado para a API OnControl.
//
// A sessão é mantida em cookie `token` (HttpOnly); toda requisição usa
// `credentials: "include"` para que o navegador envie o cookie junto.

const API_BASE: string = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

/** Erro de requisição com status HTTP e código de domínio preservados. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

let unauthorizedHandler: (() => void) | null = null;

let pendingRequests = 0;

/**
 * Espera as requisições em voo terminarem (com teto de 2s). Usada antes de
 * encerrar a sessão: sem isso, uma resposta tardia poderia re-emitir o cookie
 * renovado depois do logout, ressuscitando a sessão.
 */
async function waitForPendingRequests(): Promise<void> {
  for (let attempt = 0; attempt < 40 && pendingRequests > 0; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/**
 * Registra como reagir a uma sessão expirada (401): o app registra aqui a
 * navegação do router, para o redirect ser uma troca de rota SPA. Sem
 * registrador (antes do router subir), cai em navegação completa.
 */
export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

/** Extrai `{ code, message }` de um corpo de erro desconhecido. */
function parseErrorBody(status: number, data: unknown): ApiRequestError {
  if (typeof data === "object" && data !== null) {
    const code =
      typeof (data as { code?: unknown }).code === "string"
        ? (data as { code: string }).code
        : "UNKNOWN";
    const message =
      typeof (data as { message?: unknown }).message === "string"
        ? (data as { message: string }).message
        : "Erro inesperado";
    return new ApiRequestError(status, code, message);
  }
  return new ApiRequestError(status, "UNKNOWN", "Erro inesperado");
}

/**
 * Sessão expirada (401) fora de login/registro: o cookie deslizante não foi
 * renovado por inatividade e o usuário volta para `/login`. Um 401 de
 * `/auth/login` e `/auth/register` é credencial inválida, não sessão.
 */
function redirectToLoginIfSessionExpired(status: number, path: string): void {
  const isAuthAttempt = path.startsWith("/auth/login") || path.startsWith("/auth/register");
  if (status === 401 && !isAuthAttempt) {
    if (unauthorizedHandler !== null) {
      unauthorizedHandler();
    } else {
      window.location.assign("/login");
    }
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  pendingRequests += 1;
  try {
    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...init,
        credentials: "include",
        headers: {
          ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...init?.headers,
        },
      });
    } catch {
      throw new ApiRequestError(0, "NETWORK", "Não foi possível conectar ao servidor.");
    }

    // 204 No Content (ex.: logout) não possui corpo.
    if (response.status === 204) {
      return undefined as T;
    }

    const data: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const error = parseErrorBody(response.status, data);
      redirectToLoginIfSessionExpired(error.status, path);
      throw error;
    }

    return data as T;
  } finally {
    pendingRequests -= 1;
  }
}

function get<T>(path: string): Promise<T> {
  return request<T>(path);
}

function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function put<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "PUT",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function patch<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "PATCH",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function del<T>(path: string): Promise<T> {
  return request<T>(path, { method: "DELETE" });
}

// ---------------------------------------------------------------------------
// Tipos de domínio
// ---------------------------------------------------------------------------

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export type AccountType = "CHECKING" | "SAVINGS" | "CASH" | "BENEFIT" | "INVESTMENT" | "OTHER";

export type IncomeSourceType =
  | "SALARY"
  | "BENEFIT_FOOD"
  | "BENEFIT_MEAL"
  | "PROCEEDS"
  | "EARNINGS"
  | "FREELANCE"
  | "BONUS"
  | "EXTRA"
  | "OTHER";

export type PaymentInstrumentType =
  | "PIX"
  | "DEBIT"
  | "AUTOMATIC_DEBIT"
  | "CASH"
  | "BOLETO"
  | "CREDIT_CARD"
  | "BENEFIT_CARD";

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  currency: string;
  initialBalance: string;
  isRestricted: boolean;
  isActive: boolean;
  benefitPayingSource: string | null;
  benefitCreditDay: number | null;
  benefitExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IncomeSource {
  id: string;
  name: string;
  type: IncomeSourceType;
  defaultAccountId: string | null;
  isActive: boolean;
}

export interface Category {
  id: string;
  name: string;
  parentId: string | null;
  type: string | null;
  isActive: boolean;
}

export interface PaymentInstrument {
  id: string;
  name: string;
  type: PaymentInstrumentType;
  accountId: string | null;
  creditCardId: string | null;
  isActive: boolean;
}

export interface CreditCard {
  id: string;
  name: string;
  institution: string | null;
  limitAmount: string;
  closingDay: number;
  dueDay: number;
  defaultSettlementAccountId: string | null;
  isActive: boolean;
}

// ---------------------------------------------------------------------------
// Payloads de criação
// ---------------------------------------------------------------------------

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface CreateAccountInput {
  name: string;
  type: AccountType;
  institution?: string;
  initialBalance?: string;
  isRestricted?: boolean;
  benefitPayingSource?: string;
  benefitCreditDay?: number;
  benefitExpiresAt?: string;
}

export interface CreateIncomeSourceInput {
  name: string;
  type: IncomeSourceType;
}

export interface CreateCategoryInput {
  name: string;
  parentId?: string;
}

export interface CreatePaymentInstrumentInput {
  name: string;
  type: PaymentInstrumentType;
  accountId?: string;
  creditCardId?: string;
}

export interface CreateCreditCardInput {
  name: string;
  institution?: string;
  limitAmount: string;
  closingDay: number;
  dueDay: number;
}

// ---------------------------------------------------------------------------
// Constantes de validação
// ---------------------------------------------------------------------------

export const MONEY_PATTERN = /^-?\d{1,15}(\.\d{1,4})?$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// Rótulos (pt-BR) e ordem de exibição dos enums
// ---------------------------------------------------------------------------

export const ACCOUNT_TYPES: AccountType[] = [
  "CHECKING",
  "SAVINGS",
  "CASH",
  "BENEFIT",
  "INVESTMENT",
  "OTHER",
];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  CHECKING: "Conta corrente",
  SAVINGS: "Poupança",
  CASH: "Dinheiro",
  BENEFIT: "Benefício",
  INVESTMENT: "Investimento",
  OTHER: "Outro",
};

export const INCOME_SOURCE_TYPES: IncomeSourceType[] = [
  "SALARY",
  "BENEFIT_FOOD",
  "BENEFIT_MEAL",
  "PROCEEDS",
  "EARNINGS",
  "FREELANCE",
  "BONUS",
  "EXTRA",
  "OTHER",
];

export const INCOME_SOURCE_TYPE_LABELS: Record<IncomeSourceType, string> = {
  SALARY: "Salário",
  BENEFIT_FOOD: "Benefício alimentação",
  BENEFIT_MEAL: "Benefício refeição",
  PROCEEDS: "Proventos",
  EARNINGS: "Rendimentos",
  FREELANCE: "Freelance",
  BONUS: "Bônus",
  EXTRA: "Renda extra",
  OTHER: "Outro",
};

export const PAYMENT_INSTRUMENT_TYPES: PaymentInstrumentType[] = [
  "PIX",
  "DEBIT",
  "AUTOMATIC_DEBIT",
  "CASH",
  "BOLETO",
  "CREDIT_CARD",
  "BENEFIT_CARD",
];

export const PAYMENT_INSTRUMENT_TYPE_LABELS: Record<PaymentInstrumentType, string> = {
  PIX: "Pix",
  DEBIT: "Débito",
  AUTOMATIC_DEBIT: "Débito automático",
  CASH: "Dinheiro",
  BOLETO: "Boleto",
  CREDIT_CARD: "Cartão de crédito",
  BENEFIT_CARD: "Cartão de benefício",
};

// ---------------------------------------------------------------------------
// Identidade
// ---------------------------------------------------------------------------

export function register(input: RegisterInput): Promise<User> {
  return post<User>("/auth/register", input);
}

export function login(input: LoginInput): Promise<User> {
  return post<User>("/auth/login", input);
}

export async function logout(): Promise<void> {
  // Espera as requisições em voo para que nenhuma resposta tardia re-emita o
  // cookie renovado depois da limpeza da sessão.
  await waitForPendingRequests();
  return post<void>("/auth/logout");
}

export function getMe(): Promise<User> {
  return get<User>("/auth/me");
}

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

export function listAccounts(): Promise<Account[]> {
  return get<Account[]>("/accounts");
}

export function createAccount(input: CreateAccountInput): Promise<Account> {
  return post<Account>("/accounts", input);
}

export interface AccountRestriction {
  categoryId: string;
  mode: "ALLOW" | "DENY";
}

export function listAccountRestrictions(id: string): Promise<AccountRestriction[]> {
  return get<AccountRestriction[]>(`/accounts/${id}/restrictions`);
}

export function setAccountRestrictions(
  id: string,
  restrictions: Array<{ categoryId: string; mode: "ALLOW" | "DENY" }>,
): Promise<AccountRestriction[]> {
  return put<AccountRestriction[]>(`/accounts/${id}/restrictions`, restrictions);
}

// ---------------------------------------------------------------------------
// Fontes de receita
// ---------------------------------------------------------------------------

export function listIncomeSources(): Promise<IncomeSource[]> {
  return get<IncomeSource[]>("/income-sources");
}

export function createIncomeSource(input: CreateIncomeSourceInput): Promise<IncomeSource> {
  return post<IncomeSource>("/income-sources", input);
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export function listCategories(): Promise<Category[]> {
  return get<Category[]>("/categories");
}

export function createCategory(input: CreateCategoryInput): Promise<Category> {
  return post<Category>("/categories", input);
}

export function updateCategory(
  id: string,
  input: { name?: string; parentId?: string | null; type?: string | null; isActive?: boolean },
): Promise<Category> {
  return patch<Category>(`/categories/${id}`, input);
}

export function deleteCategory(id: string): Promise<void> {
  return del<void>(`/categories/${id}`);
}

// ---------------------------------------------------------------------------
// Instrumentos de pagamento
// ---------------------------------------------------------------------------

export function listPaymentInstruments(): Promise<PaymentInstrument[]> {
  return get<PaymentInstrument[]>("/payment-instruments");
}

export function createPaymentInstrument(
  input: CreatePaymentInstrumentInput,
): Promise<PaymentInstrument> {
  return post<PaymentInstrument>("/payment-instruments", input);
}

// ---------------------------------------------------------------------------
// Cartões de crédito
// ---------------------------------------------------------------------------

export function listCreditCards(): Promise<CreditCard[]> {
  return get<CreditCard[]>("/credit-cards");
}

export function createCreditCard(input: CreateCreditCardInput): Promise<CreditCard> {
  return post<CreditCard>("/credit-cards", input);
}

export function updateCreditCard(
  id: string,
  input: Partial<CreateCreditCardInput> & { isActive?: boolean },
): Promise<CreditCard> {
  return patch<CreditCard>(`/credit-cards/${id}`, input);
}

export function deleteCreditCard(id: string): Promise<void> {
  return del<void>(`/credit-cards/${id}`);
}

// ---------------------------------------------------------------------------
// Transações (receitas e despesas)
// ---------------------------------------------------------------------------

export type TransactionNature = "INCOME" | "EXPENSE" | "TRANSFER" | "ALLOCATION";
export type TransactionStatus = "PLANNED" | "CONFIRMED" | "REALIZED" | "CANCELLED";

export interface TransactionSplit {
  id: string;
  splitType: "CATEGORY" | "PAYMENT";
  categoryId: string | null;
  paymentInstrumentId: string | null;
  amount: string;
}

export interface Transaction {
  id: string;
  nature: TransactionNature;
  description: string;
  amount: string;
  transactionDate: string;
  competenceDate: string;
  dueDate: string | null;
  settledAt: string | null;
  status: TransactionStatus;
  accountId: string | null;
  incomeSourceId: string | null;
  paymentInstrumentId: string | null;
  categoryId: string | null;
  invoiceId: string | null;
  isEssential: boolean;
  isCostOfLiving: boolean;
  isPlanned: boolean;
  tags: string[];
  notes: string | null;
  reversalOfId: string | null;
  splits: TransactionSplit[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateIncomeInput {
  description: string;
  amount: string;
  transactionDate: string;
  competenceDate: string;
  accountId: string;
  incomeSourceId?: string;
}

export interface CreateExpenseInput {
  description: string;
  amount: string;
  transactionDate: string;
  competenceDate: string;
  categoryId: string;
  paymentInstrumentId: string;
  accountId?: string;
  dueDate?: string;
  isEssential?: boolean;
  isCostOfLiving?: boolean;
  isPlanned?: boolean;
}

export function listTransactions(): Promise<Transaction[]> {
  return get<Transaction[]>("/transactions");
}

export function createIncome(input: CreateIncomeInput): Promise<Transaction> {
  return post<Transaction>("/incomes", input);
}

export function createExpense(input: CreateExpenseInput): Promise<Transaction> {
  return post<Transaction>("/expenses", input);
}

export function reverseExpense(id: string): Promise<Transaction> {
  return post<Transaction>(`/expenses/${id}/reverse`);
}

export interface UpdateTransactionInput {
  description?: string;
  amount?: string;
  transactionDate?: string;
  competenceDate?: string;
  dueDate?: string | null;
  status?: TransactionStatus;
  accountId?: string | null;
  incomeSourceId?: string | null;
  categoryId?: string | null;
  paymentInstrumentId?: string | null;
  isEssential?: boolean;
  isCostOfLiving?: boolean;
  isPlanned?: boolean;
  tags?: string[];
  notes?: string | null;
}

export function updateTransaction(id: string, input: UpdateTransactionInput): Promise<Transaction> {
  return patch<Transaction>(`/transactions/${id}`, input);
}

export function deleteTransaction(id: string): Promise<void> {
  return del<void>(`/transactions/${id}`);
}

// ---------------------------------------------------------------------------
// Transferências
// ---------------------------------------------------------------------------

export interface Transfer {
  id: string;
  fromAccountId: string;
  toAccountId: string | null;
  amount: string;
  feeAmount: string;
  date: string;
  status: TransactionStatus;
  description: string | null;
}

export interface CreateTransferInput {
  fromAccountId: string;
  toAccountId: string;
  amount: string;
  date: string;
  feeAmount?: string;
  description?: string;
}

export function listTransfers(): Promise<Transfer[]> {
  return get<Transfer[]>("/transfers");
}

export function createTransfer(input: CreateTransferInput): Promise<Transfer> {
  return post<Transfer>("/transfers", input);
}

export interface UpdateTransferInput {
  fromAccountId?: string;
  toAccountId?: string | null;
  amount?: string;
  feeAmount?: string;
  date?: string;
  status?: TransactionStatus;
  description?: string | null;
}

export function updateTransfer(id: string, input: UpdateTransferInput): Promise<Transfer> {
  return patch<Transfer>(`/transfers/${id}`, input);
}

export function deleteTransfer(id: string): Promise<void> {
  return del<void>(`/transfers/${id}`);
}

// ---------------------------------------------------------------------------
// Saldo de conta
// ---------------------------------------------------------------------------

export interface AccountBalance {
  accountId: string;
  initialBalance: string;
  balance: string;
  reservedBalance: string;
  freeBalance: string;
  currency: string;
}

export function getAccountBalance(id: string): Promise<AccountBalance> {
  return get<AccountBalance>(`/accounts/${id}/balance`);
}

// ---------------------------------------------------------------------------
// Faturas de cartão de crédito
// ---------------------------------------------------------------------------

export type InvoiceStatus = "OPEN" | "CLOSED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";

export interface Invoice {
  id: string;
  creditCardId: string;
  period: string;
  closingDate: string;
  dueDate: string;
  totalAmount: string;
  status: InvoiceStatus;
  settledByTransferId: string | null;
  transactions: Transaction[];
}

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  OPEN: "Aberta",
  CLOSED: "Fechada",
  PARTIALLY_PAID: "Parcialmente paga",
  PAID: "Paga",
  CANCELLED: "Cancelada",
};

export function listInvoices(creditCardId: string): Promise<Invoice[]> {
  return get<Invoice[]>(`/credit-cards/${creditCardId}/invoices`);
}

export function settleInvoice(
  id: string,
  input: { accountId: string; date: string },
): Promise<Invoice> {
  return post<Invoice>(`/invoices/${id}/settle`, input);
}

// ---------------------------------------------------------------------------
// Alocações
// ---------------------------------------------------------------------------

export type AllocationTargetType =
  | "CATEGORY_BUDGET"
  | "COST_OF_LIVING"
  | "RESERVE"
  | "GOAL"
  | "INVESTMENT"
  | "LEISURE"
  | "UNALLOCATED";

export type AllocationType = "FIXED" | "PERCENTAGE";

export interface AllocationRule {
  id: string;
  incomeSourceId: string | null;
  sourceAccountId: string | null;
  targetType: AllocationTargetType;
  targetId: string | null;
  allocationType: AllocationType;
  allocationValue: string;
  priority: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
}

export interface CreateAllocationRuleInput {
  incomeSourceId?: string;
  sourceAccountId?: string;
  targetType: AllocationTargetType;
  targetId?: string;
  allocationType: AllocationType;
  allocationValue: string;
  priority?: number;
  startsAt?: string;
  endsAt?: string;
}

export interface AllocationsSummary {
  period: string;
  totalIncome: string;
  totalAllocated: string;
  unallocated: string;
  allocatedPercent: string;
  isOverAllocated: boolean;
}

export const ALLOCATION_TARGET_TYPES: AllocationTargetType[] = [
  "CATEGORY_BUDGET",
  "COST_OF_LIVING",
  "RESERVE",
  "GOAL",
  "INVESTMENT",
  "LEISURE",
  "UNALLOCATED",
];

export const ALLOCATION_TARGET_LABELS: Record<AllocationTargetType, string> = {
  CATEGORY_BUDGET: "Orçamento de categoria",
  COST_OF_LIVING: "Custo de vida",
  RESERVE: "Reserva",
  GOAL: "Meta",
  INVESTMENT: "Investimento",
  LEISURE: "Lazer",
  UNALLOCATED: "Não alocado",
};

export function listAllocationRules(): Promise<AllocationRule[]> {
  return get<AllocationRule[]>("/allocation-rules");
}

export function createAllocationRule(input: CreateAllocationRuleInput): Promise<AllocationRule> {
  return post<AllocationRule>("/allocation-rules", input);
}

export function updateAllocationRule(
  id: string,
  input: Partial<CreateAllocationRuleInput> & { isActive?: boolean },
): Promise<AllocationRule> {
  return patch<AllocationRule>(`/allocation-rules/${id}`, input);
}

export function deleteAllocationRule(id: string): Promise<void> {
  return del<void>(`/allocation-rules/${id}`);
}

export function getAllocationsSummary(period: string): Promise<AllocationsSummary> {
  return get<AllocationsSummary>(`/allocations/summary?period=${period}`);
}

// ---------------------------------------------------------------------------
// Orçamento
// ---------------------------------------------------------------------------

export interface Budget {
  id: string;
  period: string;
  categoryId: string;
  plannedAmount: string;
  realizedAmount: string;
  difference: string;
  consumedPercent: string;
}

export interface CreateBudgetInput {
  period: string;
  categoryId: string;
  plannedAmount: string;
}

export function listBudgets(period: string): Promise<Budget[]> {
  return get<Budget[]>(`/budgets?period=${period}`);
}

export function createBudget(input: CreateBudgetInput): Promise<Budget> {
  return post<Budget>("/budgets", input);
}

// ---------------------------------------------------------------------------
// Metas
// ---------------------------------------------------------------------------

export type GoalStatus = "ACTIVE" | "COMPLETED" | "ARCHIVED";

export interface Goal {
  id: string;
  name: string;
  targetAmount: string;
  targetDate: string | null;
  linkedAccountId: string | null;
  status: GoalStatus;
  contributedAmount: string;
  remainingAmount: string;
  progressPercent: string;
}

export interface CreateGoalInput {
  name: string;
  targetAmount: string;
  targetDate?: string;
  linkedAccountId?: string;
}

export interface CreateGoalContributionInput {
  amount: string;
  period: string;
  transferId?: string;
}

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  ACTIVE: "Ativa",
  COMPLETED: "Concluída",
  ARCHIVED: "Arquivada",
};

export function listGoals(): Promise<Goal[]> {
  return get<Goal[]>("/goals");
}

export function createGoal(input: CreateGoalInput): Promise<Goal> {
  return post<Goal>("/goals", input);
}

export function contributeToGoal(id: string, input: CreateGoalContributionInput): Promise<Goal> {
  return post<Goal>(`/goals/${id}/contributions`, input);
}

// ---------------------------------------------------------------------------
// Despesas recorrentes
// ---------------------------------------------------------------------------

export type RecurringFrequency = "DAILY" | "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";

export type AmountMode = "FIXED" | "VARIABLE";

export interface RecurringRule {
  id: string;
  description: string;
  categoryId: string | null;
  frequency: RecurringFrequency;
  amountMode: AmountMode;
  expectedAmount: string;
  startDate: string;
  endDate: string | null;
  dueDay: number;
  paymentInstrumentId: string | null;
  isEssential: boolean;
  isCostOfLiving: boolean;
  isActive: boolean;
}

export interface CreateRecurringRuleInput {
  description: string;
  categoryId?: string;
  frequency: RecurringFrequency;
  amountMode: AmountMode;
  expectedAmount: string;
  startDate: string;
  endDate?: string;
  dueDay: number;
  paymentInstrumentId?: string;
  isEssential?: boolean;
  isCostOfLiving?: boolean;
}

export const RECURRING_FREQUENCIES: RecurringFrequency[] = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
];

export const RECURRING_FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  DAILY: "Diária",
  WEEKLY: "Semanal",
  MONTHLY: "Mensal",
  QUARTERLY: "Trimestral",
  YEARLY: "Anual",
};

export const AMOUNT_MODES: AmountMode[] = ["FIXED", "VARIABLE"];

export const AMOUNT_MODE_LABELS: Record<AmountMode, string> = {
  FIXED: "Fixo",
  VARIABLE: "Variável",
};

export function listRecurringRules(): Promise<RecurringRule[]> {
  return get<RecurringRule[]>("/recurring-rules");
}

export function createRecurringRule(input: CreateRecurringRuleInput): Promise<RecurringRule> {
  return post<RecurringRule>("/recurring-rules", input);
}

export function updateRecurringRule(
  id: string,
  input: Partial<CreateRecurringRuleInput> & { isActive?: boolean },
): Promise<RecurringRule> {
  return patch<RecurringRule>(`/recurring-rules/${id}`, input);
}

export function deleteRecurringRule(id: string): Promise<void> {
  return del<void>(`/recurring-rules/${id}`);
}

// ---------------------------------------------------------------------------
// Parcelamentos (compromissos)
// ---------------------------------------------------------------------------

export interface Installment {
  id: string;
  installmentLegId: string;
  sequence: number;
  amount: string;
  competenceDate: string;
  dueDate: string;
  status: TransactionStatus;
  invoiceId: string | null;
  transactionId: string | null;
}

export interface InstallmentLeg {
  id: string;
  paymentInstrumentId: string;
  financedAmount: string;
  installmentCount: number;
  firstCompetenceDate: string;
  firstDueDate: string;
  installments: Installment[];
}

export interface InstallmentPlanSummary {
  paidAmount: string;
  remainingAmount: string;
  paidCount: number;
  remainingCount: number;
  totalCount: number;
  endDate: string;
  durationMonths: number;
  nextInstallment: Installment | null;
}

export interface InstallmentPlan {
  id: string;
  description: string;
  categoryId: string | null;
  totalAmount: string;
  purchaseDate: string;
  startDate: string;
  isEssential: boolean;
  isCostOfLiving: boolean;
  status: TransactionStatus;
  legs: InstallmentLeg[];
  summary: InstallmentPlanSummary;
}

export interface CreateInstallmentLegInput {
  paymentInstrumentId: string;
  financedAmount: string;
  installmentCount: number;
  firstCompetenceDate: string;
  firstDueDate: string;
}

export interface CreateInstallmentPlanInput {
  description: string;
  categoryId?: string;
  totalAmount: string;
  purchaseDate: string;
  startDate: string;
  isEssential?: boolean;
  isCostOfLiving?: boolean;
  legs: CreateInstallmentLegInput[];
}

export interface InstallmentTimelineItem {
  id: string;
  planId: string;
  planDescription: string;
  installmentLegId: string;
  paymentInstrumentId: string;
  sequence: number;
  amount: string;
  competenceDate: string;
  dueDate: string;
  status: TransactionStatus;
}

export function listInstallmentPlans(): Promise<InstallmentPlan[]> {
  return get<InstallmentPlan[]>("/installment-plans");
}

export function getInstallmentPlan(id: string): Promise<InstallmentPlan> {
  return get<InstallmentPlan>(`/installment-plans/${id}`);
}

export function createInstallmentPlan(input: CreateInstallmentPlanInput): Promise<InstallmentPlan> {
  return post<InstallmentPlan>("/installment-plans", input);
}

export function listInstallments(): Promise<InstallmentTimelineItem[]> {
  return get<InstallmentTimelineItem[]>("/installments");
}

export function deleteInstallmentPlan(id: string): Promise<void> {
  return del<void>(`/installment-plans/${id}`);
}

export function deleteInstallment(id: string): Promise<void> {
  return del<void>(`/installments/${id}`);
}

export const TRANSACTION_STATUS_LABELS: Record<TransactionStatus, string> = {
  PLANNED: "Planejada",
  CONFIRMED: "Confirmada",
  REALIZED: "Realizada",
  CANCELLED: "Cancelada",
};

export const TRANSACTION_NATURE_LABELS: Record<TransactionNature, string> = {
  INCOME: "Receita",
  EXPENSE: "Despesa",
  TRANSFER: "Transferência",
  ALLOCATION: "Alocação",
};

// ---------------------------------------------------------------------------
// Reporting (RF-035..RF-041)
// ---------------------------------------------------------------------------

export type ReportView = "competence" | "cash";

export interface Dashboard {
  period: string;
  view: ReportView;
  incomeRealized: string;
  incomePlanned: string;
  consumptionExpenses: string;
  costOfLiving: string;
  essentialExpenses: string;
  nonEssentialExpenses: string;
  allocatedToGoalsInvestments: string;
  invoicesDue: string;
  automaticDebits: string;
  freeBalance: string;
  projectedSurplus: string;
  realizedSurplus: string;
  allocationRate: string;
}

export interface AnnualReport {
  year: string;
  months: Array<{
    period: string;
    incomeRealized: string;
    consumptionExpenses: string;
    costOfLiving: string;
    realizedSurplus: string;
  }>;
}

export interface FutureCommitment {
  id: string;
  planId: string;
  planDescription: string;
  paymentInstrumentId: string;
  sequence: number;
  amount: string;
  competenceDate: string;
  dueDate: string;
  status: TransactionStatus;
}

export interface FutureCommitments {
  totalCommitted: string;
  items: FutureCommitment[];
}

export interface PaymentMethodBreakdown {
  method: string;
  amount: string;
  percent: string;
}

export interface PaymentMethods {
  period: string;
  view: ReportView;
  total: string;
  breakdown: PaymentMethodBreakdown[];
}

export interface BenefitUsage {
  accountId: string;
  name: string;
  creditReceived: string;
  spent: string;
  currentBalance: string;
  percentUsed: string;
}

export interface BenefitsReport {
  period: string;
  accounts: BenefitUsage[];
}

export interface CashNeed {
  accountId: string;
  name: string;
  balance: string;
  reservedBalance: string;
  freeBalance: string;
}

export interface CashNeeds {
  accounts: CashNeed[];
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CREDITO: "Crédito",
  DEBITO: "Débito",
  PIX: "Pix",
  BENEFICIO: "Benefício",
  DINHEIRO: "Dinheiro",
  OUTROS: "Outros",
};

export function getDashboard(period: string, view?: ReportView): Promise<Dashboard> {
  const viewParam = view !== undefined ? `&view=${view}` : "";
  return get<Dashboard>(`/dashboard?period=${period}${viewParam}`);
}

export function getAnnualReport(year: string): Promise<AnnualReport> {
  return get<AnnualReport>(`/reports/annual?year=${year}`);
}

export function getFutureCommitments(): Promise<FutureCommitments> {
  return get<FutureCommitments>("/reports/future-commitments");
}

export function getPaymentMethods(period: string): Promise<PaymentMethods> {
  return get<PaymentMethods>(`/reports/payment-methods?period=${period}`);
}

export function getBenefitsReport(period: string): Promise<BenefitsReport> {
  return get<BenefitsReport>(`/reports/benefits?period=${period}`);
}

export function getCashNeeds(): Promise<CashNeeds> {
  return get<CashNeeds>("/reports/cash-needs");
}

/** Baixa a exportação CSV das movimentações (RNF-007/RF-042). */
export async function exportTransactionsCsv(): Promise<Blob> {
  const path = "/export/transactions?format=csv";
  pendingRequests += 1;
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
    });
    if (!response.ok) {
      const data: unknown = await response.json().catch(() => null);
      const error = parseErrorBody(response.status, data);
      redirectToLoginIfSessionExpired(error.status, path);
      throw error;
    }
    return response.blob();
  } finally {
    pendingRequests -= 1;
  }
}

// ---------------------------------------------------------------------------
// Alertas operacionais
// ---------------------------------------------------------------------------

export type AlertType =
  | "INSUFFICIENT_BALANCE"
  | "INVOICE_OVER_LIMIT"
  | "OVER_ALLOCATION"
  | "BUDGET_THRESHOLD"
  | "BENEFIT_ACCELERATED_SPENDING"
  | "INSTALLMENT_ENDING"
  | "RECURRING_COST_INCREASE";

export type AlertSeverity = "INFO" | "WARNING" | "CRITICAL";

export interface Alert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  accountId: string | null;
  creditCardId: string | null;
  categoryId: string | null;
  installmentPlanId: string | null;
  recurringRuleId: string | null;
  period: string | null;
  amount: string | null;
  percent: string | null;
}

export interface AlertsResponse {
  period: string;
  alerts: Alert[];
}

export const ALERT_SEVERITY_LABELS: Record<AlertSeverity, string> = {
  INFO: "Informativo",
  WARNING: "Atenção",
  CRITICAL: "Crítico",
};

export function getAlerts(period?: string): Promise<AlertsResponse> {
  const q = period !== undefined ? `?period=${period}` : "";
  return get<AlertsResponse>(`/alerts${q}`);
}
