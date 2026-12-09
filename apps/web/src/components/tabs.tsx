import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useCreateForm } from "../hooks/useCreateForm";
import { useResourceList } from "../hooks/useResourceList";
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABELS,
  ALLOCATION_TARGET_LABELS,
  ALLOCATION_TARGET_TYPES,
  AMOUNT_MODES,
  AMOUNT_MODE_LABELS,
  ApiRequestError,
  DATE_PATTERN,
  GOAL_STATUS_LABELS,
  INCOME_SOURCE_TYPES,
  INCOME_SOURCE_TYPE_LABELS,
  INVOICE_STATUS_LABELS,
  MONEY_PATTERN,
  PAYMENT_INSTRUMENT_TYPES,
  PAYMENT_INSTRUMENT_TYPE_LABELS,
  RECURRING_FREQUENCIES,
  RECURRING_FREQUENCY_LABELS,
  TRANSACTION_STATUS_LABELS,
  contributeToGoal,
  createAccount,
  createAllocationRule,
  createBudget,
  createCategory,
  createCreditCard,
  createExpense,
  createGoal,
  createIncome,
  createIncomeSource,
  createInstallmentPlan,
  createPaymentInstrument,
  createRecurringRule,
  createTransfer,
  deleteAllocationRule,
  deleteCategory,
  deleteCreditCard,
  deleteInstallment,
  deleteInstallmentPlan,
  deleteRecurringRule,
  deleteTransaction,
  deleteTransfer,
  getAllocationsSummary,
  getCashNeeds,
  listAccountRestrictions,
  listAccounts,
  listAllocationRules,
  listBudgets,
  listCategories,
  listCreditCards,
  listGoals,
  listIncomeSources,
  listInstallmentPlans,
  listInstallments,
  listInvoices,
  listPaymentInstruments,
  listRecurringRules,
  listTransactions,
  listTransfers,
  setAccountRestrictions,
  settleInvoice,
  updateAllocationRule,
  updateCategory,
  updateCreditCard,
  updateRecurringRule,
  updateTransaction,
  updateTransfer,
} from "../services/api";
import type {
  Account,
  AccountRestriction,
  AccountType,
  AllocationRule,
  AllocationTargetType,
  AllocationsSummary,
  AmountMode,
  CashNeed,
  Category,
  CreateAccountInput,
  CreateGoalInput,
  CreateInstallmentLegInput,
  CreatePaymentInstrumentInput,
  CreateRecurringRuleInput,
  CreditCard,
  Goal,
  IncomeSourceType,
  InstallmentPlan,
  InstallmentTimelineItem,
  Invoice,
  PaymentInstrumentType,
  RecurringFrequency,
  RecurringRule,
  Transaction,
  Transfer,
} from "../services/api";
import {
  Alert,
  Badge,
  Button,
  Card,
  FormCard,
  ListPanel,
  ListRow,
  RowActions,
  Select,
  Spinner,
  TextInput,
  formatDate,
  formatMoney,
} from "./ui";
import type { SelectOption } from "./ui";

const ACCOUNT_TYPE_OPTIONS: SelectOption[] = ACCOUNT_TYPES.map((type) => ({
  value: type,
  label: ACCOUNT_TYPE_LABELS[type],
}));

const INCOME_SOURCE_TYPE_OPTIONS: SelectOption[] = INCOME_SOURCE_TYPES.map((type) => ({
  value: type,
  label: INCOME_SOURCE_TYPE_LABELS[type],
}));

const PAYMENT_INSTRUMENT_TYPE_OPTIONS: SelectOption[] = PAYMENT_INSTRUMENT_TYPES.map((type) => ({
  value: type,
  label: PAYMENT_INSTRUMENT_TYPE_LABELS[type],
}));

function accountSubtitle(account: Account): string {
  if (account.type === "BENEFIT") {
    const parts: string[] = [];
    if (account.benefitPayingSource !== null && account.benefitPayingSource !== "") {
      parts.push(account.benefitPayingSource);
    }
    if (account.benefitCreditDay !== null) {
      parts.push(`crédito dia ${account.benefitCreditDay}`);
    }
    if (account.benefitExpiresAt !== null) {
      parts.push(`vence ${formatDate(account.benefitExpiresAt)}`);
    }
    return parts.join(" · ");
  }
  return account.institution ?? "";
}

/** Confirma e executa uma exclusão (soft delete) e recarrega a lista. */
async function removeItem(
  confirmMessage: string,
  run: () => Promise<void>,
  reload: () => Promise<unknown>,
): Promise<void> {
  if (!window.confirm(confirmMessage)) {
    return;
  }
  try {
    await run();
    await reload();
  } catch (err) {
    window.alert(err instanceof ApiRequestError ? err.message : "Não foi possível excluir.");
  }
}

// ---------------------------------------------------------------------------
// Contas
// ---------------------------------------------------------------------------

