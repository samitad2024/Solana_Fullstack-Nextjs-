// Domain Errors Hierarchy
// Framework-agnostic typed errors mapped to HTTP status codes in Presentation layer.

export type DomainErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTHORIZATION_ERROR'
  | 'NOT_FOUND_ERROR'
  | 'CONFLICT_ERROR'
  | 'INVALID_STATE_ERROR';

export class DomainError extends Error {
  public readonly code: DomainErrorCode;

  constructor(code: DomainErrorCode, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends DomainError {
  constructor(message: string) {
    super('VALIDATION_ERROR', message);
  }
}

export class AuthorizationError extends DomainError {
  constructor(message: string) {
    super('AUTHORIZATION_ERROR', message);
  }
}

export class NotFoundError extends DomainError {
  constructor(message: string) {
    super('NOT_FOUND_ERROR', message);
  }
}

export class ConflictError extends DomainError {
  constructor(message: string) {
    super('CONFLICT_ERROR', message);
  }
}

export class InvalidStateError extends DomainError {
  constructor(message: string) {
    super('INVALID_STATE_ERROR', message);
  }
}

