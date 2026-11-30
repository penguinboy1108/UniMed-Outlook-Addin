import * as React from "react";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import TemplateEditor from "../../src/taskpane/components/TemplateEditor";
import { createDevelopmentRuntime } from "../../src/api/mock/runtime";
import { Template } from "../../src/domain/models";

/* global document, HTMLElement */

// Test-only entry: reproduce a genuine stale API version while keeping an editor draft open.
async function start() {
  const runtime = createDevelopmentRuntime();
  const teams = (await runtime.api.listTeams()).items;
  const original = (await runtime.api.listTemplates({})).items[0];
  await runtime.api.updateTemplate(
    original.teamId,
    original.id,
    { ...original, title: "Saved elsewhere" },
    original.etag
  );

  function Harness() {
    const [saved, setSaved] = useState(false);
    return (
      <FluentProvider theme={webLightTheme}>
        <TemplateEditor
          teams={teams}
          initial={original}
          selectedTeamId={original.teamId}
          onSave={async (_, draft, initial: Template) => {
            await runtime.api.updateTemplate(initial.teamId, initial.id, draft, initial.etag);
            setSaved(true);
          }}
          onReload={(initial) => runtime.api.getTemplate(initial.teamId, initial.id)}
          onCancel={() => {}}
        />
        {saved && <p role="status">Saved after conflict review.</p>}
      </FluentProvider>
    );
  }
  createRoot(document.getElementById("container") as HTMLElement).render(<Harness />);
}
void start();
