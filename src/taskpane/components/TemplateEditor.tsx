import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Button, Field, Input, makeStyles, tokens } from "@fluentui/react-components";
import { Team, Template, TemplateDraft } from "../../domain/models";
import { ApiError, errorMessage } from "../../domain/errors";
import { sanitizeHtml, validateDraft } from "../../domain/content";
import SafePreview from "./SafePreview";

/* global document, HTMLDivElement */

const useStyles = makeStyles({
  form: { display: "flex", flexDirection: "column", rowGap: "14px", marginTop: "16px" },
  toolbar: { display: "flex", flexWrap: "wrap", gap: "4px" },
  body: {
    minHeight: "180px",
    maxHeight: "360px",
    overflowY: "auto",
    padding: "10px",
    border: `1px solid ${tokens.colorNeutralStroke1}`,
    borderRadius: "4px",
    backgroundColor: tokens.colorNeutralBackground1,
    lineHeight: "1.6",
    overflowWrap: "anywhere",
    "&:focus": { outline: `2px solid ${tokens.colorBrandStroke1}` },
  },
  actions: { display: "flex", flexWrap: "wrap", gap: "8px" },
  error: { color: tokens.colorStatusDangerForeground1, overflowWrap: "anywhere" },
  select: { minHeight: "34px", width: "100%", padding: "4px", boxSizing: "border-box" },
});

interface EditorProps {
  teams: Team[];
  initial?: Template;
  selectedTeamId: string;
  onSave(teamId: string, draft: TemplateDraft, initial?: Template): Promise<void>;
  onReload(initial: Template): Promise<Template>;
  onCancel(): void;
}

export default function TemplateEditor({
  teams,
  initial,
  selectedTeamId,
  onSave,
  onReload,
  onCancel,
}: EditorProps) {
  const styles = useStyles();
  const body = useRef<HTMLDivElement>(null);
  const saving = useRef(false);
  const [teamId, setTeamId] = useState(initial?.teamId || selectedTeamId);
  const [base, setBase] = useState(initial);
  const [draft, setDraft] = useState<TemplateDraft>(
    initial || { title: "", subject: "", bodyHtml: "", category: "", keywords: "", sortOrder: 0 }
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    if (body.current) body.current.innerHTML = sanitizeHtml(initial?.bodyHtml || "");
  }, []);

  const change = (field: keyof TemplateDraft, value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));
  const command = (name: string) => {
    body.current?.focus();
    document.execCommand(name);
    change("bodyHtml", body.current?.innerHTML || "");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving.current) return;
    setError("");
    if (!teams.some((team) => team.id === teamId)) {
      setError("Choose an editable team before saving.");
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const validated = validateDraft({ ...draft, bodyHtml: body.current?.innerHTML || "" });
      await onSave(teamId, validated, base);
    } catch (error) {
      setError(errorMessage(error));
      setConflict(error instanceof ApiError && error.status === 412);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const reload = async () => {
    if (!base || saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      const latest = await onReload(base);
      setBase(latest);
      setDraft(latest);
      setConflict(false);
      setError("");
      if (body.current) body.current.innerHTML = sanitizeHtml(latest.bodyHtml);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className={styles.form}
      onSubmit={save}
      aria-label={initial ? "Edit template" : "New template"}
    >
      <h2>{initial ? "Edit template" : "New template"}</h2>
      <Field label="Template team" required>
        <select
          className={styles.select}
          aria-label="Template team"
          value={teamId}
          disabled={!!initial || busy}
          onChange={(event) => setTeamId(event.target.value)}
        >
          <option value="">Choose a team</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Title" required>
        <Input
          aria-label="Title"
          disabled={busy}
          value={draft.title}
          maxLength={200}
          onChange={(_, data) => change("title", data.value)}
        />
      </Field>
      <Field label="Subject (optional)" hint="Used for search; your reply subject stays as it is.">
        <Input
          aria-label="Subject (optional)"
          disabled={busy}
          value={draft.subject}
          maxLength={255}
          onChange={(_, data) => change("subject", data.value)}
        />
      </Field>
      <Field label="Template body" required>
        <div className={styles.toolbar} role="toolbar" aria-label="Text formatting">
          {[
            ["bold", "Bold"],
            ["italic", "Italic"],
            ["underline", "Underline"],
            ["insertUnorderedList", "Bullets"],
            ["insertOrderedList", "Numbered list"],
          ].map(([name, label]) => (
            <Button
              key={name}
              disabled={busy}
              type="button"
              size="small"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => command(name)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div
          ref={body}
          className={styles.body}
          role="textbox"
          aria-label="Template body"
          aria-multiline="true"
          contentEditable={!busy}
          suppressContentEditableWarning
          onInput={() => change("bodyHtml", body.current?.innerHTML || "")}
          onDrop={(event) => event.preventDefault()}
          onPaste={(event) => {
            event.preventDefault();
            try {
              const plain = document.createElement("div");
              plain.textContent = event.clipboardData.getData("text/plain");
              const html =
                event.clipboardData.getData("text/html") || plain.innerHTML.replace(/\n/g, "<br>");
              document.execCommand("insertHTML", false, sanitizeHtml(html));
              change("bodyHtml", body.current?.innerHTML || "");
            } catch (error) {
              setError(errorMessage(error));
            }
          }}
        />
      </Field>
      <Field label="Category (optional)">
        <Input
          aria-label="Category (optional)"
          disabled={busy}
          value={draft.category}
          maxLength={100}
          onChange={(_, data) => change("category", data.value)}
        />
      </Field>
      <Field label="Keywords (optional)">
        <Input
          aria-label="Keywords (optional)"
          disabled={busy}
          value={draft.keywords}
          maxLength={1000}
          onChange={(_, data) => change("keywords", data.value)}
        />
      </Field>
      <Button type="button" disabled={busy} onClick={() => setPreview(!preview)}>
        {preview ? "Hide preview" : "Preview template"}
      </Button>
      {preview && <SafePreview html={draft.bodyHtml} />}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {conflict && (
        <div>
          <p>Your unsaved edits remain above. Copy them before discarding them.</p>
          <Button type="button" disabled={busy} onClick={reload}>
            Discard edits and load latest
          </Button>
        </div>
      )}
      <div className={styles.actions}>
        <Button type="submit" appearance="primary" disabled={busy || conflict}>
          {busy ? "Saving…" : "Save template"}
        </Button>
        <Button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
