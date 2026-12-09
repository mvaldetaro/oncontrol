import type { FastifyPluginAsync } from "fastify";

import {
  createExpenseSchema,
  createIncomeSchema,
  transactionFilterSchema,
  updateTransactionSchema,
} from "@oncontrol/contracts";
import {
  cancelTransaction,
  createAllocationsForIncome,
  createInvoice,
  createTransaction,
  findAccountByIdForUser,
  findCategoryByIdForUser,
  findCreditCardByIdForUser,
  findIncomeSourceByIdForUser,
  findInvoiceByCardAndPeriod,
  findPaymentInstrumentByIdForUser,
  findReversalOfTransaction,
  findTransactionByIdForUser,
  listAccountRestrictions,
  listAllocationRulesByUser,
  listSplitsByTransactionIds,
  listTransactionsByUser,
  recomputeInvoiceTotal,
  removeAllocationsForIncome,
  updateTransaction,
} from "@oncontrol/db";
import type { CreateTransactionSplitInput, TransactionPatch } from "@oncontrol/db";
import {
  InvariantViolationError,
  Money,
  NotFoundError,
  asCompetence,
  asISODate,
  asId,
  computeAllocations,
  computeInvoiceDates,
  isAllocationRuleApplicable,
  isCategoryAllowedByRestrictions,
  todayISODate,
} from "@oncontrol/domain-types";
import type {
  AccountId,
  CategoryId,
  CreditCardInvoiceId,
  IncomeSourceId,
  PaymentInstrument,
  PaymentInstrumentId,
} from "@oncontrol/domain-types";

import { auditMutation } from "../../shared/audit";
import { groupSplitsByTransaction, toTransactionDto } from "../../shared/transaction-dto";
import { buildTransactionFilters } from "../../shared/transaction-filters";

function assertPositive(amount: Money): void {
  if (!amount.isPositive()) {
    throw new InvariantViolationError("AMOUNT_NOT_POSITIVE", "O valor deve ser maior que zero");
  }
}

function assertSplitsSum(splits: CreateTransactionSplitInput[], total: Money, label: string): void {
  const sum = Money.sum(splits.map((split) => split.amount));
  if (!sum.equals(total)) {
    throw new InvariantViolationError(
      "SPLIT_SUM_MISMATCH",
      `A soma dos splits de ${label} (${sum.toString()}) deve ser igual ao valor total (${total.toString()})`,
    );
  }
}

/**
 * Módulo de transações (ledger básico).
 *
 * Registra receitas (`INCOME`) e despesas (`EXPENSE`) com splits de categoria e
 * pagamento, e permite estornar uma despesa (RN-026) sem tratá-la como receita.
 */
