import { ApplicationRuntime } from "./contracts";
import { ApiError } from "../domain/errors";
import { validateAuthConfig } from "../auth/config";
import { TokenSession } from "../auth/TokenSession";
import { HttpApi } from "./HttpApi";

/* global __BUILD_MODE__, __ADDIN_CONFIG__, __ADDIN_MODE__ */

export async function createApplicationRuntime(): Promise<ApplicationRuntime> {
  const config = typeof __ADDIN_CONFIG__ !== "undefined" ? __ADDIN_CONFIG__ : null;
  if (config) {
    const approved = validateAuthConfig(config);
    const { MsalTokenDriver } = await import("../auth/msal");
    const tokens = new TokenSession(new MsalTokenDriver(approved));
    return { api: new HttpApi(approved.apiBaseUrl, tokens), authentication: tokens };
  }
  if (
    __BUILD_MODE__ === "development" &&
    (typeof __ADDIN_MODE__ === "undefined" || __ADDIN_MODE__ === "demo")
  ) {
    const { createDevelopmentRuntime } = await import("./mock/runtime");
    return createDevelopmentRuntime();
  }
  throw new ApiError(
    503,
    "AUTH_NOT_CONFIGURED",
    "Email Templates sign-in is not configured. Ask Technology to configure the approved API and Outlook client registrations."
  );
}