export function ContasTab() {
  const { items, loading, error, reload } = useResourceList(listAccounts);
  const categories = useResourceList(listCategories);
  const create = useCreateForm();

  const [balances, setBalances] = useState<Map<string, CashNeed>>(new Map());

  const loadBalances = useCallback(async () => {
    try {
      const data = await getCashNeeds();
      const map = new Map<string, CashNeed>();
      for (const item of data.accounts) map.set(item.accountId, item);
      setBalances(map);
    } catch {
      // Mantém o mapa anterior; o saldo derivado é opcional na listagem.
    }
  }, []);

  useEffect(() => {
    void loadBalances();
  }, [loadBalances]);

  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("CHECKING");
  const [initialBalance, setInitialBalance] = useState("");
  const [institution, setInstitution] = useState("");
  const [benefitPayingSource, setBenefitPayingSource] = useState("");
  const [benefitCreditDay, setBenefitCreditDay] = useState("");
  const [benefitExpiresAt, setBenefitExpiresAt] = useState("");

  function buildPayload(): CreateAccountInput {
    const payload: CreateAccountInput = {
      name: name.trim(),
      type,
      institution: institution.trim() !== "" ? institution.trim() : undefined,
    };
    if (initialBalance.trim() !== "") {
      payload.initialBalance = initialBalance.trim();
    }
    if (type === "BENEFIT") {
      if (benefitPayingSource.trim() !== "") {
        payload.benefitPayingSource = benefitPayingSource.trim();
      }
      if (benefitCreditDay.trim() !== "") {
        payload.benefitCreditDay = Number(benefitCreditDay.trim());
      }
      if (benefitExpiresAt.trim() !== "") {
        payload.benefitExpiresAt = benefitExpiresAt.trim();
      }
    }
    return payload;
  }

  function validate(): string | null {
    if (name.trim() === "") {
      return "Informe o nome da conta.";
    }
    if (initialBalance.trim() !== "" && !MONEY_PATTERN.test(initialBalance.trim())) {
      return "Saldo inicial deve ser um valor decimal válido (ex.: 1000.50).";
    }
    if (type === "BENEFIT") {
      const day = benefitCreditDay.trim();
      if (day !== "" && (Number.isNaN(Number(day)) || Number(day) < 1 || Number(day) > 31)) {
        return "Dia de crédito deve ser um número entre 1 e 31.";
      }
      if (benefitExpiresAt.trim() !== "" && !DATE_PATTERN.test(benefitExpiresAt.trim())) {
        return "Data de expiração deve estar no formato AAAA-MM-DD.";
      }
    }
    return null;
  }

  function reset() {
    setName("");
    setType("CHECKING");
    setInitialBalance("");
    setInstitution("");
    setBenefitPayingSource("");
    setBenefitCreditDay("");
    setBenefitExpiresAt("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      const validationError = validate();
      if (validationError !== null) {
        throw new Error(validationError);
      }
      await createAccount(buildPayload());
      reset();
      await Promise.all([reload(), loadBalances()]);
    });
  }

  // Editor de restrições por categoria das contas de benefício (RN-007).
  const benefitAccountOptions: SelectOption[] = useMemo(
    () =>
      items
        .filter((account) => account.type === "BENEFIT")
        .map((account) => ({
          value: account.id,
          label: account.name,
        })),
    [items],
  );

  const categoryOptions: SelectOption[] = useMemo(
    () => categories.items.map((category) => ({ value: category.id, label: category.name })),
    [categories.items],
  );

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of categories.items) map.set(category.id, category.name);
    return map;
  }, [categories.items]);

  const [restrictionAccountId, setRestrictionAccountId] = useState("");
  const [restrictions, setRestrictions] = useState<AccountRestriction[]>([]);
  const [restrictionCategoryId, setRestrictionCategoryId] = useState("");
  const [restrictionMode, setRestrictionMode] = useState<"ALLOW" | "DENY">("ALLOW");

  const loadRestrictions = useCallback(async (accountId: string) => {
    if (accountId === "") {
      setRestrictions([]);
      return;
    }
    try {
      setRestrictions(await listAccountRestrictions(accountId));
    } catch {
      setRestrictions([]);
    }
  }, []);

  useEffect(() => {
    void loadRestrictions(restrictionAccountId);
  }, [restrictionAccountId, loadRestrictions]);

  function handleAddRestriction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (restrictionAccountId === "" || restrictionCategoryId === "") return;
    const next = [...restrictions, { categoryId: restrictionCategoryId, mode: restrictionMode }];
    void setAccountRestrictions(restrictionAccountId, next)
      .then(setRestrictions)
      .catch(() => {});
    setRestrictionCategoryId("");
  }

  function handleRemoveRestriction(categoryId: string) {
    if (restrictionAccountId === "") return;
    const next = restrictions.filter((restriction) => restriction.categoryId !== categoryId);
    void setAccountRestrictions(restrictionAccountId, next)
      .then(setRestrictions)
      .catch(() => {});
  }

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <ListPanel
          title="Contas"
          loading={loading}
          error={error}
          items={items}
          emptyMessage="Nenhuma conta cadastrada"
          emptyHint="Crie sua primeira conta para começar a organizar seu dinheiro."
          getKey={(account) => account.id}
          onRetry={() => void reload()}
          renderItem={(account) => {
            const balance = balances.get(account.id);
            return (
              <ListRow
                title={account.name}
                subtitle={[
                  accountSubtitle(account),
                  balance !== undefined
                    ? `Livre ${formatMoney(balance.freeBalance)} · Reservado ${formatMoney(balance.reservedBalance)}`
                    : "",
                ]
                  .filter((part) => part !== "")
                  .join(" · ")}
                meta={
                  balance !== undefined
                    ? formatMoney(balance.balance)
                    : formatMoney(account.initialBalance)
                }
                badge={
                  <Badge tone={account.type === "BENEFIT" ? "green" : "neutral"}>
                    {ACCOUNT_TYPE_LABELS[account.type]}
                  </Badge>
                }
              />
            );
          }}
        />
        <FormCard
          title="Nova conta"
          subtitle="Contas são o ponto de partida do seu fluxo financeiro."
          submitting={create.submitting}
          error={create.error}
          success={create.success}
          onSubmit={handleSubmit}
        >
          <TextInput
            label="Nome"
            name="account-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ex.: Conta principal"
            autoComplete="off"
          />
          <Select
            label="Tipo"
            name="account-type"
            value={type}
            onChange={(event) => setType(event.target.value as AccountType)}
            options={ACCOUNT_TYPE_OPTIONS}
          />
          <TextInput
            label="Saldo inicial"
            name="account-initial-balance"
            value={initialBalance}
            onChange={(event) => setInitialBalance(event.target.value)}
            placeholder="0"
            inputMode="decimal"
            hint="Valor decimal (opcional)."
          />
          <TextInput
            label="Instituição"
            name="account-institution"
            value={institution}
            onChange={(event) => setInstitution(event.target.value)}
            placeholder="Ex.: Nubank"
            autoComplete="off"
          />
          {type === "BENEFIT" ? (
            <>
              <TextInput
                label="Fonte pagadora do benefício"
                name="account-benefit-source"
                value={benefitPayingSource}
                onChange={(event) => setBenefitPayingSource(event.target.value)}
                placeholder="Ex.: Vale Alimentação"
                autoComplete="off"
              />
              <TextInput
                label="Dia de crédito"
                name="account-benefit-credit-day"
                value={benefitCreditDay}
                onChange={(event) => setBenefitCreditDay(event.target.value)}
                placeholder="Ex.: 20"
                inputMode="numeric"
                hint="Dia do mês em que o benefício é creditado."
              />
              <TextInput
                label="Expira em"
                name="account-benefit-expires-at"
                value={benefitExpiresAt}
                onChange={(event) => setBenefitExpiresAt(event.target.value)}
                placeholder="AAAA-MM-DD"
                hint="Data de expiração do benefício (opcional)."
              />
            </>
          ) : null}
        </FormCard>
      </div>

      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-semibold text-ink">Restrições de benefício</h2>
          <p className="mt-0.5 text-xs text-muted">
            Categorias permitidas ou negadas para contas de benefício (RN-007).
          </p>
        </div>
        <div className="flex flex-col gap-4 p-5">
          <Select
            label="Conta de benefício"
            name="restriction-account"
            value={restrictionAccountId}
            onChange={(event) => setRestrictionAccountId(event.target.value)}
            options={benefitAccountOptions}
            placeholder="Selecione a conta"
          />
          {restrictionAccountId !== "" ? (
            <>
              <ul className="divide-y divide-line">
                {restrictions.map((restriction) => (
                  <li
                    key={restriction.categoryId}
                    className="flex items-center justify-between py-2"
                  >
                    <span className="text-sm text-ink">
                      {categoryNameById.get(restriction.categoryId) ?? restriction.categoryId}
                    </span>
                    <div className="flex items-center gap-3">
                      <Badge tone={restriction.mode === "ALLOW" ? "green" : "red"}>
                        {restriction.mode === "ALLOW" ? "Permitida" : "Negada"}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => handleRemoveRestriction(restriction.categoryId)}
                        className="text-xs text-error hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <form className="flex items-end gap-3" onSubmit={handleAddRestriction}>
                <div className="flex-1">
                  <Select
                    label="Categoria"
                    name="restriction-category"
                    value={restrictionCategoryId}
                    onChange={(event) => setRestrictionCategoryId(event.target.value)}
                    options={categoryOptions}
                    placeholder="Selecione a categoria"
                  />
                </div>
                <div className="w-36">
                  <Select
                    label="Modo"
                    name="restriction-mode"
                    value={restrictionMode}
                    onChange={(event) => setRestrictionMode(event.target.value as "ALLOW" | "DENY")}
                    options={[
                      { value: "ALLOW", label: "Permitir" },
                      { value: "DENY", label: "Negar" },
                    ]}
                  />
                </div>
                <Button type="submit">Adicionar</Button>
              </form>
            </>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fontes de receita
// ---------------------------------------------------------------------------

export function FontesTab() {
  const { items, loading, error, reload } = useResourceList(listIncomeSources);
  const create = useCreateForm();

  const [name, setName] = useState("");
  const [type, setType] = useState<IncomeSourceType>("SALARY");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      if (name.trim() === "") {
        throw new Error("Informe o nome da fonte de receita.");
      }
      await createIncomeSource({ name: name.trim(), type });
      setName("");
      setType("SALARY");
      await reload();
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ListPanel
        title="Fontes de receita"
        loading={loading}
        error={error}
        items={items}
        emptyMessage="Nenhuma fonte de receita cadastrada"
        emptyHint="Cadastre de onde vem o seu dinheiro: salário, benefícios, freelas…"
        getKey={(source) => source.id}
        onRetry={() => void reload()}
        renderItem={(source) => (
          <ListRow
            title={source.name}
            badge={<Badge>{INCOME_SOURCE_TYPE_LABELS[source.type]}</Badge>}
          />
        )}
      />
      <FormCard
        title="Nova fonte"
        subtitle="Origem dos recursos que entram nas suas contas."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        onSubmit={handleSubmit}
      >
        <TextInput
          label="Nome"
          name="income-source-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Salário mensal"
          autoComplete="off"
        />
        <Select
          label="Tipo"
          name="income-source-type"
          value={type}
          onChange={(event) => setType(event.target.value as IncomeSourceType)}
          options={INCOME_SOURCE_TYPE_OPTIONS}
        />
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export function CategoriasTab() {
  const { items, loading, error, reload } = useResourceList(listCategories);
  const create = useCreateForm();

  const [name, setName] = useState("");
  const [parentId, setParentId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of items) {
      map.set(category.id, category.name);
    }
    return map;
  }, [items]);

  const parentOptions: SelectOption[] = useMemo(
    () => items.map((category) => ({ value: category.id, label: category.name })),
    [items],
  );

  function startEdit(category: Category) {
    setEditingId(category.id);
    setName(category.name);
    setParentId(category.parentId ?? "");
  }

  function cancelEdit() {
    setEditingId(null);
    setName("");
    setParentId("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      if (name.trim() === "") {
        throw new Error("Informe o nome da categoria.");
      }
      if (editingId !== null) {
        await updateCategory(editingId, {
          name: name.trim(),
          parentId: parentId === "" ? null : parentId,
        });
      } else {
        await createCategory({
          name: name.trim(),
          parentId: parentId === "" ? undefined : parentId,
        });
      }
      cancelEdit();
      await reload();
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ListPanel
        title="Categorias"
        loading={loading}
        error={error}
        items={items}
        emptyMessage="Nenhuma categoria cadastrada"
        emptyHint="Crie categorias para classificar suas despesas."
        getKey={(category) => category.id}
        onRetry={() => void reload()}
        renderItem={(category) => {
          const parentName =
            category.parentId !== null ? (nameById.get(category.parentId) ?? "—") : null;
          return (
            <ListRow
              title={category.name}
              subtitle={parentName !== null ? `Subcategoria de ${parentName}` : "Categoria raiz"}
              badge={
                category.type !== null && category.type !== "" ? (
                  <Badge tone="violet">{category.type}</Badge>
                ) : undefined
              }
              actions={
                <RowActions
                  onEdit={() => startEdit(category)}
                  onDelete={() =>
                    void removeItem(
                      `Excluir a categoria "${category.name}"?`,
                      () => deleteCategory(category.id),
                      reload,
                    )
                  }
                />
              }
            />
          );
        }}
      />
      <FormCard
        title={editingId !== null ? "Editar categoria" : "Nova categoria"}
        subtitle="Organize despesas em categorias e subcategorias."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        submitLabel={editingId !== null ? "Salvar alterações" : "Salvar"}
        onCancel={editingId !== null ? cancelEdit : undefined}
        onSubmit={handleSubmit}
      >
        <TextInput
          label="Nome"
          name="category-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Moradia"
          autoComplete="off"
        />
        <Select
          label="Categoria pai"
          name="category-parent"
          value={parentId}
          onChange={(event) => setParentId(event.target.value)}
          options={parentOptions}
          placeholder="Nenhuma (categoria raiz)"
          hint="Opcional."
        />
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Instrumentos de pagamento
// ---------------------------------------------------------------------------

export function InstrumentosTab() {
  const { items, loading, error, reload } = useResourceList(listPaymentInstruments);
  const accounts = useResourceList(listAccounts);
  const cards = useResourceList(listCreditCards);
  const create = useCreateForm();

  const [name, setName] = useState("");
  const [type, setType] = useState<PaymentInstrumentType>("PIX");
  const [accountId, setAccountId] = useState("");
  const [creditCardId, setCreditCardId] = useState("");

  const benefitAccountOptions: SelectOption[] = useMemo(
    () =>
      accounts.items
        .filter((account) => account.type === "BENEFIT")
        .map((account) => ({ value: account.id, label: account.name })),
    [accounts.items],
  );

  const creditCardOptions: SelectOption[] = useMemo(
    () => cards.items.map((card) => ({ value: card.id, label: card.name })),
    [cards.items],
  );

  function reset() {
    setName("");
    setType("PIX");
    setAccountId("");
    setCreditCardId("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      if (name.trim() === "") {
        throw new Error("Informe o nome do instrumento.");
      }
      const payload: CreatePaymentInstrumentInput = { name: name.trim(), type };
      if (type === "BENEFIT_CARD") {
        if (accountId === "") throw new Error("Selecione a conta de benefício.");
        payload.accountId = accountId;
      }
      if (type === "CREDIT_CARD") {
        if (creditCardId === "") throw new Error("Selecione o cartão de crédito.");
        payload.creditCardId = creditCardId;
      }
      await createPaymentInstrument(payload);
      reset();
      await reload();
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ListPanel
        title="Instrumentos"
        loading={loading}
        error={error}
        items={items}
        emptyMessage="Nenhum instrumento cadastrado"
        emptyHint="Cadastre os meios que você usa para pagar: Pix, débito, cartão…"
        getKey={(instrument) => instrument.id}
        onRetry={() => void reload()}
        renderItem={(instrument) => (
          <ListRow
            title={instrument.name}
            subtitle={[
              instrument.type === "BENEFIT_CARD" && instrument.accountId !== null
                ? `conta ${accounts.items.find((a) => a.id === instrument.accountId)?.name ?? ""}`
                : "",
              instrument.type === "CREDIT_CARD" && instrument.creditCardId !== null
                ? `cartão ${cards.items.find((c) => c.id === instrument.creditCardId)?.name ?? ""}`
                : "",
            ]
              .filter((part) => part !== "")
              .join(" · ")}
            badge={<Badge>{PAYMENT_INSTRUMENT_TYPE_LABELS[instrument.type]}</Badge>}
          />
        )}
      />
      <FormCard
        title="Novo instrumento"
        subtitle="Meio de pagamento usado nas suas despesas."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        onSubmit={handleSubmit}
      >
        <TextInput
          label="Nome"
          name="instrument-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Pix pessoal"
          autoComplete="off"
        />
        <Select
          label="Tipo"
          name="instrument-type"
          value={type}
          onChange={(event) => setType(event.target.value as PaymentInstrumentType)}
          options={PAYMENT_INSTRUMENT_TYPE_OPTIONS}
        />
        {type === "BENEFIT_CARD" ? (
          <Select
            label="Conta de benefício"
            name="instrument-account"
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            options={benefitAccountOptions}
            placeholder="Selecione a conta"
          />
        ) : null}
        {type === "CREDIT_CARD" ? (
          <Select
            label="Cartão de crédito"
            name="instrument-card"
            value={creditCardId}
            onChange={(event) => setCreditCardId(event.target.value)}
            options={creditCardOptions}
            placeholder="Selecione o cartão"
          />
        ) : null}
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cartões de crédito
// ---------------------------------------------------------------------------

export function CartoesTab() {
  const { items, loading, error, reload } = useResourceList(listCreditCards);
  const create = useCreateForm();

  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [limitAmount, setLimitAmount] = useState("");
  const [closingDay, setClosingDay] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  function validate(): string | null {
    if (name.trim() === "") {
      return "Informe o nome do cartão.";
    }
    if (limitAmount.trim() === "") {
      return "Informe o limite do cartão.";
    }
    if (!MONEY_PATTERN.test(limitAmount.trim())) {
      return "Limite deve ser um valor decimal válido (ex.: 5000).";
    }
    if (
      closingDay.trim() === "" ||
      Number.isNaN(Number(closingDay)) ||
      Number(closingDay) < 1 ||
      Number(closingDay) > 31
    ) {
      return "Dia de fechamento deve ser um número entre 1 e 31.";
    }
    if (
      dueDay.trim() === "" ||
      Number.isNaN(Number(dueDay)) ||
      Number(dueDay) < 1 ||
      Number(dueDay) > 31
    ) {
      return "Dia de vencimento deve ser um número entre 1 e 31.";
    }
    return null;
  }

  function reset() {
    setName("");
    setInstitution("");
    setLimitAmount("");
    setClosingDay("");
    setDueDay("");
    setEditingId(null);
  }

  function startEdit(card: CreditCard) {
    setEditingId(card.id);
    setName(card.name);
    setInstitution(card.institution ?? "");
    setLimitAmount(card.limitAmount.replace(/\.?0+$/, ""));
    setClosingDay(String(card.closingDay));
    setDueDay(String(card.dueDay));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      const validationError = validate();
      if (validationError !== null) {
        throw new Error(validationError);
      }
      const payload = {
        name: name.trim(),
        institution: institution.trim() !== "" ? institution.trim() : undefined,
        limitAmount: limitAmount.trim(),
        closingDay: Number(closingDay.trim()),
        dueDay: Number(dueDay.trim()),
      };
      if (editingId !== null) {
        await updateCreditCard(editingId, payload);
      } else {
        await createCreditCard(payload);
      }
      reset();
      await reload();
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ListPanel
        title="Cartões"
        loading={loading}
        error={error}
        items={items}
        emptyMessage="Nenhum cartão cadastrado"
        emptyHint="Cadastre seus cartões de crédito para usar como meio de pagamento."
        getKey={(card) => card.id}
        onRetry={() => void reload()}
        renderItem={(card) => (
          <ListRow
            title={card.name}
            subtitle={
              card.institution !== null && card.institution !== ""
                ? `${card.institution} · fecha dia ${card.closingDay} · vence dia ${card.dueDay}`
                : `fecha dia ${card.closingDay} · vence dia ${card.dueDay}`
            }
            meta={formatMoney(card.limitAmount)}
            actions={
              <RowActions
                onEdit={() => startEdit(card)}
                onDelete={() =>
                  void removeItem(
                    `Excluir o cartão "${card.name}"?`,
                    () => deleteCreditCard(card.id),
                    reload,
                  )
                }
              />
            }
          />
        )}
      />
      <FormCard
        title={editingId !== null ? "Editar cartão" : "Novo cartão"}
        subtitle="Cartão de crédito para classificar compras parceladas."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        submitLabel={editingId !== null ? "Salvar alterações" : "Salvar"}
        onCancel={editingId !== null ? reset : undefined}
        onSubmit={handleSubmit}
      >
        <TextInput
          label="Nome"
          name="card-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Ex.: Nubank"
          autoComplete="off"
        />
        <TextInput
          label="Instituição"
          name="card-institution"
          value={institution}
          onChange={(event) => setInstitution(event.target.value)}
          placeholder="Ex.: Nubank"
          autoComplete="off"
        />
        <TextInput
          label="Limite"
          name="card-limit"
          value={limitAmount}
          onChange={(event) => setLimitAmount(event.target.value)}
          placeholder="Ex.: 5000"
          inputMode="decimal"
        />
        <div className="grid grid-cols-2 gap-3">
          <TextInput
            label="Fecha dia"
            name="card-closing-day"
            value={closingDay}
            onChange={(event) => setClosingDay(event.target.value)}
            placeholder="1–31"
            inputMode="numeric"
          />
          <TextInput
            label="Vence dia"
            name="card-due-day"
            value={dueDay}
            onChange={(event) => setDueDay(event.target.value)}
            placeholder="1–31"
            inputMode="numeric"
          />
        </div>
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Receitas
// ---------------------------------------------------------------------------

const COMPETENCE_PATTERN = /^\d{4}-\d{2}$/;

export function ReceitasTab() {
  const transactions = useResourceList(listTransactions);
  const accounts = useResourceList(listAccounts);
  const sources = useResourceList(listIncomeSources);
  const create = useCreateForm();

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [competence, setCompetence] = useState("");
  const [accountId, setAccountId] = useState("");
  const [incomeSourceId, setIncomeSourceId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const accountNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const account of accounts.items) map.set(account.id, account.name);
    return map;
  }, [accounts.items]);

  const sourceNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const source of sources.items) map.set(source.id, source.name);
    return map;
  }, [sources.items]);

  const accountOptions: SelectOption[] = useMemo(
    () => accounts.items.map((account) => ({ value: account.id, label: account.name })),
    [accounts.items],
  );

  const sourceOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Sem fonte" },
      ...sources.items.map((source) => ({ value: source.id, label: source.name })),
    ],
    [sources.items],
  );

  const incomes = useMemo(
    () => transactions.items.filter((tx) => tx.nature === "INCOME"),
    [transactions.items],
  );

  function validate(): string | null {
    if (description.trim() === "") return "Informe a descrição da receita.";
    if (amount.trim() === "" || !MONEY_PATTERN.test(amount.trim())) {
      return "Valor deve ser um decimal válido (ex.: 6000).";
    }
    if (date.trim() === "" || !DATE_PATTERN.test(date.trim())) {
      return "Data deve estar no formato AAAA-MM-DD.";
    }
    if (competence.trim() === "" || !COMPETENCE_PATTERN.test(competence.trim())) {
      return "Competência deve estar no formato AAAA-MM.";
    }
    if (accountId === "") return "Selecione a conta de destino.";
    return null;
  }

  function reset() {
    setDescription("");
    setAmount("");
    setDate("");
    setCompetence("");
    setAccountId("");
    setIncomeSourceId("");
    setEditingId(null);
  }

  function startEdit(tx: Transaction) {
    setEditingId(tx.id);
    setDescription(tx.description);
    setAmount(tx.amount.replace(/\.?0+$/, ""));
    setDate(tx.transactionDate);
    setCompetence(tx.competenceDate);
    setAccountId(tx.accountId ?? "");
    setIncomeSourceId(tx.incomeSourceId ?? "");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      const validationError = validate();
      if (validationError !== null) throw new Error(validationError);
      if (editingId !== null) {
        await updateTransaction(editingId, {
          description: description.trim(),
          amount: amount.trim(),
          transactionDate: date.trim(),
          competenceDate: competence.trim(),
          accountId,
          incomeSourceId: incomeSourceId === "" ? null : incomeSourceId,
        });
      } else {
        await createIncome({
          description: description.trim(),
          amount: amount.trim(),
          transactionDate: date.trim(),
          competenceDate: competence.trim(),
          accountId,
          incomeSourceId: incomeSourceId === "" ? undefined : incomeSourceId,
        });
      }
      reset();
      await Promise.all([transactions.reload(), accounts.reload()]);
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ListPanel
        title="Receitas"
        loading={transactions.loading}
        error={transactions.error}
        items={incomes}
        emptyMessage="Nenhuma receita registrada"
        emptyHint="Registre salário, benefícios e outras entradas de dinheiro."
        getKey={(tx) => tx.id}
        onRetry={() => void transactions.reload()}
        renderItem={(tx) => (
          <ListRow
            title={tx.description}
            subtitle={[
              tx.incomeSourceId !== null ? (sourceNameById.get(tx.incomeSourceId) ?? "") : "",
              tx.accountId !== null ? (accountNameById.get(tx.accountId) ?? "") : "",
            ]
              .filter((part) => part !== "")
              .join(" · ")}
            meta={formatMoney(tx.amount)}
            badge={<Badge tone="green">Receita</Badge>}
            actions={
              <RowActions
                onEdit={() => startEdit(tx)}
                onDelete={() =>
                  void removeItem(
                    `Excluir a receita "${tx.description}"?`,
                    () => deleteTransaction(tx.id),
                    () => Promise.all([transactions.reload(), accounts.reload()]),
                  )
                }
              />
            }
          />
        )}
      />
      <FormCard
        title={editingId !== null ? "Editar receita" : "Nova receita"}
        subtitle="Entrada de recursos em uma das suas contas."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        submitLabel={editingId !== null ? "Salvar alterações" : "Salvar"}
        onCancel={editingId !== null ? reset : undefined}
        onSubmit={handleSubmit}
      >
        <TextInput
          label="Descrição"
          name="income-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ex.: Salário mensal"
          autoComplete="off"
        />
        <TextInput
          label="Valor"
          name="income-amount"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="0"
          inputMode="decimal"
        />
        <Select
          label="Fonte de receita"
          name="income-source"
          value={incomeSourceId}
          onChange={(event) => setIncomeSourceId(event.target.value)}
          options={sourceOptions}
        />
        <Select
          label="Conta de destino"
          name="income-account"
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
          options={accountOptions}
          placeholder="Selecione a conta"
        />
        <TextInput
          label="Data de recebimento"
          name="income-date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          placeholder="AAAA-MM-DD"
          hint="Data do recebimento efetivo."
        />
        <TextInput
          label="Competência"
          name="income-competence"
          value={competence}
          onChange={(event) => setCompetence(event.target.value)}
          placeholder="AAAA-MM"
          hint="Mês econômico ao qual a receita pertence."
        />
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Despesas
// ---------------------------------------------------------------------------

export function DespesasTab() {
  const transactions = useResourceList(listTransactions);
  const accounts = useResourceList(listAccounts);
  const categories = useResourceList(listCategories);
  const instruments = useResourceList(listPaymentInstruments);
  const create = useCreateForm();

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [competence, setCompetence] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [instrumentId, setInstrumentId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [isEssential, setIsEssential] = useState(false);
  const [isCostOfLiving, setIsCostOfLiving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of categories.items) map.set(category.id, category.name);
    return map;
  }, [categories.items]);

  const instrumentNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const instrument of instruments.items) map.set(instrument.id, instrument.name);
    return map;
  }, [instruments.items]);

  const accountOptions: SelectOption[] = useMemo(
    () => accounts.items.map((account) => ({ value: account.id, label: account.name })),
    [accounts.items],
  );

  const categoryOptions: SelectOption[] = useMemo(
    () => categories.items.map((category) => ({ value: category.id, label: category.name })),
    [categories.items],
  );

  const instrumentOptions: SelectOption[] = useMemo(
    () => instruments.items.map((instrument) => ({ value: instrument.id, label: instrument.name })),
    [instruments.items],
  );

  const expenses = useMemo(
    () => transactions.items.filter((tx) => tx.nature === "EXPENSE"),
    [transactions.items],
  );

  function validate(): string | null {
    if (description.trim() === "") return "Informe a descrição da despesa.";
    if (amount.trim() === "" || !MONEY_PATTERN.test(amount.trim())) {
      return "Valor deve ser um decimal válido (ex.: 180.50).";
    }
    if (date.trim() === "" || !DATE_PATTERN.test(date.trim())) {
      return "Data deve estar no formato AAAA-MM-DD.";
    }
    if (competence.trim() === "" || !COMPETENCE_PATTERN.test(competence.trim())) {
      return "Competência deve estar no formato AAAA-MM.";
    }
    if (dueDate.trim() !== "" && !DATE_PATTERN.test(dueDate.trim())) {
      return "Vencimento deve estar no formato AAAA-MM-DD.";
    }
    if (categoryId === "") return "Selecione a categoria.";
    if (instrumentId === "") return "Selecione o instrumento de pagamento.";
    return null;
  }

  function reset() {
    setDescription("");
    setAmount("");
    setDate("");
    setCompetence("");
    setDueDate("");
    setCategoryId("");
    setInstrumentId("");
    setAccountId("");
    setIsEssential(false);
    setIsCostOfLiving(false);
    setEditingId(null);
  }

  function startEdit(tx: Transaction) {
    setEditingId(tx.id);
    setDescription(tx.description);
    setAmount(tx.amount.replace(/\.?0+$/, ""));
    setDate(tx.transactionDate);
    setCompetence(tx.competenceDate);
    setDueDate(tx.dueDate ?? "");
    setCategoryId(tx.categoryId ?? "");
    setInstrumentId(tx.paymentInstrumentId ?? "");
    setAccountId(tx.accountId ?? "");
    setIsEssential(tx.isEssential);
    setIsCostOfLiving(tx.isCostOfLiving);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      const validationError = validate();
      if (validationError !== null) throw new Error(validationError);
      if (editingId !== null) {
        await updateTransaction(editingId, {
          description: description.trim(),
          amount: amount.trim(),
          transactionDate: date.trim(),
          competenceDate: competence.trim(),
          categoryId,
          paymentInstrumentId: instrumentId,
          accountId: accountId === "" ? null : accountId,
          dueDate: dueDate.trim() === "" ? null : dueDate.trim(),
          isEssential,
          isCostOfLiving,
        });
      } else {
        await createExpense({
          description: description.trim(),
          amount: amount.trim(),
          transactionDate: date.trim(),
          competenceDate: competence.trim(),
          categoryId,
          paymentInstrumentId: instrumentId,
          accountId: accountId === "" ? undefined : accountId,
          dueDate: dueDate.trim() === "" ? undefined : dueDate.trim(),
          isEssential,
          isCostOfLiving,
        });
      }
      reset();
      await Promise.all([transactions.reload(), accounts.reload()]);
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ListPanel
        title="Despesas"
        loading={transactions.loading}
        error={transactions.error}
        items={expenses}
        emptyMessage="Nenhuma despesa registrada"
        emptyHint="Registre seus gastos com categoria e meio de pagamento independentes."
        getKey={(tx) => tx.id}
        onRetry={() => void transactions.reload()}
        renderItem={(tx) => (
          <ListRow
            title={tx.description}
            subtitle={[
              tx.categoryId !== null ? (categoryNameById.get(tx.categoryId) ?? "") : "",
              tx.paymentInstrumentId !== null
                ? (instrumentNameById.get(tx.paymentInstrumentId) ?? "")
                : "",
            ]
              .filter((part) => part !== "")
              .join(" · ")}
            meta={formatMoney(tx.amount)}
            badge={
              tx.isEssential || tx.isCostOfLiving ? (
                <Badge tone="violet">
                  {[tx.isEssential ? "essencial" : "", tx.isCostOfLiving ? "custo de vida" : ""]
                    .filter((part) => part !== "")
                    .join(" · ")}
                </Badge>
              ) : (
                <Badge>Despesa</Badge>
              )
            }
            actions={
              <RowActions
                onEdit={() => startEdit(tx)}
                onDelete={() =>
                  void removeItem(
                    `Excluir a despesa "${tx.description}"?`,
                    () => deleteTransaction(tx.id),
                    () => Promise.all([transactions.reload(), accounts.reload()]),
                  )
                }
              />
            }
          />
        )}
      />
      <FormCard
        title={editingId !== null ? "Editar despesa" : "Nova despesa"}
        subtitle="Consumo com categoria e instrumento independentes."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        submitLabel={editingId !== null ? "Salvar alterações" : "Salvar"}
        onCancel={editingId !== null ? reset : undefined}
        onSubmit={handleSubmit}
      >
        <TextInput
          label="Descrição"
          name="expense-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ex.: Compra no mercado"
          autoComplete="off"
        />
        <TextInput
          label="Valor"
          name="expense-amount"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="0"
          inputMode="decimal"
        />
        <Select
          label="Categoria"
          name="expense-category"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          options={categoryOptions}
          placeholder="Selecione a categoria"
        />
        <Select
          label="Instrumento de pagamento"
          name="expense-instrument"
          value={instrumentId}
          onChange={(event) => setInstrumentId(event.target.value)}
          options={instrumentOptions}
          placeholder="Selecione o instrumento"
        />
        <Select
          label="Conta (opcional)"
          name="expense-account"
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
          options={accountOptions}
          placeholder="Não debitar conta"
          hint="Conta que será debitada imediatamente (débito, pix, dinheiro)."
        />
        <TextInput
          label="Data da compra"
          name="expense-date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          placeholder="AAAA-MM-DD"
        />
        <TextInput
          label="Competência"
          name="expense-competence"
          value={competence}
          onChange={(event) => setCompetence(event.target.value)}
          placeholder="AAAA-MM"
        />
        <TextInput
          label="Vencimento (opcional)"
          name="expense-due-date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
          placeholder="AAAA-MM-DD"
        />
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={isEssential}
              onChange={(event) => setIsEssential(event.target.checked)}
              className="h-4 w-4"
            />
            Essencial
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={isCostOfLiving}
              onChange={(event) => setIsCostOfLiving(event.target.checked)}
              className="h-4 w-4"
            />
            Custo de vida
          </label>
        </div>
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Transferências
// ---------------------------------------------------------------------------

export function TransferenciasTab() {
  const transfers = useResourceList(listTransfers);
  const accounts = useResourceList(listAccounts);
  const create = useCreateForm();

  const [fromAccountId, setFromAccountId] = useState("");
  const [toAccountId, setToAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const accountNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const account of accounts.items) map.set(account.id, account.name);
    return map;
  }, [accounts.items]);

  const accountOptions: SelectOption[] = useMemo(
    () => accounts.items.map((account) => ({ value: account.id, label: account.name })),
    [accounts.items],
  );

  function validate(): string | null {
    if (fromAccountId === "") return "Selecione a conta de origem.";
    if (toAccountId === "") return "Selecione a conta de destino.";
    if (fromAccountId === toAccountId) return "Origem e destino devem ser diferentes.";
    if (amount.trim() === "" || !MONEY_PATTERN.test(amount.trim())) {
      return "Valor deve ser um decimal válido.";
    }
    if (feeAmount.trim() !== "" && !MONEY_PATTERN.test(feeAmount.trim())) {
      return "Taxa deve ser um decimal válido.";
    }
    if (date.trim() === "" || !DATE_PATTERN.test(date.trim())) {
      return "Data deve estar no formato AAAA-MM-DD.";
    }
    return null;
  }

  function reset() {
    setFromAccountId("");
    setToAccountId("");
    setAmount("");
    setDate("");
    setFeeAmount("");
    setDescription("");
    setEditingId(null);
  }

  function startEdit(transfer: Transfer) {
    setEditingId(transfer.id);
    setFromAccountId(transfer.fromAccountId);
    setToAccountId(transfer.toAccountId ?? "");
    setAmount(transfer.amount.replace(/\.?0+$/, ""));
    setDate(transfer.date);
    setFeeAmount(transfer.feeAmount === "0.0000" ? "" : transfer.feeAmount.replace(/\.?0+$/, ""));
    setDescription(transfer.description ?? "");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      const validationError = validate();
      if (validationError !== null) throw new Error(validationError);
      const payload = {
        fromAccountId,
        toAccountId,
        amount: amount.trim(),
        date: date.trim(),
        feeAmount: feeAmount.trim() === "" ? undefined : feeAmount.trim(),
        description: description.trim() === "" ? undefined : description.trim(),
      };
      if (editingId !== null) {
        await updateTransfer(editingId, payload);
      } else {
        await createTransfer(payload);
      }
      reset();
      await Promise.all([transfers.reload(), accounts.reload()]);
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ListPanel
        title="Transferências"
        loading={transfers.loading}
        error={transfers.error}
        items={transfers.items}
        emptyMessage="Nenhuma transferência registrada"
        emptyHint="Mova dinheiro entre suas próprias contas sem afetar receita ou despesa."
        getKey={(transfer) => transfer.id}
        onRetry={() => void transfers.reload()}
        renderItem={(transfer: Transfer) => (
          <ListRow
            title={`${accountNameById.get(transfer.fromAccountId) ?? "—"} → ${
              transfer.toAccountId === null
                ? "fatura"
                : (accountNameById.get(transfer.toAccountId) ?? "—")
            }`}
            subtitle={transfer.description ?? formatDate(transfer.date)}
            meta={formatMoney(transfer.amount)}
            badge={<Badge>Transferência</Badge>}
            actions={
              transfer.toAccountId !== null ? (
                <RowActions
                  onEdit={() => startEdit(transfer)}
                  onDelete={() =>
                    void removeItem(
                      "Excluir esta transferência?",
                      () => deleteTransfer(transfer.id),
                      () => Promise.all([transfers.reload(), accounts.reload()]),
                    )
                  }
                />
              ) : undefined
            }
          />
        )}
      />
      <FormCard
        title={editingId !== null ? "Editar transferência" : "Nova transferência"}
        subtitle="Movimentação entre contas próprias."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        submitLabel={editingId !== null ? "Salvar alterações" : "Salvar"}
        onCancel={editingId !== null ? reset : undefined}
        onSubmit={handleSubmit}
      >
        <Select
          label="Conta de origem"
          name="transfer-from"
          value={fromAccountId}
          onChange={(event) => setFromAccountId(event.target.value)}
          options={accountOptions}
          placeholder="Selecione a conta"
        />
        <Select
          label="Conta de destino"
          name="transfer-to"
          value={toAccountId}
          onChange={(event) => setToAccountId(event.target.value)}
          options={accountOptions}
          placeholder="Selecione a conta"
        />
        <TextInput
          label="Valor"
          name="transfer-amount"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="0"
          inputMode="decimal"
        />
        <TextInput
          label="Taxa (opcional)"
          name="transfer-fee"
          value={feeAmount}
          onChange={(event) => setFeeAmount(event.target.value)}
          placeholder="0"
          inputMode="decimal"
        />
        <TextInput
          label="Data"
          name="transfer-date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          placeholder="AAAA-MM-DD"
        />
        <TextInput
          label="Descrição (opcional)"
          name="transfer-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ex.: Aporte na reserva"
          autoComplete="off"
        />
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Alocações
// ---------------------------------------------------------------------------

const ALLOCATION_TARGET_OPTIONS: SelectOption[] = ALLOCATION_TARGET_TYPES.filter(
  (type) => type !== "CATEGORY_BUDGET" && type !== "GOAL" && type !== "UNALLOCATED",
).map((type) => ({ value: type, label: ALLOCATION_TARGET_LABELS[type] }));

function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

export function AlocacoesTab() {
  const rules = useResourceList(listAllocationRules);
  const sources = useResourceList(listIncomeSources);
  const accounts = useResourceList(listAccounts);
  const create = useCreateForm();

  const [summary, setSummary] = useState<AllocationsSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [targetType, setTargetType] = useState<AllocationTargetType>("RESERVE");
  const [allocationType, setAllocationType] = useState<"FIXED" | "PERCENTAGE">("FIXED");
  const [allocationValue, setAllocationValue] = useState("");
  const [priority, setPriority] = useState("");
  const [incomeSourceId, setIncomeSourceId] = useState("");
  const [sourceAccountId, setSourceAccountId] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const period = currentPeriod();

  useEffect(() => {
    let cancelled = false;
    void getAllocationsSummary(period)
      .then((data) => {
        if (!cancelled) {
          setSummary(data);
          setSummaryError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSummaryError(
            err instanceof ApiRequestError ? err.message : "Erro ao carregar o resumo.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [period]);

  const sourceOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Qualquer fonte" },
      ...sources.items.map((source) => ({ value: source.id, label: source.name })),
    ],
    [sources.items],
  );

  const accountOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Qualquer conta" },
      ...accounts.items.map((account) => ({ value: account.id, label: account.name })),
    ],
    [accounts.items],
  );

  function resetForm() {
    setTargetType("RESERVE");
    setAllocationType("FIXED");
    setAllocationValue("");
    setPriority("");
    setIncomeSourceId("");
    setSourceAccountId("");
    setEditingId(null);
  }

  function startEdit(rule: AllocationRule) {
    setEditingId(rule.id);
    setTargetType(rule.targetType);
    setAllocationType(rule.allocationType);
    setAllocationValue(rule.allocationValue.replace(/\.?0+$/, ""));
    setPriority(String(rule.priority));
    setIncomeSourceId(rule.incomeSourceId ?? "");
    setSourceAccountId(rule.sourceAccountId ?? "");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      if (allocationValue.trim() === "" || !MONEY_PATTERN.test(allocationValue.trim())) {
        throw new Error("Valor deve ser um decimal válido (ex.: 500 ou 10 para 10%).");
      }
      if (priority.trim() !== "" && Number.isNaN(Number(priority.trim()))) {
        throw new Error("Prioridade deve ser um número inteiro.");
      }
      const payload = {
        targetType,
        allocationType,
        allocationValue: allocationValue.trim(),
        priority: priority.trim() === "" ? undefined : Number(priority.trim()),
        incomeSourceId: incomeSourceId === "" ? undefined : incomeSourceId,
        sourceAccountId: sourceAccountId === "" ? undefined : sourceAccountId,
      };
      if (editingId !== null) {
        await updateAllocationRule(editingId, payload);
      } else {
        await createAllocationRule(payload);
      }
      resetForm();
      await Promise.all([rules.reload(), getAllocationsSummary(period).then(setSummary)]);
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <div className="border-b border-line px-5 py-4">
          <h2 className="font-display text-base font-semibold text-ink">Alocação do mês</h2>
          <p className="mt-0.5 text-xs text-muted">Período {period}</p>
        </div>
        <div className="p-5">
          {summaryError !== null ? (
            <Alert>{summaryError}</Alert>
          ) : summary === null ? (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Spinner className="h-4 w-4" />
              Carregando…
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted">Receita total</p>
                <p className="text-lg font-semibold text-ink">{formatMoney(summary.totalIncome)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Alocado</p>
                <p className="text-lg font-semibold text-ink">
                  {formatMoney(summary.totalAllocated)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Não alocado</p>
                <p className="text-lg font-semibold text-ink">{formatMoney(summary.unallocated)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Percentual alocado</p>
                <p className="text-lg font-semibold text-ink">{summary.allocatedPercent}%</p>
              </div>
            </div>
          )}
          {summary?.isOverAllocated === true ? (
            <div className="mt-4">
              <Alert>Sobrealocação: as alocações excedem a receita disponível do período.</Alert>
            </div>
          ) : null}
        </div>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <ListPanel
          title="Regras de alocação"
          loading={rules.loading}
          error={rules.error}
          items={rules.items}
          emptyMessage="Nenhuma regra de alocação"
          emptyHint="Crie regras para distribuir suas receitas automaticamente."
          getKey={(rule) => rule.id}
          onRetry={() => void rules.reload()}
          renderItem={(rule) => (
            <ListRow
              title={`${ALLOCATION_TARGET_LABELS[rule.targetType]}`}
              subtitle={
                rule.allocationType === "FIXED"
                  ? `Fixo · ${formatMoney(rule.allocationValue)}`
                  : `Percentual · ${rule.allocationValue}%`
              }
              badge={<Badge tone="violet">{rule.isActive ? "Ativa" : "Inativa"}</Badge>}
              actions={
                <RowActions
                  onEdit={() => startEdit(rule)}
                  onDelete={() =>
                    void removeItem(
                      "Excluir esta regra de alocação?",
                      () => deleteAllocationRule(rule.id),
                      rules.reload,
                    )
                  }
                />
              }
            />
          )}
        />
        <FormCard
          title={editingId !== null ? "Editar regra" : "Nova regra"}
          subtitle="Distribua a receita entre reservas, investimento e lazer."
          submitting={create.submitting}
          error={create.error}
          success={create.success}
          submitLabel={editingId !== null ? "Salvar alterações" : "Salvar"}
          onCancel={editingId !== null ? resetForm : undefined}
          onSubmit={handleSubmit}
        >
          <Select
            label="Destino"
            name="rule-target"
            value={targetType}
            onChange={(event) => setTargetType(event.target.value as AllocationTargetType)}
            options={ALLOCATION_TARGET_OPTIONS}
          />
          <Select
            label="Tipo"
            name="rule-type"
            value={allocationType}
            onChange={(event) => setAllocationType(event.target.value as "FIXED" | "PERCENTAGE")}
            options={[
              { value: "FIXED", label: "Valor fixo" },
              { value: "PERCENTAGE", label: "Percentual" },
            ]}
          />
          <TextInput
            label={allocationType === "FIXED" ? "Valor" : "Percentual (%)"}
            name="rule-value"
            value={allocationValue}
            onChange={(event) => setAllocationValue(event.target.value)}
            placeholder={allocationType === "FIXED" ? "500" : "10"}
            inputMode="decimal"
            hint={allocationType === "PERCENTAGE" ? "De 0 a 100." : undefined}
          />
          <TextInput
            label="Prioridade (opcional)"
            name="rule-priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
            placeholder="0"
            inputMode="numeric"
            hint="Menor valor = aplicado primeiro."
          />
          <Select
            label="Fonte de receita (opcional)"
            name="rule-source"
            value={incomeSourceId}
            onChange={(event) => setIncomeSourceId(event.target.value)}
            options={sourceOptions}
            hint="Restringe a regra a uma fonte específica."
          />
          <Select
            label="Conta (opcional)"
            name="rule-account"
            value={sourceAccountId}
            onChange={(event) => setSourceAccountId(event.target.value)}
            options={accountOptions}
            hint="Restringe a regra a uma conta específica."
          />
        </FormCard>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Orçamento
// ---------------------------------------------------------------------------

export function OrcamentoTab() {
  const categories = useResourceList(listCategories);
  const create = useCreateForm();

  const [period, setPeriod] = useState(currentPeriod());
  const [categoryId, setCategoryId] = useState("");
  const [plannedAmount, setPlannedAmount] = useState("");

  const budgets = useResourceList(useCallback(() => listBudgets(period), [period]));

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of categories.items) map.set(category.id, category.name);
    return map;
  }, [categories.items]);

  const categoryOptions: SelectOption[] = useMemo(
    () => categories.items.map((category) => ({ value: category.id, label: category.name })),
    [categories.items],
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      if (categoryId === "") throw new Error("Selecione a categoria.");
      if (plannedAmount.trim() === "" || !MONEY_PATTERN.test(plannedAmount.trim())) {
        throw new Error("Valor planejado deve ser um decimal válido.");
      }
      await createBudget({ period, categoryId, plannedAmount: plannedAmount.trim() });
      setPlannedAmount("");
      await budgets.reload();
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <TextInput
          label="Período"
          name="budget-period"
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          placeholder="AAAA-MM"
        />
        <ListPanel
          title="Orçamento por categoria"
          loading={budgets.loading}
          error={budgets.error}
          items={budgets.items}
          emptyMessage="Nenhum orçamento neste período"
          emptyHint="Defina valores planejados por categoria e acompanhe o realizado."
          getKey={(budget) => budget.id}
          onRetry={() => void budgets.reload()}
          renderItem={(budget) => (
            <ListRow
              title={categoryNameById.get(budget.categoryId) ?? "Categoria"}
              subtitle={`realizado ${formatMoney(budget.realizedAmount)} · ${budget.consumedPercent}% consumido`}
              meta={formatMoney(budget.plannedAmount)}
              badge={
                <Badge tone={budget.difference.startsWith("-") ? "violet" : "green"}>
                  {budget.difference.startsWith("-")
                    ? `acima ${formatMoney(budget.difference.replace("-", ""))}`
                    : `resta ${formatMoney(budget.difference)}`}
                </Badge>
              }
            />
          )}
        />
      </div>
      <FormCard
        title="Novo orçamento"
        subtitle="Valor planejado por categoria e período."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        onSubmit={handleSubmit}
      >
        <Select
          label="Categoria"
          name="budget-category"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          options={categoryOptions}
          placeholder="Selecione a categoria"
        />
        <TextInput
          label="Valor planejado"
          name="budget-amount"
          value={plannedAmount}
          onChange={(event) => setPlannedAmount(event.target.value)}
          placeholder="600"
          inputMode="decimal"
        />
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Metas
// ---------------------------------------------------------------------------

export function MetasTab() {
  const goals = useResourceList(listGoals);
  const accounts = useResourceList(listAccounts);
  const transfers = useResourceList(listTransfers);
  const createGoalForm = useCreateForm();
  const contributeForm = useCreateForm();

  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [linkedAccountId, setLinkedAccountId] = useState("");

  const [goalId, setGoalId] = useState("");
  const [contributionAmount, setContributionAmount] = useState("");
  const [contributionPeriod, setContributionPeriod] = useState(currentPeriod());
  const [transferId, setTransferId] = useState("");

  const accountNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const account of accounts.items) map.set(account.id, account.name);
    return map;
  }, [accounts.items]);

  const accountOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Sem conta vinculada" },
      ...accounts.items.map((account) => ({ value: account.id, label: account.name })),
    ],
    [accounts.items],
  );

  const goalOptions: SelectOption[] = useMemo(
    () => goals.items.map((goal) => ({ value: goal.id, label: goal.name })),
    [goals.items],
  );

  const transferOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Sem transferência" },
      ...transfers.items.map((transfer) => ({
        value: transfer.id,
        label: `${accountNameById.get(transfer.fromAccountId) ?? "—"} → ${
          transfer.toAccountId === null ? "—" : (accountNameById.get(transfer.toAccountId) ?? "—")
        }`,
      })),
    ],
    [transfers.items, accountNameById],
  );

  function handleCreateGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void createGoalForm.submit(async () => {
      if (name.trim() === "") throw new Error("Informe o nome da meta.");
      if (targetAmount.trim() === "" || !MONEY_PATTERN.test(targetAmount.trim())) {
        throw new Error("Valor alvo deve ser um decimal válido.");
      }
      const payload: CreateGoalInput = { name: name.trim(), targetAmount: targetAmount.trim() };
      if (linkedAccountId !== "") payload.linkedAccountId = linkedAccountId;
      await createGoal(payload);
      setName("");
      setTargetAmount("");
      setLinkedAccountId("");
      await goals.reload();
    });
  }

  function handleContribute(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void contributeForm.submit(async () => {
      if (goalId === "") throw new Error("Selecione a meta.");
      if (contributionAmount.trim() === "" || !MONEY_PATTERN.test(contributionAmount.trim())) {
        throw new Error("Valor deve ser um decimal válido.");
      }
      await contributeToGoal(goalId, {
        amount: contributionAmount.trim(),
        period: contributionPeriod,
        transferId: transferId === "" ? undefined : transferId,
      });
      setContributionAmount("");
      await goals.reload();
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <ListPanel
          title="Metas"
          loading={goals.loading}
          error={goals.error}
          items={goals.items}
          emptyMessage="Nenhuma meta cadastrada"
          emptyHint="Crie reservas e objetivos para acompanhar seu progresso."
          getKey={(goal) => goal.id}
          onRetry={() => void goals.reload()}
          renderItem={(goal: Goal) => (
            <ListRow
              title={goal.name}
              subtitle={`${formatMoney(goal.contributedAmount)} de ${formatMoney(
                goal.targetAmount,
              )} · ${goal.progressPercent}%`}
              meta={formatMoney(goal.remainingAmount)}
              badge={<Badge tone="green">{GOAL_STATUS_LABELS[goal.status]}</Badge>}
            />
          )}
        />
        <FormCard
          title="Nova meta"
          subtitle="Reserva, objetivo ou investimento."
          submitting={createGoalForm.submitting}
          error={createGoalForm.error}
          success={createGoalForm.success}
          onSubmit={handleCreateGoal}
        >
          <TextInput
            label="Nome"
            name="goal-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ex.: Reserva de emergência"
            autoComplete="off"
          />
          <TextInput
            label="Valor alvo"
            name="goal-target"
            value={targetAmount}
            onChange={(event) => setTargetAmount(event.target.value)}
            placeholder="10000"
            inputMode="decimal"
          />
          <Select
            label="Conta vinculada (opcional)"
            name="goal-account"
            value={linkedAccountId}
            onChange={(event) => setLinkedAccountId(event.target.value)}
            options={accountOptions}
            hint="Conta que guarda o dinheiro da meta."
          />
        </FormCard>
      </div>

      <FormCard
        title="Registrar contribuição"
        subtitle="Aporte em uma meta, opcionalmente vinculado a uma transferência."
        submitting={contributeForm.submitting}
        error={contributeForm.error}
        success={contributeForm.success}
        submitLabel="Contribuir"
        onSubmit={handleContribute}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Meta"
            name="contribution-goal"
            value={goalId}
            onChange={(event) => setGoalId(event.target.value)}
            options={goalOptions}
            placeholder="Selecione a meta"
          />
          <TextInput
            label="Valor"
            name="contribution-amount"
            value={contributionAmount}
            onChange={(event) => setContributionAmount(event.target.value)}
            placeholder="0"
            inputMode="decimal"
          />
        </div>
        <TextInput
          label="Período"
          name="contribution-period"
          value={contributionPeriod}
          onChange={(event) => setContributionPeriod(event.target.value)}
          placeholder="AAAA-MM"
        />
        <Select
          label="Transferência (opcional)"
          name="contribution-transfer"
          value={transferId}
          onChange={(event) => setTransferId(event.target.value)}
          options={transferOptions}
          hint="Vincule a um aporte já realizado entre contas."
        />
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Faturas
// ---------------------------------------------------------------------------

export function FaturasTab() {
  const cards = useResourceList(listCreditCards);
  const accounts = useResourceList(listAccounts);
  const settle = useCreateForm();

  const [cardId, setCardId] = useState("");
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [invoicesError, setInvoicesError] = useState<string | null>(null);

  const [invoiceId, setInvoiceId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState("");

  const cardOptions: SelectOption[] = useMemo(
    () => cards.items.map((card) => ({ value: card.id, label: card.name })),
    [cards.items],
  );

  const accountOptions: SelectOption[] = useMemo(
    () => accounts.items.map((account) => ({ value: account.id, label: account.name })),
    [accounts.items],
  );

  const openInvoices = useMemo(
    () => invoices.filter((invoice) => invoice.status !== "PAID" && invoice.status !== "CANCELLED"),
    [invoices],
  );

  const invoiceOptions: SelectOption[] = useMemo(
    () =>
      openInvoices.map((invoice) => ({
        value: invoice.id,
        label: `Fatura ${invoice.period} · ${formatMoney(invoice.totalAmount)}`,
      })),
    [openInvoices],
  );

  const loadInvoices = useCallback(async (id: string) => {
    if (id === "") {
      setInvoices([]);
      setInvoicesError(null);
      return;
    }
    setLoadingInvoices(true);
    setInvoicesError(null);
    try {
      setInvoices(await listInvoices(id));
    } catch (err) {
      setInvoicesError(
        err instanceof ApiRequestError ? err.message : "Erro ao carregar as faturas.",
      );
    } finally {
      setLoadingInvoices(false);
    }
  }, []);

  useEffect(() => {
    void loadInvoices(cardId);
  }, [cardId, loadInvoices]);

  function handleSettle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void settle.submit(async () => {
      if (invoiceId === "") throw new Error("Selecione a fatura.");
      if (accountId === "") throw new Error("Selecione a conta.");
      if (date.trim() === "" || !DATE_PATTERN.test(date.trim())) {
        throw new Error("Data deve estar no formato AAAA-MM-DD.");
      }
      await settleInvoice(invoiceId, { accountId, date: date.trim() });
      setInvoiceId("");
      setDate("");
      await loadInvoices(cardId);
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <Select
          label="Cartão"
          name="invoice-card"
          value={cardId}
          onChange={(event) => setCardId(event.target.value)}
          options={cardOptions}
          placeholder="Selecione o cartão"
        />
        <ListPanel
          title="Faturas"
          loading={loadingInvoices}
          error={invoicesError}
          items={invoices}
          emptyMessage={cardId === "" ? "Selecione um cartão" : "Nenhuma fatura"}
          emptyHint="Compras no cartão de crédito geram faturas automaticamente."
          getKey={(invoice) => invoice.id}
          onRetry={() => void loadInvoices(cardId)}
          renderItem={(invoice: Invoice) => (
            <ListRow
              title={`Fatura ${invoice.period}`}
              subtitle={`fecha ${formatDate(invoice.closingDate)} · vence ${formatDate(
                invoice.dueDate,
              )} · ${invoice.transactions.length} lançamento(s)`}
              meta={formatMoney(invoice.totalAmount)}
              badge={
                <Badge tone={invoice.status === "PAID" ? "green" : "violet"}>
                  {INVOICE_STATUS_LABELS[invoice.status]}
                </Badge>
              }
            />
          )}
        />
      </div>
      <FormCard
        title="Pagar fatura"
        subtitle="Liquidação da fatura a partir de uma conta, sem gerar nova despesa."
        submitting={settle.submitting}
        error={settle.error}
        success={settle.success}
        submitLabel="Pagar"
        onSubmit={handleSettle}
      >
        <Select
          label="Fatura"
          name="settle-invoice"
          value={invoiceId}
          onChange={(event) => setInvoiceId(event.target.value)}
          options={invoiceOptions}
          placeholder="Selecione a fatura"
        />
        <Select
          label="Conta"
          name="settle-account"
          value={accountId}
          onChange={(event) => setAccountId(event.target.value)}
          options={accountOptions}
          placeholder="Selecione a conta"
        />
        <TextInput
          label="Data do pagamento"
          name="settle-date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          placeholder="AAAA-MM-DD"
        />
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recorrentes
// ---------------------------------------------------------------------------

const RECURRING_FREQUENCY_OPTIONS: SelectOption[] = RECURRING_FREQUENCIES.map((frequency) => ({
  value: frequency,
  label: RECURRING_FREQUENCY_LABELS[frequency],
}));

const AMOUNT_MODE_OPTIONS: SelectOption[] = AMOUNT_MODES.map((mode) => ({
  value: mode,
  label: AMOUNT_MODE_LABELS[mode],
}));

export function RecorrentesTab() {
  const rules = useResourceList(listRecurringRules);
  const categories = useResourceList(listCategories);
  const instruments = useResourceList(listPaymentInstruments);
  const create = useCreateForm();

  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [frequency, setFrequency] = useState<RecurringFrequency>("MONTHLY");
  const [amountMode, setAmountMode] = useState<AmountMode>("FIXED");
  const [expectedAmount, setExpectedAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [instrumentId, setInstrumentId] = useState("");
  const [isEssential, setIsEssential] = useState(false);
  const [isCostOfLiving, setIsCostOfLiving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of categories.items) map.set(category.id, category.name);
    return map;
  }, [categories.items]);

  const instrumentNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const instrument of instruments.items) map.set(instrument.id, instrument.name);
    return map;
  }, [instruments.items]);

  const categoryOptions: SelectOption[] = useMemo(
    () => categories.items.map((category) => ({ value: category.id, label: category.name })),
    [categories.items],
  );

  const instrumentOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "Sem instrumento" },
      ...instruments.items.map((instrument) => ({
        value: instrument.id,
        label: instrument.name,
      })),
    ],
    [instruments.items],
  );

  function validate(): string | null {
    if (description.trim() === "") return "Informe a descrição da recorrência.";
    if (expectedAmount.trim() === "" || !MONEY_PATTERN.test(expectedAmount.trim())) {
      return "Valor previsto deve ser um decimal válido (ex.: 120).";
    }
    if (startDate.trim() === "" || !DATE_PATTERN.test(startDate.trim())) {
      return "Data de início deve estar no formato AAAA-MM-DD.";
    }
    if (
      dueDay.trim() === "" ||
      Number.isNaN(Number(dueDay)) ||
      Number(dueDay) < 1 ||
      Number(dueDay) > 31
    ) {
      return "Dia de vencimento deve ser um número entre 1 e 31.";
    }
    return null;
  }

  function reset() {
    setDescription("");
    setCategoryId("");
    setFrequency("MONTHLY");
    setAmountMode("FIXED");
    setExpectedAmount("");
    setStartDate("");
    setDueDay("");
    setInstrumentId("");
    setIsEssential(false);
    setIsCostOfLiving(false);
    setEditingId(null);
  }

  function startEdit(rule: RecurringRule) {
    setEditingId(rule.id);
    setDescription(rule.description);
    setCategoryId(rule.categoryId ?? "");
    setFrequency(rule.frequency);
    setAmountMode(rule.amountMode);
    setExpectedAmount(rule.expectedAmount.replace(/\.?0+$/, ""));
    setStartDate(rule.startDate);
    setDueDay(String(rule.dueDay));
    setInstrumentId(rule.paymentInstrumentId ?? "");
    setIsEssential(rule.isEssential);
    setIsCostOfLiving(rule.isCostOfLiving);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      const validationError = validate();
      if (validationError !== null) throw new Error(validationError);
      const payload: CreateRecurringRuleInput = {
        description: description.trim(),
        frequency,
        amountMode,
        expectedAmount: expectedAmount.trim(),
        startDate: startDate.trim(),
        dueDay: Number(dueDay.trim()),
        isEssential,
        isCostOfLiving,
      };
      if (categoryId !== "") payload.categoryId = categoryId;
      if (instrumentId !== "") payload.paymentInstrumentId = instrumentId;
      if (editingId !== null) {
        await updateRecurringRule(editingId, payload);
      } else {
        await createRecurringRule(payload);
      }
      reset();
      await rules.reload();
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <ListPanel
        title="Despesas recorrentes"
        loading={rules.loading}
        error={rules.error}
        items={rules.items}
        emptyMessage="Nenhuma recorrência cadastrada"
        emptyHint="Cadastre contas mensais fixas ou variáveis para prever seus compromissos."
        getKey={(rule) => rule.id}
        onRetry={() => void rules.reload()}
        renderItem={(rule: RecurringRule) => (
          <ListRow
            title={rule.description}
            subtitle={[
              RECURRING_FREQUENCY_LABELS[rule.frequency],
              AMOUNT_MODE_LABELS[rule.amountMode],
              rule.categoryId !== null ? (categoryNameById.get(rule.categoryId) ?? "") : "",
              rule.paymentInstrumentId !== null
                ? (instrumentNameById.get(rule.paymentInstrumentId) ?? "")
                : "",
            ]
              .filter((part) => part !== "")
              .join(" · ")}
            meta={formatMoney(rule.expectedAmount)}
            badge={
              <Badge tone={rule.isEssential || rule.isCostOfLiving ? "violet" : "neutral"}>
                {rule.isActive ? "Ativa" : "Inativa"}
              </Badge>
            }
            actions={
              <RowActions
                onEdit={() => startEdit(rule)}
                onDelete={() =>
                  void removeItem(
                    `Excluir a recorrência "${rule.description}"?`,
                    () => deleteRecurringRule(rule.id),
                    rules.reload,
                  )
                }
              />
            }
          />
        )}
      />
      <FormCard
        title={editingId !== null ? "Editar recorrência" : "Nova recorrência"}
        subtitle="Compromisso que se repete a cada período."
        submitting={create.submitting}
        error={create.error}
        success={create.success}
        submitLabel={editingId !== null ? "Salvar alterações" : "Salvar"}
        onCancel={editingId !== null ? reset : undefined}
        onSubmit={handleSubmit}
      >
        <TextInput
          label="Descrição"
          name="recurring-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ex.: Internet"
          autoComplete="off"
        />
        <Select
          label="Categoria"
          name="recurring-category"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          options={categoryOptions}
          placeholder="Selecione a categoria"
        />
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Frequência"
            name="recurring-frequency"
            value={frequency}
            onChange={(event) => setFrequency(event.target.value as RecurringFrequency)}
            options={RECURRING_FREQUENCY_OPTIONS}
          />
          <Select
            label="Tipo de valor"
            name="recurring-amount-mode"
            value={amountMode}
            onChange={(event) => setAmountMode(event.target.value as AmountMode)}
            options={AMOUNT_MODE_OPTIONS}
          />
        </div>
        <TextInput
          label="Valor previsto"
          name="recurring-amount"
          value={expectedAmount}
          onChange={(event) => setExpectedAmount(event.target.value)}
          placeholder="120"
          inputMode="decimal"
          hint={
            amountMode === "VARIABLE" ? "Previsão; o valor real é informado depois." : undefined
          }
        />
        <TextInput
          label="Data de início"
          name="recurring-start"
          value={startDate}
          onChange={(event) => setStartDate(event.target.value)}
          placeholder="AAAA-MM-DD"
        />
        <TextInput
          label="Vence dia"
          name="recurring-due-day"
          value={dueDay}
          onChange={(event) => setDueDay(event.target.value)}
          placeholder="1–31"
          inputMode="numeric"
        />
        <Select
          label="Instrumento padrão"
          name="recurring-instrument"
          value={instrumentId}
          onChange={(event) => setInstrumentId(event.target.value)}
          options={instrumentOptions}
          hint="Ex.: débito automático (vinculado a uma conta) ou cartão de crédito."
        />
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={isEssential}
              onChange={(event) => setIsEssential(event.target.checked)}
              className="h-4 w-4"
            />
            Essencial
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={isCostOfLiving}
              onChange={(event) => setIsCostOfLiving(event.target.checked)}
              className="h-4 w-4"
            />
            Custo de vida
          </label>
        </div>
      </FormCard>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Prestações (parcelamentos)
// ---------------------------------------------------------------------------

interface LegDraft {
  key: string;
  paymentInstrumentId: string;
  financedAmount: string;
  installmentCount: string;
  firstCompetenceDate: string;
  firstDueDate: string;
}

let legKeyCounter = 0;

function emptyLeg(startDate: string): LegDraft {
  legKeyCounter += 1;
  return {
    key: `leg-${legKeyCounter}`,
    paymentInstrumentId: "",
    financedAmount: "",
    installmentCount: "1",
    firstCompetenceDate: startDate.slice(0, 7),
    firstDueDate: startDate,
  };
}

export function PrestacoesTab() {
  const plans = useResourceList(listInstallmentPlans);
  const timeline = useResourceList(listInstallments);
  const categories = useResourceList(listCategories);
  const instruments = useResourceList(listPaymentInstruments);
  const create = useCreateForm();

  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [totalAmount, setTotalAmount] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [isEssential, setIsEssential] = useState(false);
  const [isCostOfLiving, setIsCostOfLiving] = useState(false);
  const [legs, setLegs] = useState<LegDraft[]>([emptyLeg("")]);

  const instrumentNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const instrument of instruments.items) map.set(instrument.id, instrument.name);
    return map;
  }, [instruments.items]);

  const instrumentOptions: SelectOption[] = useMemo(
    () => instruments.items.map((instrument) => ({ value: instrument.id, label: instrument.name })),
    [instruments.items],
  );

  const categoryOptions: SelectOption[] = useMemo(
    () => categories.items.map((category) => ({ value: category.id, label: category.name })),
    [categories.items],
  );

  const upcoming = useMemo(
    () =>
      timeline.items.filter((item) => item.status !== "REALIZED" && item.status !== "CANCELLED"),
    [timeline.items],
  );

  function updateLeg(index: number, patch: Partial<LegDraft>) {
    setLegs((current) => current.map((leg, i) => (i === index ? { ...leg, ...patch } : leg)));
  }

  function addLeg() {
    setLegs((current) => [...current, emptyLeg(startDate)]);
  }

  function removeLeg(index: number) {
    setLegs((current) => current.filter((_, i) => i !== index));
  }

  function validateLeg(leg: LegDraft): string | null {
    if (leg.paymentInstrumentId === "") return "Selecione o instrumento da parte.";
    if (leg.financedAmount.trim() === "" || !MONEY_PATTERN.test(leg.financedAmount.trim())) {
      return "Valor financiado deve ser um decimal válido.";
    }
    const count = Number(leg.installmentCount);
    if (Number.isNaN(count) || count < 1 || count > 120) {
      return "Quantidade de prestações deve ser entre 1 e 120.";
    }
    if (
      leg.firstCompetenceDate.trim() === "" ||
      !COMPETENCE_PATTERN.test(leg.firstCompetenceDate.trim())
    ) {
      return "Primeira competência deve estar no formato AAAA-MM.";
    }
    if (leg.firstDueDate.trim() === "" || !DATE_PATTERN.test(leg.firstDueDate.trim())) {
      return "Primeiro vencimento deve estar no formato AAAA-MM-DD.";
    }
    return null;
  }

  function reset() {
    setDescription("");
    setCategoryId("");
    setTotalAmount("");
    setPurchaseDate("");
    setStartDate("");
    setIsEssential(false);
    setIsCostOfLiving(false);
    setLegs([emptyLeg("")]);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void create.submit(async () => {
      if (description.trim() === "") throw new Error("Informe a descrição do compromisso.");
      if (totalAmount.trim() === "" || !MONEY_PATTERN.test(totalAmount.trim())) {
        throw new Error("Valor total deve ser um decimal válido.");
      }
      if (purchaseDate.trim() === "" || !DATE_PATTERN.test(purchaseDate.trim())) {
        throw new Error("Data da compra deve estar no formato AAAA-MM-DD.");
      }
      if (startDate.trim() === "" || !DATE_PATTERN.test(startDate.trim())) {
        throw new Error("Data de início deve estar no formato AAAA-MM-DD.");
      }
      if (legs.length === 0) throw new Error("Adicione ao menos uma parte ao parcelamento.");

      const legsInput: CreateInstallmentLegInput[] = legs.map((leg) => {
        const error = validateLeg(leg);
        if (error !== null) throw new Error(error);
        return {
          paymentInstrumentId: leg.paymentInstrumentId,
          financedAmount: leg.financedAmount.trim(),
          installmentCount: Number(leg.installmentCount),
          firstCompetenceDate: leg.firstCompetenceDate.trim(),
          firstDueDate: leg.firstDueDate.trim(),
        };
      });

      await createInstallmentPlan({
        description: description.trim(),
        categoryId: categoryId === "" ? undefined : categoryId,
        totalAmount: totalAmount.trim(),
        purchaseDate: purchaseDate.trim(),
        startDate: startDate.trim(),
        isEssential,
        isCostOfLiving,
        legs: legsInput,
      });
      reset();
      await Promise.all([plans.reload(), timeline.reload()]);
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <ListPanel
          title="Compromissos parcelados"
          loading={plans.loading}
          error={plans.error}
          items={plans.items}
          emptyMessage="Nenhum parcelamento cadastrado"
          emptyHint="Registre compras parceladas — inclusive em mais de um cartão."
          getKey={(plan) => plan.id}
          onRetry={() => void plans.reload()}
          renderItem={(plan: InstallmentPlan) => (
            <ListRow
              title={plan.description}
              subtitle={[
                `${plan.legs.length} ${plan.legs.length === 1 ? "parte" : "partes"}`,
                `resta ${formatMoney(plan.summary.remainingAmount)}`,
                `${plan.summary.remainingCount}/${plan.summary.totalCount} prestações`,
                `termina ${formatDate(plan.summary.endDate)}`,
              ].join(" · ")}
              meta={formatMoney(plan.totalAmount)}
              badge={<Badge tone="violet">{plan.summary.durationMonths} meses</Badge>}
              actions={
                <RowActions
                  onDelete={() =>
                    void removeItem(
                      `Cancelar o parcelamento "${plan.description}"?`,
                      () => deleteInstallmentPlan(plan.id),
                      () => Promise.all([plans.reload(), timeline.reload()]),
                    )
                  }
                />
              }
            />
          )}
        />
        <FormCard
          title="Novo parcelamento"
          subtitle="Um compromisso consolidado, dividido em partes por instrumento."
          submitting={create.submitting}
          error={create.error}
          success={create.success}
          onSubmit={handleSubmit}
        >
          <TextInput
            label="Descrição"
            name="installment-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Ex.: TV TCL"
            autoComplete="off"
          />
          <Select
            label="Categoria"
            name="installment-category"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            options={categoryOptions}
            placeholder="Selecione a categoria"
          />
          <TextInput
            label="Valor total"
            name="installment-total"
            value={totalAmount}
            onChange={(event) => setTotalAmount(event.target.value)}
            placeholder="2400"
            inputMode="decimal"
            hint="Deve ser igual à soma das partes."
          />
          <div className="grid grid-cols-2 gap-3">
            <TextInput
              label="Data da compra"
              name="installment-purchase-date"
              value={purchaseDate}
              onChange={(event) => setPurchaseDate(event.target.value)}
              placeholder="AAAA-MM-DD"
            />
            <TextInput
              label="Data de início"
              name="installment-start-date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              placeholder="AAAA-MM-DD"
            />
          </div>

          <div className="flex flex-col gap-3 rounded-md border border-line bg-surface p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-ink">Partes</p>
              <Button variant="secondary" onClick={addLeg} type="button">
                Adicionar parte
              </Button>
            </div>
            {legs.map((leg, index) => (
              <div key={leg.key} className="flex flex-col gap-2 rounded-md border border-line p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-ink-soft">Parte {index + 1}</p>
                  {legs.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeLeg(index)}
                      className="text-xs text-error hover:underline"
                    >
                      Remover
                    </button>
                  ) : null}
                </div>
                <Select
                  label="Instrumento"
                  name={`installment-leg-${index}-instrument`}
                  value={leg.paymentInstrumentId}
                  onChange={(event) =>
                    updateLeg(index, { paymentInstrumentId: event.target.value })
                  }
                  options={instrumentOptions}
                  placeholder="Selecione o instrumento"
                />
                <div className="grid grid-cols-2 gap-3">
                  <TextInput
                    label="Valor financiado"
                    name={`installment-leg-${index}-amount`}
                    value={leg.financedAmount}
                    onChange={(event) => updateLeg(index, { financedAmount: event.target.value })}
                    placeholder="1200"
                    inputMode="decimal"
                  />
                  <TextInput
                    label="Nº de prestações"
                    name={`installment-leg-${index}-count`}
                    value={leg.installmentCount}
                    onChange={(event) => updateLeg(index, { installmentCount: event.target.value })}
                    placeholder="12"
                    inputMode="numeric"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <TextInput
                    label="1ª competência"
                    name={`installment-leg-${index}-competence`}
                    value={leg.firstCompetenceDate}
                    onChange={(event) =>
                      updateLeg(index, { firstCompetenceDate: event.target.value })
                    }
                    placeholder="AAAA-MM"
                  />
                  <TextInput
                    label="1º vencimento"
                    name={`installment-leg-${index}-due`}
                    value={leg.firstDueDate}
                    onChange={(event) => updateLeg(index, { firstDueDate: event.target.value })}
                    placeholder="AAAA-MM-DD"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={isEssential}
                onChange={(event) => setIsEssential(event.target.checked)}
                className="h-4 w-4"
              />
              Essencial
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={isCostOfLiving}
                onChange={(event) => setIsCostOfLiving(event.target.checked)}
                className="h-4 w-4"
              />
              Custo de vida
            </label>
          </div>
        </FormCard>
      </div>

      <ListPanel
        title="Próximas prestações"
        loading={timeline.loading}
        error={timeline.error}
        items={upcoming}
        emptyMessage="Nenhuma prestação futura"
        emptyHint="As prestações geradas aparecem aqui em ordem de vencimento."
        getKey={(item) => item.id}
        onRetry={() => void timeline.reload()}
        renderItem={(item: InstallmentTimelineItem) => (
          <ListRow
            title={`${item.planDescription} · ${item.sequence}ª`}
            subtitle={`vence ${formatDate(item.dueDate)} · ${
              instrumentNameById.get(item.paymentInstrumentId) ?? "instrumento"
            }`}
            meta={formatMoney(item.amount)}
            badge={<Badge>{TRANSACTION_STATUS_LABELS[item.status]}</Badge>}
            actions={
              <RowActions
                onDelete={() =>
                  void removeItem(
                    "Cancelar esta prestação?",
                    () => deleteInstallment(item.id),
                    () => Promise.all([plans.reload(), timeline.reload()]),
                  )
                }
              />
            }
          />
        )}
      />
    </div>
  );
}
