import { and, asc, eq, inArray, ne } from "drizzle-orm";

import {
  InvariantViolationError,
  Money,
  asCompetence,
  asISODate,
  asId,
  newId,
} from "@oncontrol/domain-types";
import type {
  CategoryId,
  Competence,
  ISODateString,
  Installment,
  InstallmentId,
  InstallmentLeg,
  InstallmentPlan,
  InstallmentPlanId,
  PaymentInstrumentId,
  TransactionStatus,
  UserId,
} from "@oncontrol/domain-types";

import type { Db } from "../client";
import { auditLogs, installmentLegs, installmentPlans, installments } from "../schema";

type InstallmentPlanRow = typeof installmentPlans.$inferSelect;
type InstallmentLegRow = typeof installmentLegs.$inferSelect;
type InstallmentRow = typeof installments.$inferSelect;

function mapInstallmentPlanRow(row: InstallmentPlanRow): InstallmentPlan {
  return {
    id: asId<"InstallmentPlanId">(row.id),
    userId: asId<"UserId">(row.userId),
    description: row.description,
    categoryId: row.categoryId === null ? null : asId<"CategoryId">(row.categoryId),
    totalAmount: Money.fromDecimal(row.totalAmount),
    purchaseDate: asISODate(row.purchaseDate),
    startDate: asISODate(row.startDate),
    isEssential: row.isEssential,
    isCostOfLiving: row.isCostOfLiving,
    status: row.status as TransactionStatus,
  };
}

function mapInstallmentLegRow(row: InstallmentLegRow): InstallmentLeg {
  return {
    id: asId<"InstallmentLegId">(row.id),
    installmentPlanId: asId<"InstallmentPlanId">(row.installmentPlanId),
    paymentInstrumentId: asId<"PaymentInstrumentId">(row.paymentInstrumentId),
    financedAmount: Money.fromDecimal(row.financedAmount),
    installmentCount: row.installmentCount,
    firstCompetenceDate: asCompetence(row.firstCompetenceDate),
    firstDueDate: asISODate(row.firstDueDate),
  };
}

function mapInstallmentRow(row: InstallmentRow): Installment {
  return {
    id: asId<"InstallmentId">(row.id),
    installmentLegId: asId<"InstallmentLegId">(row.installmentLegId),
    sequence: row.sequence,
    amount: Money.fromDecimal(row.amount),
    competenceDate: asCompetence(row.competenceDate),
    dueDate: asISODate(row.dueDate),
    status: row.status as TransactionStatus,
    invoiceId: row.invoiceId === null ? null : asId<"CreditCardInvoiceId">(row.invoiceId),
    transactionId: row.transactionId === null ? null : asId<"TransactionId">(row.transactionId),
  };
}

export interface InstallmentToPersist {
  sequence: number;
  amount: Money;
  competenceDate: Competence;
  dueDate: ISODateString;
}

export interface CreateInstallmentPlanInput {
  userId: UserId;
  description: string;
  categoryId: CategoryId | null;
  totalAmount: Money;
  purchaseDate: ISODateString;
  startDate: ISODateString;
  isEssential: boolean;
  isCostOfLiving: boolean;
  legs: Array<{
    paymentInstrumentId: PaymentInstrumentId;
    financedAmount: Money;
    installmentCount: number;
    firstCompetenceDate: Competence;
    firstDueDate: ISODateString;
    installments: InstallmentToPersist[];
  }>;
}

export interface CreatedInstallmentPlan {
  plan: InstallmentPlan;
  legs: InstallmentLeg[];
  installments: Installment[];
}

/**
 * Cria um compromisso parcelado com suas partes e prestações em uma única
 * transação SQL (RNF-002). As prestações são recebidas já computadas pelo domínio
 * (`computeInstallments`); a persistência não aplica regras financeiras.
 */
