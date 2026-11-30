/* global crypto */

export function newId(): string {
  return crypto.randomUUID();
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly correlationId = newId()
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function requireUuid(value: string, label: string): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new ApiError(400, "INVALID_ID", `${label} must be a logical UUID.`);
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return `${error.message} Reference: ${error.correlationId}`;
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
