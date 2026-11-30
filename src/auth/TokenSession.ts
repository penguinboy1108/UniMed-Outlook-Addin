import { ApiError } from "../domain/errors";

export interface TokenResult {
  accessToken: string;
  accountKey: string;
  expiresAt: number;
}
export interface TokenDriver {
  silent(): Promise<TokenResult>;
  interactive(): Promise<TokenResult>;
}
export interface TokenProvider {
  getToken(): Promise<string>;
  signIn(): Promise<void>;
  subscribe(listener: () => void): () => void;
}

export class TokenSession implements TokenProvider {
  private accountKey = "";
  private listeners = new Set<() => void>();
  private signingIn: Promise<void> | undefined;
  constructor(private readonly driver: TokenDriver) {}

  private accept(result: TokenResult, interactive: boolean): string {
    if (
      !result.accessToken ||
      !result.accountKey ||
      !Number.isFinite(result.expiresAt) ||
      result.expiresAt <= Date.now() + 30000
    ) {
      throw new ApiError(
        401,
        "SIGN_IN_REQUIRED",
        "Select Sign in to renew your Email Templates session."
      );
    }
    const previous = this.accountKey;
    this.accountKey = result.accountKey;
    if (previous !== result.accountKey && (previous || interactive)) {
      this.listeners.forEach((listener) => listener());
      if (!interactive)
        throw new ApiError(
          401,
          "ACCOUNT_CHANGED",
          "The signed-in account changed. Your previous library was cleared."
        );
    }
    return result.accessToken;
  }

  async getToken(): Promise<string> {
    return this.accept(await this.driver.silent(), false);
  }
  signIn(): Promise<void> {
    if (!this.signingIn)
      this.signingIn = this.driver
        .interactive()
        .then((result) => {
          this.accept(result, true);
        })
        .finally(() => {
          this.signingIn = undefined;
        });
    return this.signingIn;
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}
