import { sanitizeHtml, textFromHtml } from "../domain/content";

/* global Office */

function officeError(operation: string, error: Office.Error): Error {
  return new Error(`${operation}: ${error.message} (code ${error.code}). Please try again.`);
}

export function insertTemplate(template: { bodyHtml: string }): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof Office === "undefined") {
      reject(
        new Error("Open UniMed Templates from an email reply in Outlook to insert a template.")
      );
      return;
    }

    const item = Office.context?.mailbox?.item;
    const body = item?.body;
    if (
      item?.itemType !== Office.MailboxEnums.ItemType.Message ||
      typeof body?.getTypeAsync !== "function" ||
      typeof body?.setSelectedDataAsync !== "function"
    ) {
      reject(
        new Error("Open a message in reply or compose mode, then try inserting the template again.")
      );
      return;
    }

    body.getTypeAsync((typeResult) => {
      if (typeResult.status === Office.AsyncResultStatus.Failed) {
        reject(officeError("Could not determine the email format", typeResult.error));
        return;
      }

      const coercionType = typeResult.value;
      if (coercionType !== Office.CoercionType.Html && coercionType !== Office.CoercionType.Text) {
        reject(
          new Error(
            "This email format is unsupported. Use an HTML or plain-text reply and try again."
          )
        );
        return;
      }

      try {
        const html = sanitizeHtml(template.bodyHtml);
        const text = textFromHtml(html);
        if (!text) throw new Error("This template has no insertable content.");
        const content =
          coercionType === Office.CoercionType.Html
            ? html
            : text.replace(/\n/g, "\r\n") + "\r\n\r\n";
        // Insert at the cursor (or replace the selection); never rewrite the entire body.
        body.setSelectedDataAsync(content, { coercionType }, (insertResult) => {
          if (insertResult.status === Office.AsyncResultStatus.Failed) {
            reject(officeError("Could not insert the template", insertResult.error));
            return;
          }
          resolve();
        });
      } catch (error) {
        reject(error);
      }
    });
  });
}
