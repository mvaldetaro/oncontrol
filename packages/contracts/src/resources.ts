import { z } from "zod";

import {
  accountTypeSchema,
  alertSeveritySchema,
  alertTypeSchema,
  allocationTargetTypeSchema,
  amountModeSchema,
  competenceSchema,
  dateSchema,
  datetimeSchema,
  goalStatusSchema,
  incomeSourceTypeSchema,
  invoiceStatusSchema,
  moneySchema,
  natureSchema,
  paymentInstrumentTypeSchema,
  recurringFrequencySchema,
  restrictionModeSchema,
  statusSchema,
  uuidSchema,
} from "./primitives";

// ---------------------------------------------------------------------------
// Comum
// ---------------------------------------------------------------------------

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  after: uuidSchema.optional(),
});

export const periodQuerySchema = z.object({
  period: competenceSchema.optional(),
  view: z.enum(["competence", "cash"]).default("competence"),
});

export const errorResponseSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});

// ---------------------------------------------------------------------------
// Identidade
// ---------------------------------------------------------------------------

export const registerSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const userResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  email: z.string(),
  createdAt: datetimeSchema,
});

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

export const createAccountSchema = z.object({
  name: z.string().min(1).max(120),
  type: accountTypeSchema,
  institution: z.string().max(120).nullish(),
  currency: z.string().length(3).default("BRL"),
  initialBalance: moneySchema.default("0"),
  isRestricted: z.boolean().default(false),
  benefitPayingSource: z.string().max(120).nullish(),
  benefitCreditDay: z.coerce.number().int().min(1).max(31).nullish(),
  benefitExpiresAt: dateSchema.nullish(),
});

export const updateAccountSchema = createAccountSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const addAccountRestrictionSchema = z.object({
  categoryId: uuidSchema,
  mode: restrictionModeSchema.default("ALLOW"),
});

export const accountResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  type: accountTypeSchema,
  institution: z.string().nullish(),
  currency: z.string(),
  initialBalance: moneySchema,
  isRestricted: z.boolean(),
  isActive: z.boolean(),
  benefitPayingSource: z.string().nullish(),
  benefitCreditDay: z.number().int().min(1).max(31).nullish(),
  benefitExpiresAt: dateSchema.nullish(),
  createdAt: datetimeSchema,
  updatedAt: datetimeSchema,
});

// ---------------------------------------------------------------------------
// Fontes de receita
// ---------------------------------------------------------------------------

export const createIncomeSourceSchema = z.object({
  name: z.string().min(1).max(120),
  type: incomeSourceTypeSchema,
  defaultAccountId: uuidSchema.nullish(),
});

export const incomeSourceResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  type: incomeSourceTypeSchema,
  defaultAccountId: uuidSchema.nullish(),
  isActive: z.boolean(),
});

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export const createCategorySchema = z.object({
  name: z.string().min(1).max(120),
  parentId: uuidSchema.nullish(),
  type: z.string().max(60).nullish(),
});

export const categoryResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  parentId: uuidSchema.nullish(),
  type: z.string().nullish(),
  isActive: z.boolean(),
});

// ---------------------------------------------------------------------------
// Cartões de crédito
// ---------------------------------------------------------------------------

export const createCreditCardSchema = z.object({
  name: z.string().min(1).max(120),
  institution: z.string().max(120).nullish(),
  limitAmount: moneySchema,
  closingDay: z.coerce.number().int().min(1).max(31),
  dueDay: z.coerce.number().int().min(1).max(31),
  defaultSettlementAccountId: uuidSchema.nullish(),
});

export const creditCardResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  institution: z.string().nullish(),
  limitAmount: moneySchema,
  closingDay: z.number().int().min(1).max(31),
  dueDay: z.number().int().min(1).max(31),
  defaultSettlementAccountId: uuidSchema.nullish(),
  isActive: z.boolean(),
});

// ---------------------------------------------------------------------------
// Instrumentos de pagamento
// ---------------------------------------------------------------------------

export const createPaymentInstrumentSchema = z.object({
  name: z.string().min(1).max(120),
  type: paymentInstrumentTypeSchema,
  accountId: uuidSchema.nullish(),
  creditCardId: uuidSchema.nullish(),
});

export const paymentInstrumentResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  type: paymentInstrumentTypeSchema,
  accountId: uuidSchema.nullish(),
  creditCardId: uuidSchema.nullish(),
  isActive: z.boolean(),
});

