import { EmailTemplatesApi, Page, TemplateQuery } from "./contracts";
import { Team, Template, TemplateDraft, TemplateVersion, UserContext } from "../domain/models";
import { ApiError, newId, requireUuid } from "../domain/errors";
import { TokenProvider } from "../auth/TokenSession";

/* global fetch, AbortController, setTimeout, clearTimeout, URLSearchParams */

export class HttpApi implements EmailTemplatesApi {
  constructor(
    private readonly baseUrl: string,
    private readonly tokens: TokenProvider,
    private readonly send: typeof fetch = fetch
  ) {}

  private async request<T>(path: string, method = "GET", body?: object, etag?: string): Promise<T> {
    const token = await this.tokens.getToken();
    const correlationId = newId();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await this.send(this.baseUrl + path, {
        method,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Email-Templates-Version": "1",
          "X-Correlation-ID": correlationId,
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(etag ? { "If-Match": etag } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const error = data?.error;
        throw new ApiError(
          response.status,
          typeof error?.code === "string" ? error.code : "REQUEST_FAILED",
          typeof error?.message === "string"
            ? error.message
            : response.status === 401
              ? "Select Sign in to renew your Email Templates session."
              : "The Email Templates service could not complete this request.",
          typeof error?.correlationId === "string" ? error.correlationId : correlationId
        );
      }
      if (data === null)
        throw new ApiError(
          503,
          "INVALID_RESPONSE",
          "The service returned an unexpected response.",
          correlationId
        );
      return data as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        503,
        "SERVICE_UNAVAILABLE",
        "Email Templates could not be reached. Keep your draft and try again.",
        correlationId
      );
    } finally {
      clearTimeout(timeout);
    }
  }
  private templatePath(teamId: string, templateId?: string): string {
    requireUuid(teamId, "Team ID");
    if (templateId !== undefined) requireUuid(templateId, "Template ID");
    return `/teams/${encodeURIComponent(teamId)}/templates${templateId ? `/${encodeURIComponent(templateId)}` : ""}`;
  }
  private draft(value: TemplateDraft): TemplateDraft {
    return {
      title: value.title,
      subject: value.subject,
      bodyHtml: value.bodyHtml,
      category: value.category,
      keywords: value.keywords,
      sortOrder: value.sortOrder,
    };
  }
  getMe(): Promise<UserContext> {
    return this.request("/me");
  }
  listTeams(): Promise<Page<Team>> {
    return this.request("/teams");
  }
  listTemplates(query: TemplateQuery): Promise<Page<Template>> {
    const params = new URLSearchParams();
    if (query.teamId) {
      requireUuid(query.teamId, "Team ID");
      params.set("teamId", query.teamId);
    }
    for (const key of ["search", "status", "cursor", "pageSize"] as const)
      if (query[key] !== undefined) params.set(key, String(query[key]));
    return this.request(`/templates?${params}`);
  }
  getTemplate(teamId: string, templateId: string): Promise<Template> {
    return this.request(this.templatePath(teamId, templateId));
  }
  createTemplate(teamId: string, draft: TemplateDraft): Promise<Template> {
    return this.request(this.templatePath(teamId), "POST", this.draft(draft));
  }
  updateTemplate(
    teamId: string,
    templateId: string,
    draft: TemplateDraft,
    ifMatch: string
  ): Promise<Template> {
    return this.request(this.templatePath(teamId, templateId), "PATCH", this.draft(draft), ifMatch);
  }
  archiveTemplate(teamId: string, templateId: string, ifMatch: string): Promise<Template> {
    return this.request(
      this.templatePath(teamId, templateId) + "/archive",
      "POST",
      undefined,
      ifMatch
    );
  }
  restoreTemplate(teamId: string, templateId: string, ifMatch: string): Promise<Template> {
    return this.request(
      this.templatePath(teamId, templateId) + "/restore",
      "POST",
      undefined,
      ifMatch
    );
  }
  listVersions(teamId: string, templateId: string): Promise<Page<TemplateVersion>> {
    return this.request(this.templatePath(teamId, templateId) + "/versions");
  }
}
