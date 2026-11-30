import { ApiError, requireUuid } from "../domain/errors";
/* global URL */

export interface AddinAuthConfig {
  tenantId: string;
  clientId: string;
  apiBaseUrl: string;
  scope: string;
  enableDialogFallback: boolean;
}

export function validateAuthConfig(value: AddinAuthConfig): AddinAuthConfig {
  try {
    requireUuid(value.tenantId, "Tenant");
    requireUuid(value.clientId, "Outlook client");
    const api = new URL(value.apiBaseUrl);
    if (
      api.protocol !== "https:" ||
      api.username ||
      api.password ||
      api.search ||
      api.hash ||
      api.pathname !== "/api/email-templates"
    )
      throw new Error();
    if (!/^api:\/\/[0-9a-f-]{36}\/Templates\.Access$/i.test(value.scope)) throw new Error();
    requireUuid(value.scope.split("/")[2], "API registration");
    if (typeof value.enableDialogFallback !== "boolean") throw new Error();
    return { ...value, apiBaseUrl: api.href };
  } catch {
    throw new ApiError(
      503,
      "AUTH_NOT_CONFIGURED",
      "Configure the approved tenant, Outlook client, API URL and Templates.Access scope before connecting."
    );
  }
}