// ---------------------------------------------------------------------------
// Transações
// ---------------------------------------------------------------------------

const transactionBase = {
  description: z.string().min(1).max(200),
  amount: moneySchema,
  transactionDate: dateSchema,
  competenceDate: competenceSchema,
  dueDate: dateSchema.nullish(),
  status: statusSchema.default("REALIZED"),
  isEssential: z.boolean().default(false),
  isCostOfLiving: z.boolean().default(false),
  isPlanned: z.boolean().default(false),
  tags: z.array(z.string().max(40)).optional(),
  notes: z.string().max(2000).nullish(),
} as const;

export const createIncomeSchema = z.object({
  ...transactionBase,
  incomeSourceId: uuidSchema.nullish(),
  accountId: uuidSchema,
});

export const expenseSplitInputSchema = z.object({
  categoryId: uuidSchema.nullish(),
  paymentInstrumentId: uuidSchema.nullish(),
  amount: moneySchema,
});

/**
 * Criação de despesa (RF-008/RF-009/RF-010).
 *
 * A classificação econômica usa `categoryId` (que pode ser uma subcategoria,
 * pois a hierarquia é representada por `parentId` na própria categoria) ou uma
 * lista de `categorySplits`. O pagamento usa `paymentInstrumentId` ou
 * `paymentSplits`. A soma dos splits é validada na camada de aplicação (Money).
 */
export const createExpenseSchema = z
  .object({
    ...transactionBase,
    categoryId: uuidSchema.nullish(),
    paymentInstrumentId: uuidSchema.nullish(),
    accountId: uuidSchema.nullish(),
    categorySplits: z.array(expenseSplitInputSchema).min(1).optional(),
    paymentSplits: z.array(expenseSplitInputSchema).min(1).optional(),
  })
  .superRefine((data, ctx) => {
    const hasCategory = data.categoryId != null;
    const hasCategorySplits = data.categorySplits !== undefined;
    if (hasCategory === hasCategorySplits) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["categoryId"],
        message: "Informe exatamente um de: categoryId OU categorySplits",
      });
    }

    const hasPayment = data.paymentInstrumentId != null;
    const hasPaymentSplits = data.paymentSplits !== undefined;
    if (hasPayment === hasPaymentSplits) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["paymentInstrumentId"],
        message: "Informe exatamente um de: paymentInstrumentId OU paymentSplits",
      });
    }
  });

export const transactionSplitSchema = z.object({
  splitType: z.enum(["CATEGORY", "PAYMENT"]),
  categoryId: uuidSchema.nullish(),
  paymentInstrumentId: uuidSchema.nullish(),
  amount: moneySchema,
});

export const transactionResponseSchema = z.object({
  id: uuidSchema,
  nature: natureSchema,
  description: z.string(),
  amount: moneySchema,
  transactionDate: dateSchema,
  competenceDate: competenceSchema,
  dueDate: dateSchema.nullish(),
  settledAt: datetimeSchema.nullish(),
  status: statusSchema,
  accountId: uuidSchema.nullish(),
  incomeSourceId: uuidSchema.nullish(),
  paymentInstrumentId: uuidSchema.nullish(),
  categoryId: uuidSchema.nullish(),
  invoiceId: uuidSchema.nullish(),
  isEssential: z.boolean(),
  isCostOfLiving: z.boolean(),
  isPlanned: z.boolean(),
  tags: z.array(z.string()),
  notes: z.string().nullish(),
  reversalOfId: uuidSchema.nullish(),
  splits: z.array(transactionSplitSchema),
  createdAt: datetimeSchema,
  updatedAt: datetimeSchema,
});

/**
 * Edição de transação (receita/despesa) — Etapa 11.
 *
 * Permite alterar os campos econômicos de um lançamento. Splits não são
 * reescritos por aqui (DEC-017); a alteração de `amount` em transações com
 * splits é rejeitada na camada de aplicação para preservar a soma (RN-025).
 */
