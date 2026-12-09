import {
  findPaymentInstrumentByIdForUser,
  generateRecurringOccurrences,
  listActiveRecurringRules,
} from "@oncontrol/db";
import type { Db } from "@oncontrol/db";
import { computeRecurringOccurrences } from "@oncontrol/domain-types";
import type { AccountId, Competence } from "@oncontrol/domain-types";

export interface GenerationResult {
  rulesProcessed: number;
  occurrencesGenerated: number;
}

/**
 * Materializa as ocorrências das regras recorrentes ativas dentro de uma janela
 * de competências.
 *
 * Para cada regra `MONTHLY`, resolve a conta de destino a partir do instrumento
 * padrão (quando ele aponta para uma conta — ex.: débito automático, boleto,
 * débito, pix) e gera as ocorrências de forma idempotente (RNF-010). Regras de
 * outras frequências são persistidas, mas a materialização automática fica para
 * uma etapa futura.
 */
export async function runRecurringGeneration(
  db: Db,
  fromCompetence: Competence,
  toCompetence: Competence,
): Promise<GenerationResult> {
  const rules = await listActiveRecurringRules(db);
  let occurrencesGenerated = 0;

  for (const rule of rules) {
    if (rule.frequency !== "MONTHLY") {
      continue;
    }

    let accountId: AccountId | null = null;
    if (rule.paymentInstrumentId !== null) {
      const instrument = await findPaymentInstrumentByIdForUser(
        db,
        rule.userId,
        rule.paymentInstrumentId,
      );
      accountId = instrument?.accountId ?? null;
    }

    const occurrences = computeRecurringOccurrences(rule, { fromCompetence, toCompetence });
    occurrencesGenerated += await generateRecurringOccurrences(db, rule, occurrences, accountId);
  }

  return { rulesProcessed: rules.length, occurrencesGenerated };
}