export async function createInstallmentPlan(
  db: Db,
  input: CreateInstallmentPlanInput,
): Promise<CreatedInstallmentPlan> {
  const planId = newId<"InstallmentPlanId">();

  return db.transaction(async (tx) => {
    const planRows = await tx
      .insert(installmentPlans)
      .values({
        id: planId,
        userId: input.userId,
        description: input.description,
        categoryId: input.categoryId,
        totalAmount: input.totalAmount.toDecimal(),
        purchaseDate: input.purchaseDate,
        startDate: input.startDate,
        isEssential: input.isEssential,
        isCostOfLiving: input.isCostOfLiving,
        status: "PLANNED",
      })
      .returning();
    const planRow = planRows[0];
    if (planRow === undefined) {
      throw new InvariantViolationError(
        "DB_EMPTY_RESULT",
        "INSERT de compromisso parcelado não retornou linha",
      );
    }

    const createdLegs: InstallmentLeg[] = [];
    const createdInstallments: Installment[] = [];
    for (const legInput of input.legs) {
      const legId = newId<"InstallmentLegId">();
      const legRows = await tx
        .insert(installmentLegs)
        .values({
          id: legId,
          installmentPlanId: planId,
          paymentInstrumentId: legInput.paymentInstrumentId,
          financedAmount: legInput.financedAmount.toDecimal(),
          installmentCount: legInput.installmentCount,
          firstCompetenceDate: legInput.firstCompetenceDate,
          firstDueDate: legInput.firstDueDate,
        })
        .returning();
      const legRow = legRows[0];
      if (legRow === undefined) {
        throw new InvariantViolationError(
          "DB_EMPTY_RESULT",
          "INSERT de parte parcelada não retornou linha",
        );
      }
      createdLegs.push(mapInstallmentLegRow(legRow));

      if (legInput.installments.length > 0) {
        const installmentRows = await tx
          .insert(installments)
          .values(
            legInput.installments.map((installment) => ({
              id: newId<"InstallmentId">(),
              installmentLegId: legId,
              sequence: installment.sequence,
              amount: installment.amount.toDecimal(),
              competenceDate: installment.competenceDate,
              dueDate: installment.dueDate,
              status: "PLANNED",
              invoiceId: null,
              transactionId: null,
            })),
          )
          .returning();
        createdInstallments.push(...installmentRows.map(mapInstallmentRow));
      }
    }

    return {
      plan: mapInstallmentPlanRow(planRow),
      legs: createdLegs,
      installments: createdInstallments,
    };
  });
}

/** Busca um compromisso parcelado pelo id, apenas se pertencer ao usuário. */
export async function findInstallmentPlanByIdForUser(
  db: Db,
  userId: UserId,
  id: InstallmentPlanId,
): Promise<InstallmentPlan | null> {
  const rows = await db
    .select()
    .from(installmentPlans)
    .where(and(eq(installmentPlans.userId, userId), eq(installmentPlans.id, id)));
  const row = rows[0];
  return row ? mapInstallmentPlanRow(row) : null;
}

/** Lista os compromissos parcelados do usuário em ordem de criação reversa. */
export async function listInstallmentPlansByUser(
  db: Db,
  userId: UserId,
): Promise<InstallmentPlan[]> {
  const rows = await db.select().from(installmentPlans).where(eq(installmentPlans.userId, userId));
  return rows.map(mapInstallmentPlanRow);
}

/** Lista as partes de um compromisso parcelado. */
export async function listInstallmentLegsByPlan(
  db: Db,
  planId: InstallmentPlanId,
): Promise<InstallmentLeg[]> {
  const rows = await db
    .select()
    .from(installmentLegs)
    .where(eq(installmentLegs.installmentPlanId, planId));
  return rows.map(mapInstallmentLegRow);
}

/** Lista as prestações de todas as partes de um compromisso (por vencimento e sequência). */
export async function listInstallmentsByPlan(
  db: Db,
  planId: InstallmentPlanId,
): Promise<Installment[]> {
  const rows = await db
    .select({ installment: installments })
    .from(installments)
    .innerJoin(installmentLegs, eq(installments.installmentLegId, installmentLegs.id))
    .where(eq(installmentLegs.installmentPlanId, planId))
    .orderBy(asc(installments.dueDate), asc(installments.sequence));
  return rows.map((row) => mapInstallmentRow(row.installment));
}

/** Busca uma prestação pelo id, apenas se o compromisso pertencer ao usuário. */
export async function findInstallmentByIdForUser(
  db: Db,
  userId: UserId,
  id: InstallmentId,
): Promise<Installment | null> {
  const rows = await db
    .select({ installment: installments })
    .from(installments)
    .innerJoin(installmentLegs, eq(installments.installmentLegId, installmentLegs.id))
    .innerJoin(installmentPlans, eq(installmentLegs.installmentPlanId, installmentPlans.id))
    .where(and(eq(installmentPlans.userId, userId), eq(installments.id, id)));
  const row = rows[0];
  return row ? mapInstallmentRow(row.installment) : null;
}

export interface InstallmentWithContext {
  installment: Installment;
  planId: InstallmentPlanId;
  planDescription: string;
  paymentInstrumentId: PaymentInstrumentId;
}