export const updateTransactionSchema = z
  .object({
    description: z.string().min(1).max(200).optional(),
    amount: moneySchema.optional(),
    transactionDate: dateSchema.optional(),
    competenceDate: competenceSchema.optional(),
    dueDate: dateSchema.nullish(),
    status: statusSchema.optional(),
    accountId: uuidSchema.nullish(),
    incomeSourceId: uuidSchema.nullish(),
    categoryId: uuidSchema.nullish(),
    paymentInstrumentId: uuidSchema.nullish(),
    isEssential: z.boolean().optional(),
    isCostOfLiving: z.boolean().optional(),
    isPlanned: z.boolean().optional(),
    tags: z.array(z.string().max(40)).optional(),
    notes: z.string().max(2000).nullish(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo para editar",
  });

/**
 * Filtros combináveis de movimentações (RF-036).
 *
 * Cobre período, natureza, conta, fonte, categoria, instrumento, cartão,
 * essencialidade, custo de vida, planejamento, recorrência, parcelamento e
 * status. `recurring`/`installment` são booleanos que filtram pela presença do
 * vínculo (`recurringRuleId`/`installmentId`), não por um id específico.
 */
export const transactionFilterSchema = z.object({
  nature: natureSchema.optional(),
  accountId: uuidSchema.optional(),
  incomeSourceId: uuidSchema.optional(),
  categoryId: uuidSchema.optional(),
  paymentInstrumentId: uuidSchema.optional(),
  creditCardId: uuidSchema.optional(),
  isEssential: z.coerce.boolean().optional(),
  isCostOfLiving: z.coerce.boolean().optional(),
  isPlanned: z.coerce.boolean().optional(),
  recurring: z.coerce.boolean().optional(),
  installment: z.coerce.boolean().optional(),
  status: statusSchema.optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// ---------------------------------------------------------------------------
// Transferências
// ---------------------------------------------------------------------------

export const createTransferSchema = z.object({
  fromAccountId: uuidSchema,
  toAccountId: uuidSchema,
  amount: moneySchema,
  date: dateSchema,
  feeAmount: moneySchema.default("0"),
  description: z.string().max(200).optional(),
});

export const transferFilterSchema = z.object({
  accountId: uuidSchema.optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const transferResponseSchema = z.object({
  id: uuidSchema,
  fromAccountId: uuidSchema,
  toAccountId: uuidSchema.nullish(),
  amount: moneySchema,
  feeAmount: moneySchema,
  date: dateSchema,
  status: statusSchema,
  description: z.string().nullish(),
});

/** Edição de transferência (Etapa 11). Liquidações de fatura (`toAccountId === null`, DEC-024) são bloqueadas na aplicação. */
export const updateTransferSchema = z.object({
  fromAccountId: uuidSchema.optional(),
  toAccountId: uuidSchema.nullish(),
  amount: moneySchema.optional(),
  feeAmount: moneySchema.optional(),
  date: dateSchema.optional(),
  status: statusSchema.optional(),
  description: z.string().max(200).nullish(),
});

export const accountBalanceResponseSchema = z.object({
  accountId: uuidSchema,
  initialBalance: moneySchema,
  balance: moneySchema,
  reservedBalance: moneySchema,
  freeBalance: moneySchema,
  currency: z.string(),
});

// ---------------------------------------------------------------------------
// Faturas de cartão de crédito
// ---------------------------------------------------------------------------

export const invoiceResponseSchema = z.object({
  id: uuidSchema,
  creditCardId: uuidSchema,
  period: competenceSchema,
  closingDate: dateSchema,
  dueDate: dateSchema,
  totalAmount: moneySchema,
  status: invoiceStatusSchema,
  settledByTransferId: uuidSchema.nullish(),
  transactions: z.array(transactionResponseSchema),
});

// ---------------------------------------------------------------------------
// Alocações e orçamento
// ---------------------------------------------------------------------------

export const createAllocationRuleSchema = z.object({
  incomeSourceId: uuidSchema.nullish(),
  sourceAccountId: uuidSchema.nullish(),
  targetType: allocationTargetTypeSchema,
  targetId: uuidSchema.nullish(),
  allocationType: z.enum(["FIXED", "PERCENTAGE"]),
  allocationValue: moneySchema,
  priority: z.coerce.number().int().default(0),
  startsAt: dateSchema.nullish(),
  endsAt: dateSchema.nullish(),
});

export const createBudgetSchema = z.object({
  period: competenceSchema,
  categoryId: uuidSchema,
  plannedAmount: moneySchema,
});

export const createGoalSchema = z.object({
  name: z.string().min(1).max(120),
  targetAmount: moneySchema,
  targetDate: dateSchema.nullish(),
  linkedAccountId: uuidSchema.nullish(),
});

export const goalStatusUpdateSchema = z.object({
  status: goalStatusSchema,
});

export const allocationRuleResponseSchema = z.object({
  id: uuidSchema,
  incomeSourceId: uuidSchema.nullish(),
  sourceAccountId: uuidSchema.nullish(),
  targetType: allocationTargetTypeSchema,
  targetId: uuidSchema.nullish(),
  allocationType: z.enum(["FIXED", "PERCENTAGE"]),
  allocationValue: moneySchema,
  priority: z.number().int(),
  startsAt: dateSchema.nullish(),
  endsAt: dateSchema.nullish(),
  isActive: z.boolean(),
});

/** Edição de regra de alocação (Etapa 11). `isActive = false` desativa (soft delete). */
export const updateAllocationRuleSchema = createAllocationRuleSchema.partial().extend({
  isActive: z.boolean().optional(),
});

/**
 * Criação de alocação avulsa (RF-014 / RN-022 / RF-033).
 *
 * Uma alocação precisa de uma origem: uma transação de receita
 * (`sourceTransactionId`) ou uma transferência real (`transferId`). Pelo menos
 * um dos dois deve ser informado.
 */
export const createAllocationSchema = z
  .object({
    sourceTransactionId: uuidSchema.nullish(),
    transferId: uuidSchema.nullish(),
    targetType: allocationTargetTypeSchema,
    targetId: uuidSchema.nullish(),
    amount: moneySchema,
    period: competenceSchema,
  })
  .superRefine((data, ctx) => {
    if (data.sourceTransactionId == null && data.transferId == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sourceTransactionId"],
        message: "Informe sourceTransactionId ou transferId como origem da alocação",
      });
    }
  });

export const allocationResponseSchema = z.object({
  id: uuidSchema,
  sourceTransactionId: uuidSchema.nullish(),
  transferId: uuidSchema.nullish(),
  targetType: allocationTargetTypeSchema,
  targetId: uuidSchema.nullish(),
  amount: moneySchema,
  period: competenceSchema,
});

/** Edição de alocação (Etapa 11). Sem `superRefine`: a origem já foi validada na criação. */
export const updateAllocationSchema = z.object({
  sourceTransactionId: uuidSchema.nullish(),
  transferId: uuidSchema.nullish(),
  targetType: allocationTargetTypeSchema.optional(),
  targetId: uuidSchema.nullish(),
  amount: moneySchema.optional(),
  period: competenceSchema.optional(),
});

export const allocationsSummaryResponseSchema = z.object({
  period: competenceSchema,
  totalIncome: moneySchema,
  totalAllocated: moneySchema,
  unallocated: moneySchema,
  allocatedPercent: z.string(),
  isOverAllocated: z.boolean(),
});

/** Orçamento com a comparação planejado x realizado (RF-016 / CA-013). */
export const budgetResponseSchema = z.object({
  id: uuidSchema,
  period: competenceSchema,
  categoryId: uuidSchema,
  plannedAmount: moneySchema,
  realizedAmount: moneySchema,
  difference: moneySchema,
  consumedPercent: z.string(),
});

export const goalResponseSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  targetAmount: moneySchema,
  targetDate: dateSchema.nullish(),
  linkedAccountId: uuidSchema.nullish(),
  status: goalStatusSchema,
  contributedAmount: moneySchema,
  remainingAmount: moneySchema,
  progressPercent: z.string(),
});

/** Contribuição para meta (RF-033), vinculada a uma alocação e, opcionalmente, a uma transferência. */
export const createGoalContributionSchema = z
  .object({
    amount: moneySchema,
    period: competenceSchema,
    sourceTransactionId: uuidSchema.nullish(),
    transferId: uuidSchema.nullish(),
  })
  .superRefine((data, ctx) => {
    if (data.sourceTransactionId == null && data.transferId == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sourceTransactionId"],
        message: "Informe sourceTransactionId ou transferId como origem da contribuição",
      });
    }
  });

