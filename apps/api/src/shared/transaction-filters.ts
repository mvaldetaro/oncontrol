import type { TransactionFilters } from "@oncontrol/db";
import { asISODate, asId } from "@oncontrol/domain-types";
import type { TransactionNature, TransactionStatus } from "@oncontrol/domain-types";

/**
 * Dados de query de movimentações já validados pelo `transactionFilterSchema`
 * (strings de id/data ainda não marcadas). Convertidos para os filtros tipados
 * do repositório, evitando duplicar o mapeamento entre os módulos de
 * transações e de exportação (RF-036).
 */
export interface TransactionFilterQuery {
  nature?: TransactionNature;
  accountId?: string;
  incomeSourceId?: string;
  categoryId?: string;
  paymentInstrumentId?: string;
  creditCardId?: string;
  isEssential?: boolean;
  isCostOfLiving?: boolean;
  isPlanned?: boolean;
  recurring?: boolean;
  installment?: boolean;
  status?: TransactionStatus;
  startDate?: string;
  endDate?: string;
  limit?: number;
}

export function buildTransactionFilters(query: TransactionFilterQuery): TransactionFilters {
  return {
    nature: query.nature,
    accountId: query.accountId === undefined ? undefined : asId<"AccountId">(query.accountId),
    incomeSourceId:
      query.incomeSourceId === undefined ? undefined : asId<"IncomeSourceId">(query.incomeSourceId),
    categoryId: query.categoryId === undefined ? undefined : asId<"CategoryId">(query.categoryId),
    paymentInstrumentId:
      query.paymentInstrumentId === undefined
        ? undefined
        : asId<"PaymentInstrumentId">(query.paymentInstrumentId),
    creditCardId:
      query.creditCardId === undefined ? undefined : asId<"CreditCardId">(query.creditCardId),
    isEssential: query.isEssential,
    isCostOfLiving: query.isCostOfLiving,
    isPlanned: query.isPlanned,
    recurring: query.recurring,
    installment: query.installment,
    status: query.status,
    startDate: query.startDate === undefined ? undefined : asISODate(query.startDate),
    endDate: query.endDate === undefined ? undefined : asISODate(query.endDate),
    limit: query.limit,
  };
}
