import { ApplicationRuntime } from "../contracts";
import { MockApi } from "./MockApi";
import { createFixtures } from "./fixtures";
import {
  assertMockEnvironment,
  MockAudit,
  MockAuth,
  MockAuthorisation,
  MockMembership,
  MockTeams,
  MockTemplates,
} from "./providers";

export function createDevelopmentRuntime(): ApplicationRuntime {
  assertMockEnvironment();
  const data = createFixtures();
  const auth = new MockAuth(data);
  return {
    api: new MockApi(
      auth,
      new MockAuthorisation(data, new MockMembership(data)),
      new MockTeams(data),
      new MockTemplates(data),
      new MockAudit()
    ),
    development: {
      personas: data.users.map((user) => ({ id: user.persona, label: user.displayName })),
      get selectedPersona() {
        return auth.selectedPersona;
      },
      selectPersona(id: string) {
        auth.selectPersona(id);
      },
    },
  };
}