// ---------------------------------------------------------------------------
// Recorrência
// ---------------------------------------------------------------------------

export const createRecurringRuleSchema = z.object({
  description: z.string().min(1).max(200),
  categoryId: uuidSchema.nullish(),
  frequency: recurringFrequencySchema,
  amountMode: amountModeSchema,
  expectedAmount: moneySchema,
  startDate: dateSchema,
  endDate: dateSchema.nullish(),
  dueDay: z.coerce.number().int().min(1).max(31),
  paymentInstrumentId: uuidSchema.nullish(),
  isEssential: z.boolean().default(false),
  isCostOfLiving: z.boolean().default(false),
});

export const updateRecurringRuleSchema = createRecurringRuleSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const recurringRuleResponseSchema = z.object({
  id: uuidSchema,
  description: z.string(),
  categoryId: uuidSchema.nullish(),
  frequency: recurringFrequencySchema,
  amountMode: amountModeSchema,
  expectedAmount: moneySchema,
  startDate: dateSchema,
  endDate: dateSchema.nullish(),
  dueDay: z.number().int().min(1).max(31),
  paymentInstrumentId: uuidSchema.nullish(),
  isEssential: z.boolean(),
  isCostOfLiving: z.boolean(),
  isActive: z.boolean(),
});

// ---------------------------------------------------------------------------
// Parcelamentos
// ---------------------------------------------------------------------------

