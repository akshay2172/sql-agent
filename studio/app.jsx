import React, { useState as state, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import {
  ArrowUp,
  Database,
  Plus,
  LayoutDashboard,
  History,
  LogOut,
  Table2,
  ChartColumn,
  Pin,
  Download,
  X,
  ArrowRight,
  FileSpreadsheet,
  Trash2,
  Layers,
  MessageSquare,
  ChevronRight,
} from "lucide-react";
import Papa from "papaparse";
import "./style.css";
const QueryEditor = React.lazy(() => import("./QueryEditor.jsx"));
class PanelBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function BasicEditor({ statement, busy, run }) {
  const [value, update] = state(statement);
  const [message, feedback] = state("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      feedback("Copied");
    } catch { feedback("Select the text and copy it manually."); }
  }
  return <section>
    <p>Using the basic SQL editor. Refresh to retry syntax highlighting.</p>
    <textarea aria-label="SQL editor" value={value} maxLength={5000}
      onChange={e => { update(e.target.value); feedback(""); }} />
    <div className="row">
      <button onClick={copy}>Copy SQL</button>
      <button disabled={busy || !value.trim()} onClick={() => run(value)}>Run SQL</button>
      <span role="status">{message}</span>
    </div>
  </section>;
}

function SqlPanel(props) {
  return <PanelBoundary fallback={<BasicEditor {...props}/>}>
    <React.Suspense fallback={<pre>{props.statement}</pre>}>
      <QueryEditor {...props}/>
    </React.Suspense>
  </PanelBoundary>;
}

const brand = (
  <div className="brand">
    <img src="/mark.svg" />
    SQL Agent
  </div>
);
const root = createRoot(document.getElementById("root"));
let auth;
fetch("/config")
  .then((r) => r.json())
  .then((c) => {
    if (c.url) auth = createClient(c.url, c.publishable).auth;
    root.render(<App />);
  })
  .catch(() => root.render(<p>Check the Studio server configuration.</p>));
