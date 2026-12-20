import type {
  ButtonHTMLAttributes,
  FormEvent,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { useEffect, useState } from "react";

/** Junta classes condicionais, ignorando valores falsos. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter((value): value is string => Boolean(value)).join(" ");
}

/** Formata um valor monetário decimal (ex.: "1000.5000") como BRL. */
export function formatMoney(value: string): string {
  const amount = Number(value);
  if (Number.isNaN(amount)) {
    return value;
  }
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(amount);
}

/** Formata uma data `YYYY-MM-DD` como `dd/mm/aaaa`. */
export function formatDate(value: string | null): string {
  if (value === null) {
    return "—";
  }
  const [year, month, day] = value.split("-");
  if (year === undefined || month === undefined || day === undefined) {
    return value;
  }
  return `${day}/${month}/${year}`;
}

/** Marca/logotipo do OnControl. */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-white",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
        <rect x="3" y="11" width="4" height="9" rx="1" />
        <rect x="10" y="5" width="4" height="15" rx="1" />
        <rect x="17" y="8" width="4" height="12" rx="1" />
      </svg>
    </span>
  );
}

/** Indicador de carregamento. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cn("animate-spin text-current", className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "link";
  loading?: boolean;
}

export function Button({
  variant = "primary",
  loading = false,
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  const base =
    "inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60";
  const variants = {
    primary: "bg-secondary text-white hover:bg-primary",
    secondary:
      "border border-line bg-transparent text-ink-soft hover:border-primary hover:text-primary",
    link: "h-auto bg-transparent p-0 text-primary hover:underline",
  };
  return (
    <button
      type="button"
      className={cn(base, variants[variant], className)}
      disabled={disabled === true || loading}
      {...rest}
    >
      {loading ? <Spinner className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function TextInput({ label, hint, error, id, className, ...rest }: TextInputProps) {
  const inputId = id ?? rest.name;
  return (
    <div className="flex flex-col gap-1">
      {label !== undefined ? (
        <label htmlFor={inputId} className="text-sm font-medium text-ink">
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        className={cn(
          "h-10 w-full rounded-md border bg-white px-3 text-sm text-ink placeholder:text-muted",
          "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40",
          error !== undefined ? "border-error" : "border-line",
          className,
        )}
        aria-invalid={error !== undefined ? true : undefined}
        {...rest}
      />
      {error !== undefined ? (
        <span className="text-xs text-error">{error}</span>
      ) : hint !== undefined ? (
        <span className="text-xs text-muted">{hint}</span>
      ) : null}
    </div>
  );
}

function digitsToMasked(digits: string): string {
  if (digits === "") return "";
  const cents = Number(digits);
  if (Number.isNaN(cents)) return "";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

function decimalToDigits(value: string): string {
  if (value === "") return "";
  const trimmed = value.trim();
  if (trimmed === "") return "";
  // aceita "1000.50", "1000,50", "1000"
  const normalized = trimmed.replace(",", ".");
  const number = Number(normalized);
  if (Number.isNaN(number)) return "";
  const cents = Math.round(Math.abs(number) * 100);
  const sign = number < 0 ? "-" : "";
  return `${sign}${String(cents)}`;
}

function digitsToDecimal(digits: string): string {
  if (digits === "" || digits === "-") return "";
  const isNegative = digits.startsWith("-");
  const onlyDigits = digits.replace(/\D/g, "");
  if (onlyDigits === "") return "";
  const cents = Number(onlyDigits);
  const value = (cents / 100).toFixed(2);
  return isNegative ? `-${value}` : value;
}

interface MoneyInputProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "onChange" | "value" | "defaultValue" | "max"
  > {
  label?: string;
  hint?: string;
  error?: string;
  value?: string;
  onChange?: (value: string) => void;
}

/** Campo monetário com máscara pt-BR na digitação. Emite valor decimal (ex.: "1000.50"). */
export function MoneyInput({
  label,
  hint,
  error,
  id,
  className,
  value = "",
  onChange,
  ...rest
}: MoneyInputProps) {
  const inputId = id ?? rest.name;
  const [display, setDisplay] = useState(() => {
    const digits = decimalToDigits(String(value));
    return digitsToMasked(digits.replace("-", ""));
  });

  useEffect(() => {
    const digits = decimalToDigits(String(value));
    if (digits === "") {
      setDisplay("");
      return;
    }
    const isNegative = digits.startsWith("-");
    const masked = digitsToMasked(digits.replace("-", ""));
    setDisplay(isNegative ? `-${masked.replace(/^R\$\s?/, "R$ ")}` : masked);
  }, [value]);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    const isNegative = raw.trim().startsWith("-");
    const onlyDigits = raw.replace(/\D/g, "");
    if (onlyDigits === "") {
      setDisplay("");
      onChange?.("");
      return;
    }
    const masked = digitsToMasked(onlyDigits);
    const nextDisplay = isNegative ? `-${masked}` : masked;
    setDisplay(nextDisplay);
    onChange?.(digitsToDecimal(isNegative ? `-${onlyDigits}` : onlyDigits));
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    const key = event.key;
    const allowedControls = [
      "Backspace",
      "Delete",
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "Tab",
      "Enter",
      "Escape",
      "Home",
      "End",
    ];
    const isControl =
      allowedControls.includes(key) || event.ctrlKey || event.metaKey || event.altKey;
    if (isControl) return;
    // Permite dígitos e sinal de menos
    if (/^[0-9-]$/.test(key)) return;
    event.preventDefault();
  }

  return (
    <div className="flex flex-col gap-1">
      {label !== undefined ? (
        <label htmlFor={inputId} className="text-sm font-medium text-ink">
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        value={display}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder="R$ 0,00"
        className={cn(
          "h-10 w-full rounded-md border bg-white px-3 text-sm text-ink placeholder:text-muted",
          "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40",
          error !== undefined ? "border-error" : "border-line",
          className,
        )}
        aria-invalid={error !== undefined ? true : undefined}
        {...rest}
      />
      {error !== undefined ? (
        <span className="text-xs text-error">{error}</span>
      ) : hint !== undefined ? (
        <span className="text-xs text-muted">{hint}</span>
      ) : null}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
}

export function Select({
  label,
  hint,
  error,
  options,
  placeholder,
  id,
  className,
  ...rest
}: SelectProps) {
  const inputId = id ?? rest.name;
  return (
    <div className="flex flex-col gap-1">
      {label !== undefined ? (
        <label htmlFor={inputId} className="text-sm font-medium text-ink">
          {label}
        </label>
      ) : null}
      <select
        id={inputId}
        className={cn(
          "h-10 w-full rounded-md border bg-white px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40",
          error !== undefined ? "border-error" : "border-line",
          className,
        )}
        aria-invalid={error !== undefined ? true : undefined}
        {...rest}
      >
        {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error !== undefined ? (
        <span className="text-xs text-error">{error}</span>
      ) : hint !== undefined ? (
        <span className="text-xs text-muted">{hint}</span>
      ) : null}
    </div>
  );
}

export function Alert({
  tone = "error",
  children,
}: {
  tone?: "error" | "success";
  children: ReactNode;
}) {
  const tones = {
    error: "border-error/30 bg-error/10 text-error",
    success: "border-success/30 bg-success/10 text-success",
  };
  return (
    <div className={cn("rounded-md border px-3 py-2 text-sm", tones[tone])} role="alert">
      {children}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-lg border border-line bg-white shadow-sm", className)}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "violet" | "green" | "red" | "amber";
}) {
  const tones = {
    neutral: "bg-surface-2 text-ink-soft",
    violet: "bg-primary/10 text-primary",
    green: "bg-success/10 text-success",
    red: "bg-error/10 text-error",
    amber: "bg-[#f59e0b]/15 text-[#b45309]",
  };
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function EmptyState({ message, hint }: { message: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line bg-surface px-4 py-10 text-center">
      <p className="text-sm font-medium text-ink">{message}</p>
      {hint !== undefined ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function ListRow({
  title,
  subtitle,
  meta,
  badge,
  actions,
}: {
  title: string;
  subtitle?: string;
  meta?: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-ink">{title}</p>
        {subtitle !== undefined && subtitle !== "" ? (
          <p className="truncate text-xs text-muted">{subtitle}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {meta !== undefined ? <span className="text-sm font-medium text-ink">{meta}</span> : null}
        {badge}
        {actions !== undefined ? <span className="flex items-center gap-1">{actions}</span> : null}
      </div>
    </div>
  );
}

/** Ações de linha (editar/excluir) exibidas no fim de cada item de lista. */
export function RowActions({ onEdit, onDelete }: { onEdit?: () => void; onDelete?: () => void }) {
  return (
    <span className="flex items-center gap-1">
      {onEdit !== undefined ? (
        <Button variant="link" className="text-xs" onClick={onEdit}>
          Editar
        </Button>
      ) : null}
      {onDelete !== undefined ? (
        <Button variant="link" className="text-xs text-error hover:text-error" onClick={onDelete}>
          Excluir
        </Button>
      ) : null}
    </span>
  );
}

export function ListPanel<T>({
  title,
  loading,
  error,
  items,
  emptyMessage,
  emptyHint,
  getKey,
  onRetry,
  renderItem,
}: {
  title: string;
  loading: boolean;
  error: string | null;
  items: T[];
  emptyMessage: string;
  emptyHint?: string;
  getKey: (item: T) => string;
  onRetry: () => void;
  renderItem: (item: T) => ReactNode;
}) {
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
        <span className="text-xs text-muted">
          {items.length} {items.length === 1 ? "registro" : "registros"}
        </span>
      </div>
      <div className="p-5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
            <Spinner className="h-4 w-4" />
            Carregando…
          </div>
        ) : error !== null ? (
          <div className="flex flex-col items-start gap-3">
            <Alert>{error}</Alert>
            <Button variant="secondary" onClick={onRetry}>
              Tentar novamente
            </Button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState message={emptyMessage} hint={emptyHint} />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((item) => (
              <li key={getKey(item)}>{renderItem(item)}</li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

export function FormCard({
  title,
  subtitle,
  submitting,
  error,
  success,
  submitLabel = "Salvar",
  onCancel,
  onSubmit,
  children,
}: {
  title: string;
  subtitle?: string;
  submitting: boolean;
  error: string | null;
  success: string | null;
  submitLabel?: string;
  onCancel?: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  return (
    <Card>
      <div className="border-b border-line px-5 py-4">
        <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
        {subtitle !== undefined ? <p className="mt-0.5 text-xs text-muted">{subtitle}</p> : null}
      </div>
      <form className="flex flex-col gap-4 p-5" onSubmit={onSubmit} noValidate>
        {children}
        {success !== null ? <Alert tone="success">{success}</Alert> : null}
        {error !== null ? <Alert>{error}</Alert> : null}
        <div className="flex items-center gap-2">
          <Button type="submit" loading={submitting} disabled={submitting}>
            {submitting ? "Salvando…" : submitLabel}
          </Button>
          {onCancel !== undefined ? (
            <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
              Cancelar
            </Button>
          ) : null}
        </div>
      </form>
    </Card>
  );
}