export const installmentLegInputSchema = z.object({
  paymentInstrumentId: uuidSchema,
  financedAmount: moneySchema,
  installmentCount: z.coerce.number().int().min(1).max(120),
  firstCompetenceDate: competenceSchema,
  firstDueDate: dateSchema,
});

export const createInstallmentPlanSchema = z.object({
  description: z.string().min(1).max(200),
  categoryId: uuidSchema.nullish(),
  totalAmount: moneySchema,
  purchaseDate: dateSchema,
  startDate: dateSchema,
  isEssential: z.boolean().default(false),
  isCostOfLiving: z.boolean().default(false),
  legs: z.array(installmentLegInputSchema).min(1),
});

export const installmentResponseSchema = z.object({
  id: uuidSchema,
  installmentLegId: uuidSchema,
  sequence: z.number().int().positive(),
  amount: moneySchema,
  competenceDate: competenceSchema,
  dueDate: dateSchema,
  status: statusSchema,
  invoiceId: uuidSchema.nullish(),
  transactionId: uuidSchema.nullish(),
});

export const installmentLegResponseSchema = z.object({
  id: uuidSchema,
  paymentInstrumentId: uuidSchema,
  financedAmount: moneySchema,
  installmentCount: z.number().int(),
  firstCompetenceDate: competenceSchema,
  firstDueDate: dateSchema,
  installments: z.array(installmentResponseSchema),
});

export const installmentPlanSummaryResponseSchema = z.object({
  paidAmount: moneySchema,
  remainingAmount: moneySchema,
  paidCount: z.number().int(),
  remainingCount: z.number().int(),
  totalCount: z.number().int(),
  endDate: dateSchema,
  durationMonths: z.number().int(),
  nextInstallment: installmentResponseSchema.nullish(),
});

export const installmentPlanResponseSchema = z.object({
  id: uuidSchema,
  description: z.string(),
  categoryId: uuidSchema.nullish(),
  totalAmount: moneySchema,
  purchaseDate: dateSchema,
  startDate: dateSchema,
  isEssential: z.boolean(),
  isCostOfLiving: z.boolean(),
  status: statusSchema,
  legs: z.array(installmentLegResponseSchema),
  summary: installmentPlanSummaryResponseSchema,
});

export const installmentTimelineItemSchema = z.object({
  id: uuidSchema,
  planId: uuidSchema,
  planDescription: z.string(),
  installmentLegId: uuidSchema,
  paymentInstrumentId: uuidSchema,
  sequence: z.number().int().positive(),
  amount: moneySchema,
  competenceDate: competenceSchema,
  dueDate: dateSchema,
  status: statusSchema,
});

/**
 * Ajuste individual de uma prestação (RF-024): diferença de centavos, mudança de
 * vencimento, antecipação (status) e cancelamento/estorno. Ao menos um campo deve
 * ser informado; o histórico da alteração é preservado na trilha de auditoria.
 */
export const updateInstallmentSchema = z
  .object({
    amount: moneySchema.optional(),
    dueDate: dateSchema.optional(),
    status: statusSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.amount === undefined && data.dueDate === undefined && data.status === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe ao menos um campo para ajustar a prestação",
      });
    }
  });

export const settleInvoiceSchema = z.object({
  accountId: uuidSchema,
  date: dateSchema,
});

// ---------------------------------------------------------------------------
// Reporting (RF-035..RF-041 / SPEC §9 / §10)
// ---------------------------------------------------------------------------

