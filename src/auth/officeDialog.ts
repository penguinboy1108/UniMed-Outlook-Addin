import { AddinAuthConfig } from "./config";
import { TokenResult } from "./TokenSession";
import { ApiError, newId } from "../domain/errors";

/* global Office, window, URL, URLSearchParams */

export function signInWithDialog(config: AddinAuthConfig): Promise<TokenResult> {
  return new Promise((resolve, reject) => {
    if (
      !config.enableDialogFallback ||
      typeof Office === "undefined" ||
      !Office.context?.ui ||
      !Office.context.requirements.isSetSupported("DialogOrigin", "1.1")
    ) {
      reject(
        new ApiError(
          401,
          "SIGN_IN_UNSUPPORTED",
          "This Outlook client needs NAA or the approved secure sign-in dialog. Ask Technology to confirm client support."
        )
      );
      return;
    }
    const origin = window.location.origin;
    const nonce = newId();
    const url = new URL("dialog-signin.html", origin);
    url.hash = new URLSearchParams({ nonce }).toString();
    let dialog: Office.Dialog | undefined;
    let finished = false;
    const finish = (error?: Error, token?: TokenResult) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      dialog?.close();
      if (error) reject(error);
      else resolve(token);
    };
    const timeout = window.setTimeout(
      () =>
        finish(
          new ApiError(401, "SIGN_IN_TIMEOUT", "Sign-in timed out. Select Sign in to try again.")
        ),
      120000
    );
    Office.context.ui.displayDialogAsync(
      url.href,
      { height: 60, width: 40, displayInIframe: false },
      (result) => {
        if (finished) {
          if (result.status === Office.AsyncResultStatus.Succeeded) result.value.close();
          return;
        }
        if (result.status === Office.AsyncResultStatus.Failed) {
          finish(
            new ApiError(
              401,
              "DIALOG_UNAVAILABLE",
              "The sign-in dialog could not open. Check Outlook's dialog permission and try again."
            )
          );
          return;
        }
        dialog = result.value;
        dialog.addEventHandler(
          Office.EventType.DialogMessageReceived,
          (event: { message: string; origin: string } | { error: number }) => {
            if (!("message" in event)) {
              finish(
                new ApiError(401, "SIGN_IN_INVALID", "The sign-in response could not be verified.")
              );
              return;
            }
            if (event.origin !== origin || event.message.length > 65536) {
              finish(
                new ApiError(401, "SIGN_IN_INVALID", "The sign-in response could not be verified.")
              );
              return;
            }
            try {
              const value = JSON.parse(event.message);
              if (value.nonce !== nonce || value.type !== "email-templates-auth") throw new Error();
              if (value.error) {
                finish(
                  new ApiError(
                    401,
                    "SIGN_IN_REQUIRED",
                    "Sign-in was not completed. Select Sign in to try again."
                  )
                );
                return;
              }
              if (
                typeof value.accessToken !== "string" ||
                typeof value.accountKey !== "string" ||
                typeof value.expiresAt !== "number"
              )
                throw new Error();
              finish(undefined, {
                accessToken: value.accessToken,
                accountKey: value.accountKey,
                expiresAt: value.expiresAt,
              });
            } catch {
              finish(
                new ApiError(401, "SIGN_IN_INVALID", "The sign-in response could not be verified.")
              );
            }
          }
        );
        dialog.addEventHandler(Office.EventType.DialogEventReceived, () =>
          finish(
            new ApiError(
              401,
              "SIGN_IN_CANCELLED",
              "Sign-in was closed. Your unsaved work remains in this pane."
            )
          )
        );
      }
    );
  });
}
