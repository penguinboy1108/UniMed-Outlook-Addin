import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Button, Field, Input, makeStyles, Spinner, tokens } from "@fluentui/react-components";
import { ApplicationRuntime } from "../../api/contracts";
import { allPages } from "../../api/pagination";
import { Team, Template, TemplateDraft, TemplateStatus, UserContext } from "../../domain/models";
import { canEdit } from "../../domain/policy";
import { errorMessage } from "../../domain/errors";
import { insertTemplate } from "../taskpane";
import TeamPicker from "./TeamPicker";
import SafePreview from "./SafePreview";
import TemplateEditor from "./TemplateEditor";

const useStyles = makeStyles({
  filters: { display: "grid", gap: "14px", marginBottom: "16px" },
  actions: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
    marginTop: "12px",
    marginBottom: "12px",
  },
  list: { listStyleType: "none", padding: "0", margin: "12px 0 20px", display: "grid", gap: "8px" },
  result: {
    width: "100%",
    textAlign: "left",
    padding: "12px",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: "6px",
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    fontFamily: "inherit",
    fontSize: "14px",
    cursor: "pointer",
    overflowWrap: "anywhere",
    "&[aria-pressed=true]": {
      border: `2px solid ${tokens.colorBrandStroke1}`,
      padding: "11px",
      backgroundColor: tokens.colorBrandBackground2,
    },
    "&:focus-visible": { outline: `2px solid ${tokens.colorBrandStroke1}`, outlineOffset: "2px" },
  },
  resultTitle: { display: "block", fontWeight: "600", marginBottom: "6px", lineHeight: "20px" },
  meta: {
    display: "block",
    color: tokens.colorNeutralForeground2,
    fontSize: "12px",
    lineHeight: "18px",
  },
  preview: {
    padding: "16px",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: "8px",
    backgroundColor: tokens.colorNeutralBackground1,
  },
  title: { margin: "8px 0 12px", fontSize: "18px", lineHeight: "26px", overflowWrap: "anywhere" },
  note: { lineHeight: "20px", color: tokens.colorNeutralForeground2, fontSize: "12px" },
  status: { lineHeight: "22px", overflowWrap: "anywhere" },
  error: { color: tokens.colorStatusDangerForeground1 },
  success: { color: tokens.colorStatusSuccessForeground1 },
  insert: { width: "100%", marginTop: "16px" },
  select: { minHeight: "34px", width: "100%", padding: "4px", boxSizing: "border-box" },
});

