import * as React from "react";
import { createRoot } from "react-dom/client";
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import App from "../../src/taskpane/components/App";
import { createDevelopmentRuntime } from "../../src/api/mock/runtime";
import { ApplicationRuntime, EmailTemplatesApi } from "../../src/api/contracts";
import { TokenSession } from "../../src/auth/TokenSession";
import { ApiError } from "../../src/domain/errors";

const state = { signedIn: false, rejectSignIn: false, persona: "multi", interactiveCalls: 0 };
(window as unknown as { authTest: typeof state }).authTest = state;
async function loadRuntime(): Promise<ApplicationRuntime> {
  const mock = createDevelopmentRuntime();
  const result = () => ({
    accessToken: "synthetic-only",
    accountKey: state.persona,
    expiresAt: Date.now() + 3600000,
  });
  const session = new TokenSession({
    silent: async () => {
      if (!state.signedIn)
        throw new ApiError(401, "SIGN_IN_REQUIRED", "Select Sign in to continue.");
      return result();
    },
    interactive: async () => {
      state.interactiveCalls++;
      if (state.rejectSignIn)
        throw new ApiError(401, "SIGN_IN_REQUIRED", "Microsoft sign-in was not completed.");
      state.signedIn = true;
      mock.development.selectPersona(state.persona);
      return result();
    },
  });
  const api = new Proxy(mock.api, {
    get(target, key) {
      return async (...args: unknown[]) => {
        await session.getToken();
        return Reflect.apply(target[key as keyof EmailTemplatesApi], target, args);
      };
    },
  });
  return {
    api,
    authentication: {
      signIn: () => session.signIn(),
      subscribe: (listener) => session.subscribe(listener),
    },
  };
}
createRoot(document.getElementById("container") as HTMLElement).render(
  <FluentProvider theme={webLightTheme}>
    <App title="UniMed Templates" loadRuntime={loadRuntime} />
  </FluentProvider>
);
