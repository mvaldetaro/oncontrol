/**
 * Erros de domínio da aplicação financeira.
 *
 * Todos os erros de domínio herdam de {@link DomainError} e carregam um
 * `code` estável usado nos boundaries HTTP (códigos de erro canônicos).
 */

export class DomainError extends Error {
  readonly code: string;
  readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.details = details;
  }
}

/** Valor monetário inválido (formato, precisão ou moeda). */
export class MoneyError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("MONEY_INVALID", message, details);
    this.name = "MoneyError";
  }
}

/** Data financeira inválida ou fora do formato esperado. */
export class DateError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("DATE_INVALID", message, details);
    this.name = "DateError";
  }
}

/** Entrada rejeitada por violação de invariante de domínio. */
export class InvariantViolationError extends DomainError {
  constructor(code: string, message: string, details?: unknown) {
    super(code, message, details);
    this.name = "InvariantViolationError";
  }
}

/** Recurso não encontrado (ou não pertencente ao usuário autenticado). */
export class NotFoundError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("NOT_FOUND", message, details);
    this.name = "NotFoundError";
  }
}

/** Conflito de estado: operação duplicada, idempotência ou integridade violada. */
export class ConflictError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("CONFLICT", message, details);
    this.name = "ConflictError";
  }
}

/** Ação não autorizada para o usuário autenticado. */
export class UnauthorizedError extends DomainError {
  constructor(message: string, details?: unknown) {
    super("UNAUTHORIZED", message, details);
    this.name = "UnauthorizedError";
  }
}