/** Lista as prestações do usuário com o contexto do compromisso (timeline — RF-026). */
export async function listInstallmentsByUser(
  db: Db,
  userId: UserId,
): Promise<InstallmentWithContext[]> {
  const rows = await db
    .select({
      installment: installments,
      planId: installmentPlans.id,
      planDescription: installmentPlans.description,
      paymentInstrumentId: installmentLegs.paymentInstrumentId,
    })
    .from(installments)
    .innerJoin(installmentLegs, eq(installments.installmentLegId, installmentLegs.id))
    .innerJoin(installmentPlans, eq(installmentLegs.installmentPlanId, installmentPlans.id))
    .where(eq(installmentPlans.userId, userId))
    .orderBy(asc(installments.dueDate), asc(installments.sequence));
  return rows.map((row) => ({
    installment: mapInstallmentRow(row.installment),
    planId: asId<"InstallmentPlanId">(row.planId),
    planDescription: row.planDescription,
    paymentInstrumentId: asId<"PaymentInstrumentId">(row.paymentInstrumentId),
  }));
}

export interface UpdateInstallmentPatch {
  amount?: Money;
  dueDate?: ISODateString;
  status?: TransactionStatus;
}

/**
 * Ajusta uma prestação individual (RF-024) e registra o histórico da alteração na
 * trilha de auditoria (`audit_logs`). Retorna `null` se a prestação não existir ou
 * não pertencer ao usuário.
 */
export async function updateInstallment(
  db: Db,
  userId: UserId,
  id: InstallmentId,
  patch: UpdateInstallmentPatch,
): Promise<Installment | null> {
  const current = await findInstallmentByIdForUser(db, userId, id);
  if (current === null) {
    return null;
  }

  const set: Partial<typeof installments.$inferInsert> = {};
  if (patch.amount !== undefined) set.amount = patch.amount.toDecimal();
  if (patch.dueDate !== undefined) set.dueDate = patch.dueDate;
  if (patch.status !== undefined) set.status = patch.status;

  if (Object.keys(set).length === 0) {
    return current;
  }

  return db.transaction(async (tx) => {
    const rows = await tx.update(installments).set(set).where(eq(installments.id, id)).returning();
    const row = rows[0];
    if (row === undefined) {
      throw new InvariantViolationError(
        "DB_EMPTY_RESULT",
        "UPDATE de prestação não retornou linha",
      );
    }

    await tx.insert(auditLogs).values({
      id: newId<"AuditLogId">(),
      userId,
      entityType: "installment",
      entityId: id,
      action: "UPDATE",
      previousValue: JSON.stringify({
        amount: current.amount.toDecimal(),
        dueDate: current.dueDate,
        status: current.status,
      }),
      newValue: JSON.stringify({
        amount: patch.amount?.toDecimal() ?? current.amount.toDecimal(),
        dueDate: patch.dueDate ?? current.dueDate,
        status: patch.status ?? current.status,
      }),
      origin: "api",
      requestId: null,
    });

    return mapInstallmentRow(row);
  });
}

/**
 * Cancela (soft delete) um compromisso parcelado: marca o plano e as prestações
 * ainda não realizadas como `CANCELLED`. Prestações `REALIZED` são preservadas
 * (histórico — RN-017). Retorna `null` se o plano não existir ou não pertencer
 * ao usuário.
 */
export async function cancelInstallmentPlan(
  db: Db,
  userId: UserId,
  id: InstallmentPlanId,
): Promise<InstallmentPlan | null> {
  const plan = await findInstallmentPlanByIdForUser(db, userId, id);
  if (plan === null) {
    return null;
  }
  if (plan.status === "CANCELLED") {
    return plan;
  }

  return db.transaction(async (tx) => {
    await tx
      .update(installmentPlans)
      .set({ status: "CANCELLED" })
      .where(and(eq(installmentPlans.userId, userId), eq(installmentPlans.id, id)));

    const legIds = tx
      .select({ id: installmentLegs.id })
      .from(installmentLegs)
      .where(eq(installmentLegs.installmentPlanId, id));

    await tx
      .update(installments)
      .set({ status: "CANCELLED" })
      .where(
        and(inArray(installments.installmentLegId, legIds), ne(installments.status, "REALIZED")),
      );

    const rows = await tx
      .select()
      .from(installmentPlans)
      .where(and(eq(installmentPlans.userId, userId), eq(installmentPlans.id, id)));
    const row = rows[0];
    return row ? mapInstallmentPlanRow(row) : null;
  });
}