/** Dashboard mensal consolidado (RF-037 / CA-014 / CA-015). */
export const dashboardResponseSchema = z.object({
  period: competenceSchema,
  view: z.enum(["competence", "cash"]),
  incomeRealized: moneySchema,
  incomePlanned: moneySchema,
  consumptionExpenses: moneySchema,
  costOfLiving: moneySchema,
  essentialExpenses: moneySchema,
  nonEssentialExpenses: moneySchema,
  allocatedToGoalsInvestments: moneySchema,
  invoicesDue: moneySchema,
  automaticDebits: moneySchema,
  freeBalance: moneySchema,
  projectedSurplus: moneySchema,
  realizedSurplus: moneySchema,
  allocationRate: z.string(),
});

/** Visão anual consolidada por mês (RF-038). */
export const annualReportResponseSchema = z.object({
  year: z.string().regex(/^\d{4}$/),
  months: z.array(
    z.object({
      period: competenceSchema,
      incomeRealized: moneySchema,
      consumptionExpenses: moneySchema,
      costOfLiving: moneySchema,
      realizedSurplus: moneySchema,
    }),
  ),
});

/** Compromissos futuros (RF-039 / RN-017): impacto mensal das prestações ainda não liquidadas. */
export const futureCommitmentsResponseSchema = z.object({
  totalCommitted: moneySchema,
  items: z.array(
    z.object({
      id: uuidSchema,
      planId: uuidSchema,
      planDescription: z.string(),
      paymentInstrumentId: uuidSchema,
      sequence: z.number().int().positive(),
      amount: moneySchema,
      competenceDate: competenceSchema,
      dueDate: dateSchema,
      status: statusSchema,
    }),
  ),
});

/** Concentração das despesas por meio de pagamento (RF-040). */
export const paymentMethodsResponseSchema = z.object({
  period: competenceSchema,
  view: z.enum(["competence", "cash"]),
  total: moneySchema,
  breakdown: z.array(
    z.object({
      method: z.string(),
      amount: moneySchema,
      percent: z.string(),
    }),
  ),
});

/** Utilização dos benefícios por conta de benefício (RF-041). */
export const benefitsReportResponseSchema = z.object({
  period: competenceSchema,
  accounts: z.array(
    z.object({
      accountId: uuidSchema,
      name: z.string(),
      creditReceived: moneySchema,
      spent: moneySchema,
      currentBalance: moneySchema,
      percentUsed: z.string(),
    }),
  ),
});

/** Necessidade de caixa por conta (RF-030 / RF-031). */
export const cashNeedsResponseSchema = z.object({
  accounts: z.array(
    z.object({
      accountId: uuidSchema,
      name: z.string(),
      balance: moneySchema,
      reservedBalance: moneySchema,
      freeBalance: moneySchema,
    }),
  ),
});

// ---------------------------------------------------------------------------
// Exportação (RF-042 / RNF-007)
// ---------------------------------------------------------------------------

/** Query de exportação: reusa os filtros de movimentação (RF-036) + formato de saída. */
export const exportQuerySchema = z.object({
  format: z.enum(["csv", "json"]).default("json"),
  nature: natureSchema.optional(),
  accountId: uuidSchema.optional(),
  incomeSourceId: uuidSchema.optional(),
  categoryId: uuidSchema.optional(),
  paymentInstrumentId: uuidSchema.optional(),
  creditCardId: uuidSchema.optional(),
  isEssential: z.coerce.boolean().optional(),
  isCostOfLiving: z.coerce.boolean().optional(),
  isPlanned: z.coerce.boolean().optional(),
  recurring: z.coerce.boolean().optional(),
  installment: z.coerce.boolean().optional(),
  status: statusSchema.optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
});

// ---------------------------------------------------------------------------
// Alertas operacionais (Etapa 9)
// ---------------------------------------------------------------------------

/** Alerta individual — read-model derivado do ledger. `id` é determinístico (`<TYPE>:<entityId>`). */
export const alertResponseSchema = z.object({
  id: z.string(),
  type: alertTypeSchema,
  severity: alertSeveritySchema,
  title: z.string(),
  message: z.string(),
  accountId: uuidSchema.nullish(),
  creditCardId: uuidSchema.nullish(),
  categoryId: uuidSchema.nullish(),
  installmentPlanId: uuidSchema.nullish(),
  recurringRuleId: uuidSchema.nullish(),
  period: competenceSchema.nullish(),
  amount: moneySchema.nullish(),
  percent: z.string().nullish(),
});

/** Resposta do `GET /alerts?period=YYYY-MM` — lista sempre ordenada por severidade (CRITICAL > WARNING > INFO). */
export const alertsResponseSchema = z.object({
  period: competenceSchema,
  alerts: z.array(alertResponseSchema),
});