export default function TemplateLibrary({ runtime }: { runtime: ApplicationRuntime }) {
  const styles = useStyles();
  const [context, setContext] = useState<UserContext | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamId, setTeamId] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<TemplateStatus>("Published");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selected, setSelected] = useState<Template | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [editor, setEditor] = useState<{ initial?: Template } | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);

  useEffect(() => {
    let active = true;
    setError("");
    Promise.all([runtime.api.getMe(), allPages(() => runtime.api.listTeams())])
      .then(([me, items]) => {
        if (active) {
          setContext(me);
          setTeams(items);
        }
      })
      .catch((error) => {
        if (active) {
          setError(errorMessage(error));
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [runtime, refresh]);

  useEffect(() => {
    if (!context) return undefined;
    let active = true;
    setLoading(true);
    setError("");
    setTemplates([]);
    setSelected(null);
    setConfirmArchive(false);
    allPages((cursor) =>
      runtime.api.listTemplates({ teamId: teamId || undefined, search, status: view, cursor })
    )
      .then((items) => {
        if (active) {
          setTemplates(items);
          setSelected(items[0] || null);
        }
      })
      .catch((error) => {
        if (active) setError(errorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [runtime, context, teamId, search, view, refresh]);

  const editableTeams = context ? teams.filter((team) => canEdit(context, team.id)) : [];
  const archiveAllowed =
    editableTeams.length > 0 && (!teamId || editableTeams.some((team) => team.id === teamId));
  const changeTeam = (id: string) => {
    setTeamId(id);
    setNotice(null);
    if (id && !editableTeams.some((team) => team.id === id)) setView("Published");
  };

  const runAction = async (action: () => Promise<void>) => {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await action();
    } catch (error) {
      setNotice({ error: true, message: errorMessage(error) });
    } finally {
      operation.current = false;
      setBusy(false);
    }
  };

  const insert = () =>
    runAction(async () => {
      const current = await runtime.api.getTemplate(selected.teamId, selected.id);
      if (current.status !== "Published")
        throw new Error("This template has been archived. Refresh to choose a published template.");
      await insertTemplate(current);
      setNotice({ error: false, message: "Template inserted. Review your reply before sending." });
    });

  const archive = () =>
    runAction(async () => {
      await runtime.api.archiveTemplate(selected.teamId, selected.id, selected.etag);
      setConfirmArchive(false);
      setRefresh((value) => value + 1);
      setNotice({
        error: false,
        message: "Template archived. You can find it in Archived templates.",
      });
    });
  const restore = () =>
    runAction(async () => {
      await runtime.api.restoreTemplate(selected.teamId, selected.id, selected.etag);
      setRefresh((value) => value + 1);
      setNotice({ error: false, message: "Template restored to published templates." });
    });

  const save = async (targetTeamId: string, draft: TemplateDraft, initial?: Template) => {
    if (initial) await runtime.api.updateTemplate(initial.teamId, initial.id, draft, initial.etag);
    else await runtime.api.createTemplate(targetTeamId, draft);
    setEditor(null);
    setRefresh((value) => value + 1);
    setNotice({ error: false, message: "Template saved." });
  };

  if (editor)
    return (
      <TemplateEditor
        key={editor.initial?.id || "new"}
        teams={editableTeams}
        initial={editor.initial}
        selectedTeamId={teamId}
        onSave={save}
        onReload={(initial) => runtime.api.getTemplate(initial.teamId, initial.id)}
        onCancel={() => setEditor(null)}
      />
    );

  return (
    <section aria-label="Template library">
      {context && (
        <p className={styles.note}>
          Viewing as {context.user.displayName}
          {context.isGlobalAdmin ? " · Application Global Admin" : ""}
        </p>
      )}
      <div className={styles.filters}>
        <TeamPicker teams={teams} selectedId={teamId} onSelect={changeTeam} />
        <Field label="Search templates" hint="Title, subject, body, category or keywords">
          <Input
            aria-label="Search templates"
            type="search"
            value={search}
            maxLength={1000}
            onChange={(_, data) => {
              setSearch(data.value);
              setNotice(null);
            }}
            placeholder="Search all template content"
          />
        </Field>
        {archiveAllowed && (
          <Field label="Template view">
            <select
              className={styles.select}
              aria-label="Template view"
              value={view}
              onChange={(event) => {
                setView(event.target.value as TemplateStatus);
                setNotice(null);
              }}
            >
              <option value="Published">Published templates</option>
              <option value="Archived">Archived templates</option>
            </select>
          </Field>
        )}
      </div>
      <div className={styles.actions}>
        {editableTeams.length > 0 && (
          <Button
            appearance="primary"
            disabled={busy}
            onClick={() => {
              setEditor({});
              setNotice(null);
            }}
          >
            New template
          </Button>
        )}
        <Button
          disabled={busy || loading}
          onClick={() => {
            setNotice(null);
            setRefresh((value) => value + 1);
          }}
        >
          Refresh
        </Button>
      </div>
      {notice && (
        <p
          className={`${styles.status} ${notice.error ? styles.error : styles.success}`}
          role={notice.error ? "alert" : "status"}
        >
          {notice.message}
        </p>
      )}
      {loading && <Spinner size="small" label="Loading templates…" />}
      {error && (
        <div role="alert" className={styles.error}>
          <p>{error}</p>
          <Button onClick={() => setRefresh((value) => value + 1)}>Try again</Button>
        </div>
      )}
      {!loading && !error && templates.length === 0 && (
        <p role="status">
          {teams.length === 0
            ? "You do not have access to any active template teams."
            : "No templates match these filters."}
        </p>
      )}
      {!loading && !error && templates.length > 0 && (
        <>
          <p className={styles.note}>
            {templates.length} {templates.length === 1 ? "template" : "templates"}
          </p>
          <ul className={styles.list} aria-label="Template results">
            {templates.map((template) => (
              <li key={`${template.teamId}/${template.id}`}>
                <button
                  className={styles.result}
                  aria-pressed={
                    selected?.id === template.id && selected?.teamId === template.teamId
                  }
                  onClick={() => {
                    setSelected(template);
                    setConfirmArchive(false);
                    setNotice(null);
                  }}
                >
                  <span className={styles.resultTitle}>{template.title}</span>
                  <span className={styles.meta}>
                    {teams.find((team) => team.id === template.teamId)?.name} ·{" "}
                    {context?.teams.find((team) => team.teamId === template.teamId)?.role}
                    {template.category ? ` · ${template.category}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && (
            <article className={styles.preview} aria-label="Selected template">
              <span className={styles.meta}>
                {teams.find((team) => team.id === selected.teamId)?.name} · {selected.status}
              </span>
              <h2 className={styles.title}>{selected.title}</h2>
              {selected.subject && <p className={styles.note}>Subject: {selected.subject}</p>}
              <SafePreview html={selected.bodyHtml} />
              {selected.status === "Published" && (
                <>
                  <Button
                    className={styles.insert}
                    appearance="primary"
                    size="large"
                    disabled={busy}
                    aria-busy={busy}
                    onClick={insert}
                  >
                    Insert Template
                  </Button>
                  <p className={styles.note}>
                    Place the cursor in your reply first. Selected text is replaced. With no active
                    body cursor, Outlook inserts at the top.
                  </p>
                </>
              )}
              {context && canEdit(context, selected.teamId) && (
                <div className={styles.actions}>
                  <Button
                    disabled={busy}
                    onClick={() => {
                      setEditor({ initial: selected });
                      setNotice(null);
                    }}
                  >
                    Edit template
                  </Button>
                  {selected.status === "Published" ? (
                    <Button disabled={busy} onClick={() => setConfirmArchive(true)}>
                      Archive
                    </Button>
                  ) : (
                    <Button disabled={busy} onClick={restore}>
                      Restore template
                    </Button>
                  )}
                </div>
              )}
              {confirmArchive && (
                <section aria-label="Confirm archive">
                  <p>Archive this template? It will be removed from published results.</p>
                  <div className={styles.actions}>
                    <Button disabled={busy} onClick={archive}>
                      Confirm archive
                    </Button>
                    <Button disabled={busy} onClick={() => setConfirmArchive(false)}>
                      Cancel archive
                    </Button>
                  </div>
                </section>
              )}
            </article>
          )}
        </>
      )}
    </section>
  );
}
