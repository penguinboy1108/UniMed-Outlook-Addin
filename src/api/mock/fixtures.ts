import { Membership, Team, Template, UserIdentity } from "../../domain/models";
import { directDebitTemplate } from "../../taskpane/templates";

export const FIXTURE_MARKER = "M1_SYNTHETIC_FIXTURES_ONLY";
export const DEMO_TENANT = "10000000-0000-4000-8000-000000000001";
export const TEAM_IDS = {
  accountCare: "20000000-0000-4000-8000-000000000001",
  claims: "20000000-0000-4000-8000-000000000002",
  membership: "20000000-0000-4000-8000-000000000003",
  disabled: "20000000-0000-4000-8000-000000000004",
  private: "20000000-0000-4000-8000-000000000005",
};

export interface FixtureUser extends UserIdentity {
  persona: string;
  enabled: boolean;
  internal: boolean;
  isGlobalAdmin: boolean;
}
export interface FixtureData {
  users: FixtureUser[];
  teams: Team[];
  memberships: Membership[];
  templates: Template[];
}

export function createFixtures(): FixtureData {
  const now = "2026-11-30T00:00:00.000Z";
  const users: FixtureUser[] = [
    ["admin", "Demo global admin"],
    ["multi", "Demo multi-team user"],
    ["editor", "Demo editor"],
    ["member", "Demo member"],
    ["none", "Demo no-access user"],
  ].map(([persona, displayName], index) => ({
    persona,
    displayName,
    objectId: `30000000-0000-4000-8000-00000000000${index + 1}`,
    tenantId: DEMO_TENANT,
    email: `${persona}@example.invalid`,
    enabled: true,
    internal: true,
    isGlobalAdmin: persona === "admin",
  }));
  const teams: Team[] = [
    [TEAM_IDS.accountCare, "account-care", "Account Care"],
    [TEAM_IDS.claims, "claims", "Claims"],
    [TEAM_IDS.membership, "membership", "Membership"],
    [TEAM_IDS.disabled, "inactive-demo", "Inactive Team"],
    [TEAM_IDS.private, "restricted-demo", "Restricted Team"],
  ].map(([id, key, name]) => ({
    id,
    key,
    name,
    description: "Synthetic development library",
    status: id === TEAM_IDS.disabled ? "Disabled" : "Active",
    createdAt: now,
    updatedAt: now,
  }));
  const memberships: Membership[] = [];
  const add = (persona: string, teamId: string, role: Membership["role"]) => {
    const user = users.find((item) => item.persona === persona);
    memberships.push({ tenantId: DEMO_TENANT, objectId: user.objectId, teamId, role });
  };
  add("multi", TEAM_IDS.accountCare, "Leader");
  add("multi", TEAM_IDS.claims, "Editor");
  add("multi", TEAM_IDS.membership, "Member");
  add("multi", TEAM_IDS.disabled, "Leader");
  add("editor", TEAM_IDS.accountCare, "Editor");
  add("editor", TEAM_IDS.claims, "Member");
  add("member", TEAM_IDS.accountCare, "Member");

  const specs = [
    [
      TEAM_IDS.accountCare,
      directDebitTemplate.name,
      "Your direct debit",
      directDebitTemplate.html,
      "Payments",
      "banking",
    ],
    [
      TEAM_IDS.claims,
      "Claim progress",
      "Claim update",
      "<p>Hi,</p><p>We are reviewing your reimbursement request. We will contact you with an update.</p><p>Kind regards,</p>",
      "Claims support",
      "status",
    ],
    [
      TEAM_IDS.membership,
      "Cover information",
      "Your cover details",
      "<p>Hi,</p><p>Thank you for asking about your cover. Please check your policy schedule for the details.</p><p>Kind regards,</p>",
      "Policy",
      "cover",
    ],
    [
      TEAM_IDS.accountCare,
      "Previous payment wording",
      "",
      "<p>This synthetic archived response is retained for authorised editors.</p>",
      "Payments",
      "legacy",
    ],
    [
      TEAM_IDS.disabled,
      "Inactive response",
      "",
      "<p>This inactive team's fixture must never appear in normal results.</p>",
      "",
      "",
    ],
    [
      TEAM_IDS.private,
      "Restricted response",
      "",
      "<p>This fixture belongs to a different team.</p>",
      "",
      "",
    ],
  ];
  const templates: Template[] = specs.map(
    ([teamId, title, subject, bodyHtml, category, keywords], index) => ({
      id: `40000000-0000-4000-8000-00000000000${index + 1}`,
      teamId,
      title,
      subject,
      bodyHtml,
      category,
      keywords,
      // Deliberately not authoritative: search and insertion derive from current HTML.
      bodyText: "",
      sortOrder: index,
      status: index === 3 ? "Archived" : "Published",
      etag: '"1"',
      createdAt: now,
      modifiedAt: now,
      createdByObjectId: users[0].objectId,
      modifiedByObjectId: users[0].objectId,
      ...(index === 3 ? { archivedAt: now, archivedByObjectId: users[0].objectId } : {}),
    })
  );
  return { users, teams, memberships, templates };
}