export const transactionsModule: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.requireAuth);

  app.post("/incomes", async (request, reply) => {
    const parsed = createIncomeSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    const accountId = asId<"AccountId">(body.accountId);
    const account = await findAccountByIdForUser(app.db, userId, accountId);
    if (account === null) {
      throw new NotFoundError("Conta não encontrada");
    }

    let incomeSourceId: IncomeSourceId | null = null;
    if (body.incomeSourceId !== null && body.incomeSourceId !== undefined) {
      incomeSourceId = asId<"IncomeSourceId">(body.incomeSourceId);
      const source = await findIncomeSourceByIdForUser(app.db, userId, incomeSourceId);
      if (source === null) {
        throw new NotFoundError("Fonte de receita não encontrada");
      }
    }

    const amount = Money.fromDecimal(body.amount);
    assertPositive(amount);

    const transaction = await createTransaction(app.db, {
      userId,
      nature: "INCOME",
      description: body.description,
      amount,
      transactionDate: asISODate(body.transactionDate),
      competenceDate: asCompetence(body.competenceDate),
      dueDate: body.dueDate === null || body.dueDate === undefined ? null : asISODate(body.dueDate),
      settledAt: body.status === "REALIZED" ? new Date() : null,
      status: body.status,
      accountId,
      incomeSourceId,
      paymentInstrumentId: null,
      categoryId: null,
      isEssential: body.isEssential,
      isCostOfLiving: body.isCostOfLiving,
      isPlanned: body.isPlanned,
      tags: body.tags ?? [],
      notes: body.notes ?? null,
      reversalOfId: null,
      invoiceId: null,
      recurringRuleId: null,
      recurrenceKey: null,
      splits: [],
    });

    // Alocações derivadas (CA-001): aplica as regras de alocação aplicáveis à
    // receita e persiste as alocações resultantes de forma idempotente.
    const rules = await listAllocationRulesByUser(app.db, userId);
    const applicableRules = rules.filter((rule) =>
      isAllocationRuleApplicable(rule, {
        incomeSourceId,
        sourceAccountId: accountId,
        date: asISODate(body.transactionDate),
      }),
    );
    const computation = computeAllocations(amount, applicableRules);
    await createAllocationsForIncome(
      app.db,
      userId,
      transaction.id,
      asCompetence(body.competenceDate),
      computation.allocations.map((allocation) => ({
        targetType: allocation.targetType,
        targetId: allocation.targetId,
        amount: allocation.amount,
      })),
    );

    await auditMutation(app, request, {
      entityType: "transaction",
      entityId: transaction.id,
      action: "CREATE",
      newValue: { id: transaction.id, nature: "INCOME" },
    });

    reply.status(201);
    return toTransactionDto(transaction);
  });

  app.post("/expenses", async (request, reply) => {
    const parsed = createExpenseSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;
    const userId = asId<"UserId">(request.user.sub);

    const amount = Money.fromDecimal(body.amount);
    assertPositive(amount);

    // Classificação econômica: categoria única OU splits de categoria.
    let categoryId: CategoryId | null = null;
    const categorySplits: CreateTransactionSplitInput[] = [];
    if (body.categorySplits !== undefined) {
      for (const split of body.categorySplits) {
        if (split.categoryId === null || split.categoryId === undefined) {
          throw new InvariantViolationError(
            "SPLIT_CATEGORY_REQUIRED",
            "Split de categoria exige categoryId",
          );
        }
        const categoryIdValue = asId<"CategoryId">(split.categoryId);
        const category = await findCategoryByIdForUser(app.db, userId, categoryIdValue);
        if (category === null) {
          throw new NotFoundError("Categoria não encontrada");
        }
        const splitAmount = Money.fromDecimal(split.amount);
        assertPositive(splitAmount);
        categorySplits.push({
          splitType: "CATEGORY",
          categoryId: categoryIdValue,
          paymentInstrumentId: null,
          amount: splitAmount,
        });
      }
      assertSplitsSum(categorySplits, amount, "categoria");
    } else if (body.categoryId !== null && body.categoryId !== undefined) {
      categoryId = asId<"CategoryId">(body.categoryId);
      const category = await findCategoryByIdForUser(app.db, userId, categoryId);
      if (category === null) {
        throw new NotFoundError("Categoria não encontrada");
      }
    }

    // Pagamento: instrumento único OU splits de pagamento.
    let paymentInstrumentId: PaymentInstrumentId | null = null;
    const paymentSplits: CreateTransactionSplitInput[] = [];
    const resolvedInstruments: PaymentInstrument[] = [];
    if (body.paymentSplits !== undefined) {
      for (const split of body.paymentSplits) {
        if (split.paymentInstrumentId === null || split.paymentInstrumentId === undefined) {
          throw new InvariantViolationError(
            "SPLIT_PAYMENT_REQUIRED",
            "Split de pagamento exige paymentInstrumentId",
          );
        }
        const instrumentIdValue = asId<"PaymentInstrumentId">(split.paymentInstrumentId);
        const instrument = await findPaymentInstrumentByIdForUser(
          app.db,
          userId,
          instrumentIdValue,
        );
        if (instrument === null) {
          throw new NotFoundError("Instrumento de pagamento não encontrado");
        }
        resolvedInstruments.push(instrument);
        const splitAmount = Money.fromDecimal(split.amount);
        assertPositive(splitAmount);
        paymentSplits.push({
          splitType: "PAYMENT",
          categoryId: null,
          paymentInstrumentId: instrumentIdValue,
          amount: splitAmount,
        });
      }
      assertSplitsSum(paymentSplits, amount, "pagamento");
    } else if (body.paymentInstrumentId !== null && body.paymentInstrumentId !== undefined) {
      paymentInstrumentId = asId<"PaymentInstrumentId">(body.paymentInstrumentId);
      const instrument = await findPaymentInstrumentByIdForUser(
        app.db,
        userId,
        paymentInstrumentId,
      );
      if (instrument === null) {
        throw new NotFoundError("Instrumento de pagamento não encontrado");
      }
      resolvedInstruments.push(instrument);
    }

    let accountId: AccountId | null = null;
    if (body.accountId !== null && body.accountId !== undefined) {
      accountId = asId<"AccountId">(body.accountId);
      const account = await findAccountByIdForUser(app.db, userId, accountId);
      if (account === null) {
        throw new NotFoundError("Conta não encontrada");
      }
    }

    // Benefício (RN-007 / CA-003): deriva a conta de destino do cartão de
    // benefício e valida as categorias gastas contra as restrições da conta.
    const spentCategoryIds: CategoryId[] = [];
    if (categoryId !== null) spentCategoryIds.push(categoryId);
    for (const split of categorySplits) {
      if (split.categoryId !== null) spentCategoryIds.push(split.categoryId);
    }

    const benefitInstruments = resolvedInstruments.filter(
      (instrument) => instrument.type === "BENEFIT_CARD",
    );

    // Cartão de benefício único: a conta de destino é derivada do instrumento.
    if (paymentInstrumentId !== null && benefitInstruments.length === 1) {
      const benefitAccountId = benefitInstruments[0]?.accountId ?? null;
      if (benefitAccountId === null) {
        throw new InvariantViolationError(
          "BENEFIT_ACCOUNT_MISSING",
          "Cartão de benefício sem conta vinculada",
        );
      }
      if (accountId === null) {
        accountId = benefitAccountId;
      } else if (accountId !== benefitAccountId) {
        throw new InvariantViolationError(
          "BENEFIT_ACCOUNT_MISMATCH",
          "A conta informada não corresponde ao cartão de benefício",
        );
      }
    }

    // Valida cada categoria contra as restrições de cada conta de benefício usada.
    for (const instrument of benefitInstruments) {
      const benefitAccountId = instrument.accountId;
      if (benefitAccountId === null) {
        continue;
      }
      const restrictions = await listAccountRestrictions(app.db, benefitAccountId);
      if (restrictions.length === 0) {
        continue;
      }
      for (const spentCategoryId of spentCategoryIds) {
        if (!isCategoryAllowedByRestrictions(restrictions, spentCategoryId)) {
          throw new InvariantViolationError(
            "BENEFIT_CATEGORY_RESTRICTED",
            `Categoria não permitida para o benefício "${instrument.name}"`,
          );
        }
      }
    }

    // Cartão de crédito único: vincula a compra à fatura correspondente
    // (CA-004 / RN-003). A compra gera despesa econômica + obrigação futura.
    let invoiceId: CreditCardInvoiceId | null = null;
    if (paymentInstrumentId !== null) {
      const singleInstrument = resolvedInstruments[0];
      if (singleInstrument !== undefined && singleInstrument.type === "CREDIT_CARD") {
        const creditCardId = singleInstrument.creditCardId;
        if (creditCardId === null) {
          throw new InvariantViolationError(
            "INSTRUMENT_CREDIT_CARD_REQUIRED",
            "Instrumento de crédito sem cartão vinculado",
          );
        }
        const card = await findCreditCardByIdForUser(app.db, userId, creditCardId);
        if (card === null) {
          throw new NotFoundError("Cartão de crédito não encontrado");
        }
        const dates = computeInvoiceDates({
          closingDay: card.closingDay,
          dueDay: card.dueDay,
          purchaseDate: asISODate(body.transactionDate),
        });
        let invoice = await findInvoiceByCardAndPeriod(app.db, creditCardId, dates.period);
        if (invoice === null) {
          invoice = await createInvoice(app.db, {
            creditCardId,
            period: dates.period,
            closingDate: dates.closingDate,
            dueDate: dates.dueDate,
          });
        }
        invoiceId = invoice.id;
      }
    }

    const transaction = await createTransaction(app.db, {
      userId,
      nature: "EXPENSE",
      description: body.description,
      amount,
      transactionDate: asISODate(body.transactionDate),
      competenceDate: asCompetence(body.competenceDate),
      dueDate: body.dueDate === null || body.dueDate === undefined ? null : asISODate(body.dueDate),
      settledAt: body.status === "REALIZED" ? new Date() : null,
      status: body.status,
      accountId,
      incomeSourceId: null,
      paymentInstrumentId,
      categoryId,
      isEssential: body.isEssential,
      isCostOfLiving: body.isCostOfLiving,
      isPlanned: body.isPlanned,
      tags: body.tags ?? [],
      notes: body.notes ?? null,
      reversalOfId: null,
      invoiceId,
      recurringRuleId: null,
      recurrenceKey: null,
      splits: [...categorySplits, ...paymentSplits],
    });

    if (invoiceId !== null) {
      await recomputeInvoiceTotal(app.db, invoiceId);
    }

    const persistedSplits = await listSplitsByTransactionIds(app.db, [transaction.id]);

    await auditMutation(app, request, {
      entityType: "transaction",
      entityId: transaction.id,
      action: "CREATE",
      newValue: { id: transaction.id, nature: "EXPENSE" },
    });

    reply.status(201);
    return toTransactionDto(transaction, persistedSplits);
  });

  app.get("/transactions", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const parsed = transactionFilterSchema.safeParse(request.query);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Filtros inválidos",
        parsed.error.flatten(),
      );
    }
    const q = parsed.data;

    const filters = buildTransactionFilters(q);

    const transactions = await listTransactionsByUser(app.db, userId, filters);
    const splits = await listSplitsByTransactionIds(
      app.db,
      transactions.map((tx) => tx.id),
    );
    const splitsByTx = groupSplitsByTransaction(splits);
    return transactions.map((tx) => toTransactionDto(tx, splitsByTx.get(tx.id) ?? []));
  });

  app.get<{ Params: { id: string } }>("/transactions/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"TransactionId">(request.params.id);
    const transaction = await findTransactionByIdForUser(app.db, userId, id);
    if (transaction === null) {
      throw new NotFoundError("Transação não encontrada");
    }
    const splits = await listSplitsByTransactionIds(app.db, [transaction.id]);
    return toTransactionDto(transaction, splits);
  });

  app.patch<{ Params: { id: string } }>("/transactions/:id", async (request) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"TransactionId">(request.params.id);

    const existing = await findTransactionByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Transação não encontrada");
    }
    if (existing.reversalOfId !== null) {
      throw new InvariantViolationError(
        "TRANSACTION_REVERSAL_LOCKED",
        "Estorno não pode ser editado",
      );
    }

    const parsed = updateTransactionSchema.safeParse(request.body);
    if (!parsed.success) {
      throw new InvariantViolationError(
        "VALIDATION_ERROR",
        "Corpo da requisição inválido",
        parsed.error.flatten(),
      );
    }
    const body = parsed.data;

    // RN-025: alterar o valor de uma transação com splits quebraria a soma exata.
    if (body.amount !== undefined) {
      const splits = await listSplitsByTransactionIds(app.db, [id]);
      if (splits.length > 0) {
        throw new InvariantViolationError(
          "TRANSACTION_SPLIT_AMOUNT_LOCKED",
          "Não é possível alterar o valor de uma transação com splits",
        );
      }
    }

    const patch: TransactionPatch = {};
    if (body.description !== undefined) patch.description = body.description;
    if (body.amount !== undefined) patch.amount = Money.fromDecimal(body.amount);
    if (body.transactionDate !== undefined) patch.transactionDate = asISODate(body.transactionDate);
    if (body.competenceDate !== undefined) patch.competenceDate = asCompetence(body.competenceDate);
    if (body.dueDate !== undefined)
      patch.dueDate = body.dueDate === null ? null : asISODate(body.dueDate);
    if (body.status !== undefined) {
      patch.status = body.status;
      patch.settledAt = body.status === "REALIZED" ? new Date() : null;
    }
    if (body.isEssential !== undefined) patch.isEssential = body.isEssential;
    if (body.isCostOfLiving !== undefined) patch.isCostOfLiving = body.isCostOfLiving;
    if (body.isPlanned !== undefined) patch.isPlanned = body.isPlanned;
    if (body.tags !== undefined) patch.tags = body.tags;
    if (body.notes !== undefined) patch.notes = body.notes ?? null;

    let accountId: AccountId | null = existing.accountId;
    if (body.accountId !== undefined) {
      accountId = body.accountId === null ? null : asId<"AccountId">(body.accountId);
      if (accountId !== null) {
        const account = await findAccountByIdForUser(app.db, userId, accountId);
        if (account === null) {
          throw new NotFoundError("Conta não encontrada");
        }
      }
      patch.accountId = accountId;
    }

    if (body.incomeSourceId !== undefined) {
      if (body.incomeSourceId === null) {
        patch.incomeSourceId = null;
      } else {
        const sourceId = asId<"IncomeSourceId">(body.incomeSourceId);
        const source = await findIncomeSourceByIdForUser(app.db, userId, sourceId);
        if (source === null) {
          throw new NotFoundError("Fonte de receita não encontrada");
        }
        patch.incomeSourceId = sourceId;
      }
    }

    let categoryId: CategoryId | null = existing.categoryId;
    if (body.categoryId !== undefined) {
      categoryId = body.categoryId === null ? null : asId<"CategoryId">(body.categoryId);
      if (categoryId !== null) {
        const category = await findCategoryByIdForUser(app.db, userId, categoryId);
        if (category === null) {
          throw new NotFoundError("Categoria não encontrada");
        }
      }
      patch.categoryId = categoryId;
    }

    let paymentInstrumentId: PaymentInstrumentId | null = existing.paymentInstrumentId;
    if (body.paymentInstrumentId !== undefined) {
      paymentInstrumentId =
        body.paymentInstrumentId === null
          ? null
          : asId<"PaymentInstrumentId">(body.paymentInstrumentId);
      if (paymentInstrumentId !== null) {
        const instrument = await findPaymentInstrumentByIdForUser(
          app.db,
          userId,
          paymentInstrumentId,
        );
        if (instrument === null) {
          throw new NotFoundError("Instrumento de pagamento não encontrado");
        }
      }
      patch.paymentInstrumentId = paymentInstrumentId;
    }

    // RN-007: re-valida a categoria contra as restrições da conta de benefício
    // quando o instrumento é um cartão de benefício (categoria/instrumento editados).
    if (existing.nature === "EXPENSE" && paymentInstrumentId !== null) {
      const instrument = await findPaymentInstrumentByIdForUser(
        app.db,
        userId,
        paymentInstrumentId,
      );
      if (
        instrument !== null &&
        instrument.type === "BENEFIT_CARD" &&
        instrument.accountId !== null
      ) {
        const restrictions = await listAccountRestrictions(app.db, instrument.accountId);
        if (restrictions.length > 0 && categoryId !== null) {
          if (!isCategoryAllowedByRestrictions(restrictions, categoryId)) {
            throw new InvariantViolationError(
              "BENEFIT_CATEGORY_RESTRICTED",
              `Categoria não permitida para o benefício "${instrument.name}"`,
            );
          }
        }
      }
    }

    // Fatura (RN-003/CA-004): re-resolve o vínculo quando instrumento/data mudam
    // em uma despesa paga com cartão de crédito único.
    const oldInvoiceId = existing.invoiceId;
    let newInvoiceId: CreditCardInvoiceId | null = existing.invoiceId;
    if (existing.nature === "EXPENSE") {
      if (paymentInstrumentId !== null) {
        const instrument = await findPaymentInstrumentByIdForUser(
          app.db,
          userId,
          paymentInstrumentId,
        );
        if (instrument !== null && instrument.type === "CREDIT_CARD") {
          const creditCardId = instrument.creditCardId;
          if (creditCardId === null) {
            throw new InvariantViolationError(
              "INSTRUMENT_CREDIT_CARD_REQUIRED",
              "Instrumento de crédito sem cartão vinculado",
            );
          }
          const card = await findCreditCardByIdForUser(app.db, userId, creditCardId);
          if (card === null) {
            throw new NotFoundError("Cartão de crédito não encontrado");
          }
          const dates = computeInvoiceDates({
            closingDay: card.closingDay,
            dueDay: card.dueDay,
            purchaseDate: asISODate(body.transactionDate ?? existing.transactionDate),
          });
          let invoice = await findInvoiceByCardAndPeriod(app.db, creditCardId, dates.period);
          if (invoice === null) {
            invoice = await createInvoice(app.db, {
              creditCardId,
              period: dates.period,
              closingDate: dates.closingDate,
              dueDate: dates.dueDate,
            });
          }
          newInvoiceId = invoice.id;
        } else {
          newInvoiceId = null;
        }
      } else {
        newInvoiceId = null;
      }
    }
    if (newInvoiceId !== oldInvoiceId) {
      patch.invoiceId = newInvoiceId;
    }

    const updated = await updateTransaction(app.db, userId, id, patch);
    if (updated === null) {
      throw new NotFoundError("Transação não encontrada");
    }

    // Recomuta os totais das faturas afetadas pela troca de vínculo.
    if (oldInvoiceId !== null && oldInvoiceId !== newInvoiceId) {
      await recomputeInvoiceTotal(app.db, oldInvoiceId);
    }
    if (newInvoiceId !== null) {
      await recomputeInvoiceTotal(app.db, newInvoiceId);
    }

    // Receita: re-deriva as alocações (idempotente) quando campos econômicos mudam.
    if (
      updated.nature === "INCOME" &&
      (body.amount !== undefined ||
        body.competenceDate !== undefined ||
        body.incomeSourceId !== undefined ||
        body.accountId !== undefined)
    ) {
      const rules = await listAllocationRulesByUser(app.db, userId);
      const applicableRules = rules.filter((rule) =>
        isAllocationRuleApplicable(rule, {
          incomeSourceId: updated.incomeSourceId,
          sourceAccountId: updated.accountId,
          date: updated.transactionDate,
        }),
      );
      const computation = computeAllocations(updated.amount, applicableRules);
      await createAllocationsForIncome(
        app.db,
        userId,
        updated.id,
        updated.competenceDate,
        computation.allocations.map((allocation) => ({
          targetType: allocation.targetType,
          targetId: allocation.targetId,
          amount: allocation.amount,
        })),
      );
    }

    await auditMutation(app, request, {
      entityType: "transaction",
      entityId: id,
      action: "UPDATE",
      newValue: patch,
    });

    const splits = await listSplitsByTransactionIds(app.db, [id]);
    return toTransactionDto(updated, splits);
  });

  app.delete<{ Params: { id: string } }>("/transactions/:id", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"TransactionId">(request.params.id);

    const existing = await findTransactionByIdForUser(app.db, userId, id);
    if (existing === null) {
      throw new NotFoundError("Transação não encontrada");
    }
    if (existing.reversalOfId !== null) {
      throw new InvariantViolationError(
        "TRANSACTION_REVERSAL_LOCKED",
        "Estorno não pode ser cancelado",
      );
    }

    if (existing.status !== "CANCELLED") {
      const cancelled = await cancelTransaction(app.db, userId, id);
      if (cancelled === null) {
        throw new NotFoundError("Transação não encontrada");
      }

      // Receita cancelada remove as alocações derivadas (mantém o resumo consistente).
      if (existing.nature === "INCOME") {
        await removeAllocationsForIncome(app.db, userId, id);
      }
      // Despesa vinculada a fatura recomputa o total (transação cancelada sai da soma).
      if (existing.invoiceId !== null) {
        await recomputeInvoiceTotal(app.db, existing.invoiceId);
      }

      await auditMutation(app, request, {
        entityType: "transaction",
        entityId: id,
        action: "DELETE",
        newValue: { status: "CANCELLED" },
      });
    }

    return reply.status(204).send();
  });

  app.post<{ Params: { id: string } }>("/expenses/:id/reverse", async (request, reply) => {
    const userId = asId<"UserId">(request.user.sub);
    const id = asId<"TransactionId">(request.params.id);

    const original = await findTransactionByIdForUser(app.db, userId, id);
    if (original === null) {
      throw new NotFoundError("Despesa não encontrada");
    }
    if (original.nature !== "EXPENSE") {
      throw new InvariantViolationError(
        "TRANSACTION_NOT_REVERSIBLE",
        "Apenas despesas podem ser estornadas",
      );
    }
    if (original.status !== "REALIZED") {
      throw new InvariantViolationError(
        "TRANSACTION_NOT_REVERSIBLE",
        "Apenas despesas realizadas podem ser estornadas",
      );
    }
    if (original.reversalOfId !== null) {
      throw new InvariantViolationError(
        "TRANSACTION_NOT_REVERSIBLE",
        "Um estorno não pode ser estornado",
      );
    }

    const existingReversal = await findReversalOfTransaction(app.db, userId, original.id);
    if (existingReversal !== null) {
      throw new InvariantViolationError(
        "TRANSACTION_ALREADY_REVERSED",
        "Esta despesa já foi estornada",
      );
    }

    const originalSplits = await listSplitsByTransactionIds(app.db, [original.id]);
    const reversalSplits = originalSplits.map((split) => ({
      splitType: split.splitType,
      categoryId: split.categoryId,
      paymentInstrumentId: split.paymentInstrumentId,
      amount: split.amount.negate(),
    }));

    const reversal = await createTransaction(app.db, {
      userId,
      nature: "EXPENSE",
      description: `Estorno: ${original.description}`,
      amount: original.amount.negate(),
      transactionDate: todayISODate(),
      competenceDate: original.competenceDate,
      dueDate: null,
      settledAt: new Date(),
      status: "REALIZED",
      accountId: original.accountId,
      incomeSourceId: null,
      paymentInstrumentId: original.paymentInstrumentId,
      categoryId: original.categoryId,
      isEssential: original.isEssential,
      isCostOfLiving: original.isCostOfLiving,
      isPlanned: original.isPlanned,
      tags: original.tags,
      notes: original.notes,
      reversalOfId: original.id,
      invoiceId: original.invoiceId,
      recurringRuleId: null,
      recurrenceKey: null,
      splits: reversalSplits,
    });

    if (original.invoiceId !== null) {
      await recomputeInvoiceTotal(app.db, original.invoiceId);
    }

    await auditMutation(app, request, {
      entityType: "transaction",
      entityId: reversal.id,
      action: "REVERSE",
      newValue: { id: reversal.id, originalId: original.id },
    });

    const persistedSplits = await listSplitsByTransactionIds(app.db, [reversal.id]);
    reply.status(201);
    return toTransactionDto(reversal, persistedSplits);
  });
};
