# Email Templates API contract v1

M1 implements an **in-process development mock** of this contract, not a deployed or authenticated HTTP server. Both future clients will consume the same logical routes under `/api/email-templates`. TypeScript interfaces are in `src/api/contracts.ts`; future Python handlers must preserve the same behavior and be tested against it.

## Identity and policy

`getMe()` returns an employee identity (`tenantId` + `objectId`), application admin flag, management eligibility and effective active-team roles. It exposes no raw SharePoint mapping or Entra group IDs. Role priority is Leader > Editor > Member. Global Admin applies only to this application; non-Active teams remain unavailable through normal endpoints.

Every mock API call resolves the current identity and membership again from the protected fixture data. Browser-returned role objects never authorise a mutation. Only own-team Leader/Editor or application Global Admin can create, edit, archive, restore or view history. Members receive published templates only. No business operation accepts a mailbox address as identity, arbitrary site URL, list ID or group ID.

Development providers use synthetic fixture memberships, **not real Entra access enforcement**. The production runtime exposes no mock identity, data or role selection; it reports service/authentication configuration missing until M2.

## M1 methods and future HTTP mapping

| Typed API method | Logical HTTP method/path | Contract |
| --- | --- | --- |
| `getMe` | `GET /me` | Current actor, roles and management eligibility. |
| `listTeams` | `GET /teams` | Only accessible active teams. |
| `listTemplates` | `GET /templates` | Published by default; optional logical team, independent search, status and cursor. An All Teams archive query includes only editable teams. |
| `getTemplate` | `GET /teams/{teamId}/templates/{templateId}` | Scope/status checked; sanitized current content. |
| `createTemplate` | `POST /teams/{teamId}/templates` | Explicit editable team UUID; validated draft; Published, new logical UUID and version. |
| `updateTemplate` | `PATCH /teams/{teamId}/templates/{templateId}` | Draft fields only; exact `If-Match` token. Logical IDs, actor fields and status are server-owned. |
| `archiveTemplate` | `POST /teams/{teamId}/templates/{templateId}/archive` | Exact version for a state change, actor/time, idempotent if already Archived. |
| `restoreTemplate` | `POST /teams/{teamId}/templates/{templateId}/restore` | Exact version for a state change, creates a new current revision, idempotent if already Published. |
| `listVersions` | `GET /teams/{teamId}/templates/{templateId}/versions` | Editor/Leader/Admin only; mock prior revision snapshots, not claimed SharePoint history. |

There is no hard-delete method. Directory, membership, provisioning, audit and repository provider boundaries are typed now; cloud implementations, management routes and provisioning operations belong to M2–M5.

## Validation, content and search

Draft fields: title (required, 200 characters), optional subject (255), body HTML (required, 50,000), optional category (100), optional keywords (1,000), integer sort order (-10,000 to 10,000). These limits are versioned application decisions, not assumed SharePoint column definitions.

DOMPurify applies an allowlist of basic formatting, paragraphs, lists, blockquotes, links and tables. Scripts, event handlers, styles, embedded media, images/remote trackers, SVG/MathML, IDs and arbitrary attributes are removed. Link schemes are HTTP, HTTPS or mailto. The same boundary is applied on write, read, preview and insertion; pasted HTML is sanitized before entering the editor. Plain text is derived from **current sanitized HTML**, even if a stored BodyText index is stale. No customer message content is read for search.

Search is case-insensitive substring matching across title, optional subject, current body text, category and keywords, combined with the selected team. Stable ordering is sort order, title, then logical ID. Results use `{ items, nextCursor? }`; the UI reads every page and rejects repeated cursors instead of silently truncating. Mock cursor format is not a commitment to a SharePoint paging format.

## Concurrency, errors and audit

An exact ETag is required on changes; wildcard/empty or stale tokens receive `412 STALE_TEMPLATE`. The editor retains the unsaved draft and offers an explicitly labelled discard-and-reload action. There is no automatic retry of a mutation or silent overwrite.

Errors include a safe message, stable code, HTTP-equivalent status and UUID correlation ID: 400 validation, 401 missing identity, 403 denied operation/status, 404 missing/not-disclosed resource, 409 duplicate, 412 stale version, 503 unavailable/forbidden environment. The future transport must preserve these values without exposing upstream Graph bodies or credentials.

Mock mutations record intent and outcome with actual synthetic actor tenant/object IDs, action, resource/team IDs, timestamp and correlation ID. They contain no template body. M1 audit and versions are in memory only and reset on reload; durable SharePoint records and native history are not implemented yet.

## Office adapter

Only `body.getTypeAsync` and `body.setSelectedDataAsync` are used. The selected published template is reloaded through the API before insertion. HTML is sanitized; text is freshly derived with paragraph breaks. No whole-body replacement, subject/recipient changes, mailbox enumeration, saving/sending or automatic retry occurs. With no selection Outlook inserts at its retained cursor, or at the top when body focus is lost. Real client acceptance remains separate from mocked tests.
