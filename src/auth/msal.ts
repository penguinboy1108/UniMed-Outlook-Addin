import {
  createNestablePublicClientApplication,
  IPublicClientApplication,
  AuthenticationResult,
} from "@azure/msal-browser";
import { AddinAuthConfig } from "./config";
import { TokenDriver, TokenResult } from "./TokenSession";
import { signInWithDialog } from "./officeDialog";
import { ApiError } from "../domain/errors";

/* global Office, window */

export function msalConfiguration(config: AddinAuthConfig) {
  return {
    auth: {
      clientId: config.clientId,
      authority: `https://login.microsoftonline.com/${config.tenantId}`,
      redirectUri: `${window.location.origin}/dialog-signin.html`,
    },
    cache: { cacheLocation: "memoryStorage" as const },
  };
}

function tokenResult(result: AuthenticationResult): TokenResult {
  return {
    accessToken: result.accessToken,
    accountKey: result.account?.homeAccountId || "",
    expiresAt: result.expiresOn?.getTime() || 0,
  };
}

export class MsalTokenDriver implements TokenDriver {
  private client: Promise<IPublicClientApplication> | undefined;
  private dialogToken: TokenResult | undefined;
  constructor(private readonly config: AddinAuthConfig) {}
  private naaSupported(): boolean {
    return (
      typeof Office !== "undefined" &&
      !!Office.context?.requirements?.isSetSupported("NestedAppAuth", "1.1")
    );
  }
  private instance(): Promise<IPublicClientApplication> {
    if (!this.client)
      this.client = createNestablePublicClientApplication(msalConfiguration(this.config)).catch(
        () => {
          this.client = undefined;
          throw new ApiError(
            401,
            "SIGN_IN_UNAVAILABLE",
            "Microsoft sign-in could not initialise. Select Sign in to try again."
          );
        }
      );
    return this.client;
  }
  async silent(): Promise<TokenResult> {
    if (!this.naaSupported()) {
      if (this.dialogToken && this.dialogToken.expiresAt > Date.now() + 60000)
        return this.dialogToken;
      throw new ApiError(
        401,
        "SIGN_IN_REQUIRED",
        "Select Sign in to connect using Outlook's secure dialog."
      );
    }
    try {
      return tokenResult(
        await (await this.instance()).acquireTokenSilent({ scopes: [this.config.scope] })
      );
    } catch {
      throw new ApiError(
        401,
        "SIGN_IN_REQUIRED",
        "Select Sign in to connect or renew your Email Templates session."
      );
    }
  }
  async interactive(): Promise<TokenResult> {
    if (!this.naaSupported()) {
      this.dialogToken = await signInWithDialog(this.config);
      return this.dialogToken;
    }
    try {
      return tokenResult(
        await (await this.instance()).acquireTokenPopup({ scopes: [this.config.scope] })
      );
    } catch {
      throw new ApiError(
        401,
        "SIGN_IN_REQUIRED",
        "Microsoft sign-in was not completed. Your unsaved work remains in this pane."
      );
    }
  }
}
