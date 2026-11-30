import * as React from "react";
import { useMemo } from "react";
import { makeStyles, tokens } from "@fluentui/react-components";
import { sanitizeHtml } from "../../domain/content";
import { errorMessage } from "../../domain/errors";

const useStyles = makeStyles({
  body: {
    lineHeight: "1.6",
    overflowWrap: "anywhere",
    fontSize: "14px",
    "& p": { margin: "0 0 14px" },
    "& table": {
      borderCollapse: "collapse",
      maxWidth: "100%",
      tableLayout: "fixed",
      width: "100%",
    },
    "& td, & th": {
      border: `1px solid ${tokens.colorNeutralStroke2}`,
      padding: "4px",
      overflowWrap: "anywhere",
    },
    "& a": { color: tokens.colorBrandForegroundLink },
  },
});

export default function SafePreview({ html }: { html: string }) {
  const styles = useStyles();
  const safe = useMemo(() => {
    try {
      return { html: sanitizeHtml(html), error: "" };
    } catch (error) {
      return { html: "", error: errorMessage(error) };
    }
  }, [html]);
  if (safe.error) return <p role="alert">{safe.error}</p>;
  return (
    <div
      className={styles.body}
      data-testid="template-preview"
      dangerouslySetInnerHTML={{ __html: safe.html }}
    />
  );
}