function App() {
  const [session, set] = state(null),
    [msg, notice] = state(""),
    [join, toggle] = state(false);
  useEffect(() => {
    const listener = auth?.onAuthStateChange((_, s) => set(s));
    return () => listener?.data.subscription.unsubscribe();
  }, []);
  if (session) return <Workspace key={session.user.id} session={session} />;
  async function login(e) {
    e.preventDefault();
    notice("Connecting…");
    const credentials = Object.fromEntries(new FormData(e.target));
    const { error, data } = await (join
      ? auth.signUp(credentials)
      : auth.signInWithPassword(credentials));
    notice(
      error?.message ||
        (!data.session ? "Check your inbox to confirm your email." : ""),
    );
  }
  return (
    <div className="welcome">
      <section>
        {brand}
        <div>
          <small>ANALYTICS STUDIO</small>
          <h1>
            Ask a question.
            <br />
            See the numbers.
          </h1>
          <p>
            Explore your data in plain English, inspect the SQL and save the
            results you care about.
          </p>
        </div>
        <div className="art">
          {[
            22, 41, 30, 51, 72, 48, 64, 97, 76, 92, 120, 103, 139, 165, 136,
            180,
          ].map((h, i) => (
            <i key={i} style={{ height: h }} />
          ))}
        </div>
      </section>
      <main>
        <form onSubmit={login}>
          <h2>
            {!auth
              ? "Set up Studio"
              : join
                ? "Create your account"
                : "Welcome back"}
          </h2>
          {!auth ? (
            <p>
              Configure Supabase and STUDIO_KEY in studio/.env, apply the
              migration and restart the server. See studio/README.md.
            </p>
          ) : (
            <>
              <label>
                Email
                <input
                  required
                  type="email"
                  name="email"
                  placeholder="you@company.com"
                />
              </label>
              <label>
                Password
                <input required type="password" name="password" minLength={6} />
              </label>
              <button className="primary">
                {join ? "Create account" : "Sign in"}
                <ArrowRight />
              </button>
              <button
                type="button"
                onClick={() => {
                  toggle(!join);
                  notice("");
                }}
              >
                {join ? "Already registered? Sign in" : "Create an account"}
              </button>
            </>
          )}
          <p role="status">{msg}</p>
        </form>
      </main>
    </div>
  );
}
async function upload(file) {
  if (!file || file.size > 2000000)
    throw Error("Choose a CSV or XLSX file under 2 MB.");
  if (file.name.toLowerCase().endsWith(".csv")) {
    const result = Papa.parse(await file.text(), {
      skipEmptyLines: "greedy",
      dynamicTyping: true,
    });
    if (result.errors.length) throw Error("Check CSV delimiters and quotes.");
    return {
      kind: "CSV",
      value: result.data.map((row) =>
        row.map((x) => (typeof x === "boolean" ? String(x) : x)),
      ),
    };
  }
  const Excel = (await import("exceljs")).default;
  const book = await new Excel.Workbook().xlsx.load(await file.arrayBuffer());
  const value = [];
  book.worksheets[0].eachRow((row) =>
    value.push(
      Array.from(row.values.slice(1), (x) =>
        x instanceof Date
          ? x.toISOString().slice(0, 10)
          : x == null
            ? null
            : typeof x === "number"
              ? x
              : String(x.result ?? x.text ?? x),
      ),
    ),
  );
  return { kind: "Excel", value };
}
function Workspace({ session }) {
  const [sources, list] = state([]),
    [id, select] = state(""),
    [history, save] = state([]),
    [schema, describe] = state([]),
    [result, show] = state(null),
    [thread, change] = state(crypto.randomUUID()),
    [question, ask] = state(""),
    [mode, view] = state("Explore"),
    [busy, wait] = state(false),
    [error, notice] = state(""),
    [modal, open] = state(""),
    [kind, choose] = state("Sample"),
    [assumptions, revise] = state(""),
    [turns, setTurns] = state([]),
    [pending, setPending] = state(null);
  const latest = React.useRef(null);
  useEffect(() => {
    if (pending || result) latest.current?.scrollIntoView({block:"start"});
  }, [pending, result]);
  const source = sources.find((s) => s.id === id);
  async function api(action, params = {}) {
    const r = await fetch("/api", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + session.access_token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action, id, ...params }),
    });
    const data = await r
      .json()
      .catch(() => ({
        error: "Request failed. Check your session or file size.",
      }));
    if (!r.ok) throw Error(data.error);
    return data;
  }
  async function work(fn) {
    if (busy) return;
    wait(true);
    notice("");
    try {
      await fn();
    } catch (e) {
      notice(e.message);
    } finally {
      wait(false);
    }
  }
  function reset() {
    show(null);
    ask("");
    setTurns([]);
    revise("");
    change(crypto.randomUUID());
    view("Explore");
  }
  async function load(next) {
    reset();
    select(next);
    save([]);
    describe([]);
    if (next) {
      const d = await api("load", { id: next });
      save(d.history);
      describe(d.schema);
    }
  }
  async function refresh(next) {
    const all = await api("list");
    list(all);
    await load(next || all[0]?.id || "");
  }
  useEffect(() => {
    work(() => refresh());
  }, []);
  async function add(e) {
    e.preventDefault();
    const { name, file, ...config } = Object.fromEntries(
      new FormData(e.target),
    );
    await work(async () => {
      let params = { kind, name: name || "Sample sales" };
      if (kind === "File") Object.assign(params, await upload(file));
      if (kind === "PostgreSQL" || kind === "MySQL")
        params.value = { ...config, port: Number(config.port) };
      if (kind === "BigQuery") {
        const { credentials, dataset } = config;
        let account;
        try { account = JSON.parse(credentials); }
        catch { throw Error("Enter valid service account JSON."); }
        params.value = { dataset, project: account.project_id, email: account.client_email, privateKey: account.private_key };
      }
      const item = await api("add", params);
      open("");
      await refresh(item.id);
    });
  }
  function run(q = question, statement = "", t = thread, context = assumptions) {
    work(async () => {
      view("Explore");
      setPending({q, manual: !!statement});
      try {
      const d = await api("ask", { question: q, sql: statement, thread: t, assumptions: context });
      if (!d?.answer?.id || typeof d.answer.statement !== "string" || !Array.isArray(d.rows))
        throw Error("Incomplete query response. Please try again.");
      change(t);
      revise(d.assumptions || "");
      show(d);
      save((h) => [d.answer, ...h]);
      setTurns(old => [...(thread === t ? old : []), d]);
      ask("");
      } finally { setPending(null); }
    });
  }
  function pin(a) {
    work(async () => {
      await api("pin", { id: a.id, value: !a.pinned });
      save((h) =>
        h.map((x) => (x.id === a.id ? { ...x, pinned: !a.pinned } : x)),
      );
    });
  }
  const cards = history.filter((a) => mode === "History" || a.pinned);
  const suggestions =
    source?.kind === "Sample"
      ? [
          "Show revenue by product",
          "How many units were sold?",
          "Compare monthly revenue",
        ]
      : ["Count the rows in the first table", "Show the first 10 records"];
  return (
    <div className="shell">
      <aside>
        {brand}
        <button className="new" onClick={reset} disabled={busy}>
          <Plus />
          New conversation
        </button>
        {[
          ["Explore", MessageSquare],
          ["History", History],
          ["Dashboard", LayoutDashboard],
        ].map(([m, I]) => (
          <button
            key={m}
            className={mode === m ? "active" : ""}
            onClick={() => view(m)}
          >
            <I />
            {m}
          </button>
        ))}
        <small>DATA SOURCES</small>
        {sources.map((s) => (
          <button
            key={s.id}
            className={s.id === id ? "active" : ""}
            disabled={busy}
            onClick={() => work(() => load(s.id))}
          >
            <Database />
            {s.name}
          </button>
        ))}
        <button
          onClick={() => {
            notice("");
            open("Add data");
          }}
          disabled={busy}
        >
          <Plus />
          Add data
        </button>
        <footer>
          <span>{session.user.email}</span>
          <button
            aria-label="Sign out"
            onClick={() => auth.signOut({ scope: "local" })}
          >
            <LogOut />
          </button>
        </footer>
      </aside>
      <main>
        <header>
          <b>{mode}</b>
          <ChevronRight />
          {source?.name || "Workspace"}
          <div className="spacer" />
          {source && (
            <>
              <button onClick={() => open("Schema")}>
                <Layers />
                Schema
              </button>
              <button
                aria-label="Remove source"
                disabled={busy}
                onClick={() => {
                  if (confirm("Delete this source and its saved queries?"))
                    work(async () => {
                      await api("remove");
                      await refresh();
                    });
                }}
              >
                <Trash2 />
              </button>
            </>
          )}
        </header>
        <article>
          {!modal && error && (!source || mode !== "Explore") && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {!source ? (
            <div className="empty">
              <img src="/mark.svg" />
              <h1>Bring your data to Studio</h1>
              <p>
                Start with sample sales, import a spreadsheet or connect
                PostgreSQL, MySQL or BigQuery.
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => open("Add data")}
              >
                <Plus />
                Add data
              </button>
            </div>
          ) : mode !== "Explore" ? (
            <>
              <h1>{mode}</h1>
              <p>
                {mode === "Dashboard"
                  ? "Pinned questions · Run to refresh results"
                  : "Saved questions · Run to resume a conversation"}
              </p>
              {!cards.length && <p>No saved questions here yet.</p>}
              <div className="grid">
                {cards.map((a) => (
                  <section key={a.id}>
                    <small>{new Date(a.created_at).toLocaleDateString()}</small>
                    <h3>{a.question}</h3>
                    {a.assumptions && <p>{a.assumptions}</p>}
                    <code>{a.statement}</code>
                    <div className="row">
                      <button
                        disabled={busy}
                        onClick={() => run(a.question, a.statement, a.thread, a.assumptions || "")}
                      >
                        Run <ArrowRight />
                      </button>
                      <button disabled={busy} onClick={() => pin(a)}>
                        {a.pinned ? "Unpin" : "Pin"}
                      </button>
                    </div>
                  </section>
                ))}
              </div>
            </>
          ) : (
            <>
              {!result && !pending && (
                <div className="empty">
                  <img src="/mark.svg" />
                  <h1>What would you like to explore?</h1>
                  <p>
                    {source.name} · {schema.length}{" "}
                    {schema.length === 1 ? "table" : "tables"}
                  </p>
                </div>
              )}
              {turns.map((turn, i) => {
                const result = turn;
                const current = i === turns.length - 1;
                return <div className="turn" key={turn.answer.id} ref={current && !pending ? latest : null}>
                  <div className="bubble">{turn.answer.question}</div>
                  <div className="agent-name"><img alt="" src="/mark.svg"/> SQL Agent</div>
                  <SqlPanel statement={turn.answer.statement} kind={source.kind} busy={busy}
                      run={text => run(turn.answer.question, text, thread, turn.assumptions || "")}/>
                  {result.attempts > 1 && (
                    <p role="status">SQL corrected after {result.attempts - 1} failed {result.attempts === 2 ? "attempt" : "attempts"}.</p>
                  )}
                  <PanelBoundary fallback={<p role="alert">Unable to display these rows. The SQL is still available above.</p>}>
                  <Result
                    key={result.answer.id}
                    result={result}
                    pin={() =>
                      pin(history.find((x) => x.id === result.answer.id) || result.answer)
                    }
                    pinned={
                      history.find((x) => x.id === result.answer.id)?.pinned
                    }
                  />
                  </PanelBoundary>
                  {current && <details open={false} key={result.answer.id + "-context"}>
                    <summary>Review assumptions</summary>
                    <textarea
                      aria-label="Assumptions for this conversation"
                      className="assumptions"
                      placeholder="For example, revenue is quantity times price."
                      maxLength={1000}
                      disabled={busy}
                      value={assumptions}
                      onChange={e => revise(e.target.value)}
                    />
                    <button disabled={busy} onClick={() => run(result.answer.question)}>
                      Regenerate SQL
                    </button>
                  </details>}
                </div>;
              })}
              {pending && <div className="turn" ref={latest}>
                <div className="bubble">{pending.q}</div>
                <div role="status" className="agent-name thinking"><img alt="" src="/mark.svg"/>
                  SQL Agent · {pending.manual ? "Running SQL" : "Working"}<span>•••</span>
                </div>
              </div>}
              {error && !modal && <p role="alert" className="error">{error}</p>}
              <form
                className="composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  run();
                }}
              >
                <input
                  maxLength={1000}
                  aria-label="Ask about your data"
                  disabled={busy}
                  value={pending ? "" : question}
                  onChange={(e) => ask(e.target.value)}
                  placeholder={
                    result ? "Ask a follow-up…" : "Ask about your data…"
                  }
                />
                <button
                  aria-label="Send question"
                  className="primary"
                  disabled={busy || !question.trim()}
                >
                  <ArrowUp />
                </button>
              </form>
              {!result && !pending && (
                <div className="suggest">
                  {suggestions.map((q) => (
                    <button key={q} disabled={busy} onClick={() => ask(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              )}
              <p className="hint">
                Questions, assumptions, recent SQL and schema go to OpenRouter. Review
                generated SQL before relying on the results.
              </p>
            </>
          )}
          {busy && !pending && <p role="status">Working…</p>}
        </article>
      </main>
      {modal && (
        <dialog className="overlay" aria-label={modal}
          ref={el => { if (el && !el.open) el.showModal(); }}
          onCancel={() => { open(""); notice(""); }}>
          <form className="dialog" onSubmit={add}>
            <div className="row">
              <h2>{modal}</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  open("");
                  notice("");
                }}
              >
                <X />
              </button>
            </div>
            {modal === "Schema" ? (
              schema.map((t) => (
                <details key={t.name} open>
                  <summary>{t.name}</summary>
                  {t.cols.map((c) => (
                    <code key={c}>{c}</code>
                  ))}
                </details>
              ))
            ) : (
              <>
                <div className="row source-types">
                  {["Sample", "File", "PostgreSQL", "MySQL", "BigQuery"].map((k) => (
                    <button
                      className={kind === k ? "primary" : ""}
                      type="button"
                      key={k}
                      onClick={() => choose(k)}
                    >
                      {k === "File" && <FileSpreadsheet />}
                      {k}
                    </button>
                  ))}
                </div>
                {kind === "Sample" ? (
                  <p>
                    Five sales records with products, quantities, prices and
                    dates.
                  </p>
                ) : (
                  <label>
                    Source name
                    <input required name="name" maxLength={80} />
                  </label>
                )}
                {kind === "File" && (
                  <label>
                    CSV or XLSX · First sheet, up to 5,000 rows
                    <input
                      required
                      type="file"
                      name="file"
                      accept=".csv,.xlsx"
                    />
                  </label>
                )}
                {kind === "BigQuery" && (
                  <>
                    <p>Use an approved dataset and a dedicated reporting service account. Google may bill queries.</p>
                    <label>Dataset ID<input required name="dataset" /></label>
                    <label>Service account JSON<input type="password" autoComplete="off" required name="credentials" /></label>
                  </>
                )}
                {["PostgreSQL", "MySQL"].includes(kind) && (
                  <>
                    <p>Use an approved server and a read-only account.</p>
                    {["host", "port", "database", "user", "password"].map(
                      (n, i) => (
                        <label key={kind + n}>
                          {n}
                          <input
                            required
                            name={n}
                            type={
                              i === 4 ? "password" : i === 1 ? "number" : "text"
                            }
                            defaultValue={
                              ["127.0.0.1", kind === "MySQL" ? "3306" : "5432", "salesdb", "analyst", ""][i]
                            }
                          />
                        </label>
                      ),
                    )}
                  </>
                )}
                <p>
                  Studio encrypts the source in Supabase. Removing it deletes
                  its saved queries.
                </p>
                {error && <p className="error">{error}</p>}
                <button className="primary" disabled={busy}>
                  {busy
                    ? "Checking…"
                    : ["PostgreSQL", "MySQL", "BigQuery"].includes(kind)
                      ? "Test and save"
                      : "Add source"}
                  <ArrowRight />
                </button>
              </>
            )}
          </form>
        </dialog>
      )}
    </div>
  );
}
function Result({ result, pin, pinned }) {
  const { rows, answer, limited } = result,
    cols = Object.keys(rows[0] || {});
  const [label, metric] = cols,
    chart =
      rows.length > 1 &&
      rows.length <= 30 &&
      cols.length === 2 &&
      rows.every(
        (r) =>
          r[metric] != null &&
          Number.isFinite(Number(r[metric])) &&
          Number(r[metric]) >= 0,
      );
  const [bars, toggle] = state(chart);
  function download() {
    const url = URL.createObjectURL(
      new Blob([Papa.unparse(rows, { escapeFormulae: true })], {
        type: "text/csv",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "report.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section>
      <div className="row">
        <small>
          {rows.length}
          {limited ? "+" : ""} ROWS · {answer.elapsed_ms} MS
        </small>
        <div className="spacer" />
        {chart && (
          <button onClick={() => toggle(!bars)}>
            {bars ? <Table2 /> : <ChartColumn />}
            {bars ? "Table" : "Chart"}
          </button>
        )}
        <button onClick={pin}>
          <Pin />
          {pinned ? "Unpin" : "Pin"}
        </button>
        <button
          aria-label="Export CSV"
          disabled={!rows.length}
          onClick={download}
        >
          <Download />
        </button>
      </div>
      {bars ? (
        <>
          <h3>{metric}</h3>
          {rows.map((r, i) => (
            <div className="bar" key={i}>
              <span>{String(r[label])}</span>
              <div>
                <i
                  style={{
                    width:
                      (100 * Number(r[metric])) /
                        (Math.max(...rows.map((x) => Number(x[metric]))) || 1) +
                      "%",
                  }}
                />
              </div>
              <b>{Number(r[metric]).toLocaleString()}</b>
            </div>
          ))}
        </>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {cols.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {cols.map((c) => (
                    <td key={c}>{String(r[c] ?? "—")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {limited && <p>Showing and exporting the first 200 rows.</p>}
    </section>
  );
}
