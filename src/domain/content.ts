import DOMPurify from "dompurify";
import { ApiError } from "./errors";
import { TemplateDraft } from "./models";

/* global document */

export function sanitizeHtml(html: string): string {
  if (typeof html !== "string" || html.length > 50000) {
    throw new ApiError(400, "INVALID_BODY", "Template body must be at most 50,000 characters.");
  }
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "p",
      "div",
      "br",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "span",
      "ul",
      "ol",
      "li",
      "a",
      "blockquote",
      "h2",
      "h3",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
    ],
    ALLOWED_ATTR: ["href", "title", "colspan", "rowspan"],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:\/\/|mailto:)/i,
  });
}

export function textFromHtml(safeHtml: string): string {
  const container = document.createElement("div");
  container.innerHTML = sanitizeHtml(safeHtml);
  container.querySelectorAll("br").forEach((element) => element.replaceWith("\n"));
  container.querySelectorAll("th, td").forEach((element) => element.append("\t"));
  container
    .querySelectorAll("p, div, li, blockquote, h2, h3, tr")
    .forEach((element) => element.append("\n\n"));
  return (container.textContent || "")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function validateDraft(input: TemplateDraft): TemplateDraft & { bodyText: string } {
  const text = (value: unknown, label: string, limit: number) => {
    if (typeof value !== "string" || value.length > limit) {
      throw new ApiError(
        400,
        "INVALID_TEMPLATE",
        `${label} must be text of at most ${limit} characters.`
      );
    }
    return value.trim();
  };
  const title = text(input?.title, "Title", 200);
  if (!title) throw new ApiError(400, "TITLE_REQUIRED", "Enter a template title.");
  const bodyHtml = sanitizeHtml(input?.bodyHtml);
  const bodyText = textFromHtml(bodyHtml);
  if (!bodyText) throw new ApiError(400, "BODY_REQUIRED", "Enter a template body.");
  if (!Number.isInteger(input.sortOrder) || Math.abs(input.sortOrder) > 10000) {
    throw new ApiError(
      400,
      "INVALID_SORT_ORDER",
      "Sort order must be an integer between -10,000 and 10,000."
    );
  }
  return {
    title,
    subject: text(input.subject, "Subject", 255),
    category: text(input.category, "Category", 100),
    keywords: text(input.keywords, "Keywords", 1000),
    bodyHtml,
    bodyText,
    sortOrder: input.sortOrder,
  };
}
