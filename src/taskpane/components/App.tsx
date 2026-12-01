import * as React from "react";
import { useEffect, useState } from "react";
import { Button, Field, makeStyles, Spinner, tokens } from "@fluentui/react-components";
import { ApplicationRuntime } from "../../api/contracts";
import { createApplicationRuntime } from "../../api/runtime";
import { errorMessage } from "../../domain/errors";
import TemplateLibrary from "./TemplateLibrary";

const useStyles = makeStyles({
  root: {
    boxSizing: "border-box",
    maxWidth: "760px",
    minHeight: "100vh",
    padding: "20px 16px",
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyBase,
    margin: "0 auto",
  },
  title: { margin: "0 0 8px", fontSize: "24px", lineHeight: "32px" },
  subtitle: { color: tokens.colorNeutralForeground2, margin: "0 0 20px", lineHeight: "22px" },
  demo: {
    padding: "12px",
    marginBottom: "18px",
    backgroundColor: tokens.colorNeutralBackground3,
    borderRadius: "6px",
    fontSize: "12px",
    lineHeight: "18px",
  },
  select: { minHeight: "34px", width: "100%", padding: "4px", boxSizing: "border-box" },
  error: { color: tokens.colorStatusDangerForeground1, overflowWrap: "anywhere" },
});

export default function App({
  title,
  loadRuntime = createApplicationRuntime,
}: {
  title: string;
  loadRuntime?: () => Promise<ApplicationRuntime>;
}) {
  const styles = useStyles();
  const [runtime, setRuntime] = useState<ApplicationRuntime | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [session, setSession] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    setRuntime(null);
    loadRuntime()
      .then((value) => {
        if (active) setRuntime(value);
      })
      .catch((error) => {
        if (active) setError(errorMessage(error));
      });
    return () => {
      active = false;
    };
  }, [attempt, loadRuntime]);

  useEffect(
    () =>
      runtime?.authentication?.subscribe(() => {
        setAuthMessage("Your sign-in changed. The previous library and draft were cleared.");
        setSession((value) => value + 1);
      }),
    [runtime]
  );

  return (
    <main className={styles.root}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.subtitle}>Find a response. Make it your own.</p>
      {runtime?.authentication && (
        <aside className={styles.demo} aria-label="Microsoft sign-in">
          <p>Connect to your authorised UniMed template libraries.</p>
          <Button
            disabled={authBusy}
            onClick={async () => {
              if (authBusy) return;
              setAuthBusy(true);
              setAuthMessage("");
              try {
                await runtime.authentication.signIn();
                setAuthMessage("Signed in. Retry your action if needed.");
              } catch (error) {
                setAuthMessage(errorMessage(error));
              } finally {
                setAuthBusy(false);
              }
            }}
          >
            {authBusy ? "Signing in…" : "Sign in"}
          </Button>
          {authMessage && <p role="status">{authMessage}</p>}
        </aside>
      )}
      {!runtime && !error && <Spinner size="small" label="Opening template library…" />}
      {error && (
        <div role="alert" className={styles.error}>
          <p>{error}</p>
          <Button onClick={() => setAttempt((value) => value + 1)}>Try again</Button>
        </div>
      )}
      {runtime?.development && (
        <aside className={styles.demo} aria-label="Development demo">
          <strong>Development demo · synthetic data</strong>
          <p>
            Sample teams, people and templates, including the Direct Debit wording. Changes stay in
            this pane and reset when it reloads.
          </p>
          <Field label="Demo persona">
            <select
              className={styles.select}
              aria-label="Demo persona"
              value={runtime.development.selectedPersona}
              onChange={(event) => {
                runtime.development.selectPersona(event.target.value);
                setSession((value) => value + 1);
              }}
            >
              {runtime.development.personas.map((persona) => (
                <option key={persona.id} value={persona.id}>
                  {persona.label}
                </option>
              ))}
            </select>
          </Field>
        </aside>
      )}
      {runtime && <TemplateLibrary key={session} runtime={runtime} />}
    </main>
  );
}
