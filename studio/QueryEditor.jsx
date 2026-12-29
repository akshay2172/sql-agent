import React, { useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { sql, PostgreSQL, MySQL, SQLite, StandardSQL } from "@codemirror/lang-sql";
import { oneDark } from "@codemirror/theme-one-dark";
import { format } from "sql-formatter";
import { Copy, Check, Play, AlignLeft } from "lucide-react";

const dialects = {
  PostgreSQL: [PostgreSQL, "postgresql"],
  MySQL: [MySQL, "mysql"],
  BigQuery: [StandardSQL, "bigquery"],
};
export default function QueryEditor({ statement, kind, run, busy }) {
  const [dialect, language] = dialects[kind] || [SQLite, "sqlite"];
  const pretty = text => format(text, { language, keywordCase: "upper", tabWidth: 2 });
  const [value, setValue] = useState(() => {
    try { return pretty(statement); } catch { return statement; }
  });
  const [status, setStatus] = useState("");
  const extensions = React.useMemo(() => [sql({ dialect })], [dialect]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
      setTimeout(() => setStatus(""), 1800);
    } catch { setStatus("Select the SQL and press Ctrl+C or Cmd+C."); }
  }
  return <div className="query-box">
    <div className="row query-tools">
      <strong>SQL</strong><span className="spacer"/>
      <button onClick={() => {
        try { setValue(pretty(value)); setStatus(""); }
        catch { setStatus("Check SQL syntax before formatting."); }
      }}><AlignLeft/>Format</button>
      <button onClick={copy} disabled={!value.trim()}>
        {status === "Copied" ? <Check/> : <Copy/>}
        {status === "Copied" ? status : "Copy SQL"}
      </button>
    </div>
    <CodeMirror aria-label="SQL editor" value={value} theme={oneDark}
      extensions={extensions} maxHeight="320px" basicSetup={{foldGutter:false}}
      onChange={v => { setValue(v); setStatus(""); }}/>
    <div className="row query-tools">
      <span role="status">{status !== "Copied" && status}</span><span className="spacer"/>
      <button disabled={busy || !value.trim() || value.length > 5000} onClick={() => run(value)}><Play/>Run SQL</button>
    </div>
  </div>;
}
