import * as React from "react";
import { useRef, useState } from "react";
import { Button, makeStyles, tokens } from "@fluentui/react-components";
import { directDebitTemplate } from "../templates";
import { insertTemplate } from "../taskpane";

interface AppProps {
  title: string;
}

const useStyles = makeStyles({
  root: {
    boxSizing: "border-box",
    minHeight: "100vh",
    padding: "24px 20px",
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorNeutralBackground2,
    fontFamily: tokens.fontFamilyBase,
  },
  title: {
    margin: "0 0 12px",
    fontSize: "24px",
    lineHeight: "32px",
  },
  instructions: {
    margin: "0 0 20px",
    lineHeight: "22px",
    color: tokens.colorNeutralForeground2,
  },
  template: {
    padding: "16px",
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    marginBottom: "20px",
  },
  templateName: {
    margin: "0 0 16px",
    fontSize: "18px",
    lineHeight: "26px",
  },
  preview: {
    fontSize: "14px",
    lineHeight: "22px",
    overflowWrap: "break-word",
    "& p": { margin: "0 0 16px" },
    "& p:last-child": { marginBottom: "0" },
  },
  button: { width: "100%" },
  status: {
    margin: "16px 0 0",
    lineHeight: "22px",
    overflowWrap: "break-word",
  },
  success: { color: tokens.colorStatusSuccessForeground1 },
  error: { color: tokens.colorStatusDangerForeground1 },
});

const App: React.FC<AppProps> = ({ title }) => {
  const styles = useStyles();
  const inserting = useRef(false);
  const [isInserting, setIsInserting] = useState(false);
  const [status, setStatus] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const handleInsert = async () => {
    if (inserting.current) return;
    inserting.current = true;
    setIsInserting(true);
    setStatus(null);

    try {
      await insertTemplate();
      setStatus({
        kind: "success",
        message: "Template inserted. Review your reply before sending.",
      });
    } catch (error) {
      setStatus({
        kind: "error",
        message:
          error instanceof Error
            ? error.message
            : "Could not insert the template. Please try again.",
      });
    } finally {
      inserting.current = false;
      setIsInserting(false);
    }
  };

  return (
    <main className={styles.root}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.instructions}>
        Open a reply and place the cursor where you want the template. Selected text will be
        replaced. If Outlook has no active body cursor, the template is inserted at the top.
      </p>
      <article className={styles.template} aria-labelledby="template-name">
        <h2 id="template-name" className={styles.templateName}>
          {directDebitTemplate.name}
        </h2>
        {/* Only the bundled, hardcoded template is rendered as HTML. */}
        <div
          className={styles.preview}
          dangerouslySetInnerHTML={{ __html: directDebitTemplate.html }}
        />
      </article>
      <Button
        className={styles.button}
        appearance="primary"
        size="large"
        disabled={isInserting}
        aria-busy={isInserting}
        onClick={handleInsert}
      >
        {isInserting ? "Inserting…" : "Insert Template"}
      </Button>
      {status && (
        <p
          className={`${styles.status} ${status.kind === "error" ? styles.error : styles.success}`}
          role={status.kind === "error" ? "alert" : "status"}
        >
          {status.message}
        </p>
      )}
    </main>
  );
};

export default App;
