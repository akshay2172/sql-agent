import { fileURLToPath } from "node:url";
import express from "express";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import {
  clean,
  connect,
  answerQuestion,
  ModelError,
  open,
  sample,
  seal,
} from "./engine.js";
const app = express();
const {
  SUPABASE_URL: url,
  SUPABASE_PUBLISHABLE_KEY: publishable,
  STUDIO_KEY,
} = process.env;
const key = Buffer.from(STUDIO_KEY || "", "hex");
const configured = Boolean(url && publishable && key.length === 32);
app.use(express.static(fileURLToPath(new URL("./dist/", import.meta.url))));
app.get("/config", (_, res) =>
  res.json(configured ? { url, publishable } : {}),
);
const budget = new Map();
setInterval(() => budget.clear(), 60000).unref();
app.post("/api", express.json({ limit: "2mb" }), async (req, res) => {
  let error = "Sign in again.";
  try {
    if (!configured) return res.sendStatus(503);
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return res.sendStatus(401);
    const db = createClient(url, publishable, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const {
      data: { user },
    } = await db.auth.getUser(token);
    if (!user) return res.sendStatus(401);
    const owner = user.id;
    budget.set(owner, (budget.get(owner) || 0) + 1);
    if (budget.get(owner) > 40)
      return res
        .status(429)
        .json({ error: "Please wait a minute before trying again." });
    const { action, id, kind, name, value, thread, question, sql } = req.body;
    const sources = () => db.from("studio_sources");
    const answers = () => db.from("studio_answers");
    const run = async (request) => {
      const r = await request;
      if (r.error) throw Error();
      return r.data;
    };
    error = "Could not access your workspace. Check the Supabase migration.";
    if (action === "list")
      return res.json(
        await run(
          sources()
            .select("id,name,kind")
            .order("created_at", { ascending: false }),
        ),
      );
    if (action === "add") {
      error =
        "Check the name, file size and unique headers, or the PostgreSQL target and credentials.";
      const sourceId = randomUUID();
      const remote = ["PostgreSQL", "MySQL", "BigQuery"].includes(kind);
      if (!name?.trim() || name.length > 80 ||
          (!remote && !["Sample", "Excel", "CSV"].includes(kind)) ||
          (remote && (!value || typeof value !== "object" || Array.isArray(value)))) throw Error();
      const data = kind === "Sample" ? sample : remote ? { ...value, driver: kind } : clean(value);
      if (remote) error = "Check the approved target, credentials and database permissions.";
      await connect(data, () => true);
      error = "Could not save the source. Check your Supabase migrations.";
      const payload = seal(data, owner + sourceId, key);
      await run(
        sources().insert({
          id: sourceId,
          owner,
          kind,
          name: name.trim(),
          payload,
        }),
      );
      return res.json({ id: sourceId });
    }
    if (action === "remove") {
      await run(sources().delete().eq("id", id).eq("owner", owner));
      return res.json({});
    }
    if (action === "pin") {
      await run(
        answers().update({ pinned: !!value }).eq("owner", owner).eq("id", id),
      );
      return res.json({});
    }
    const source = await run(
      sources().select("payload").eq("id", id).eq("owner", owner).single(),
    );
    const data = open(source.payload, owner + id, key);
    const history = () =>
      answers()
        .select("*")
        .eq("source_id", id)
        .eq("owner", owner)
        .order("created_at", { ascending: false });
    error = "Cannot open this source. Check connection settings.";
    const start = Date.now();
    const result = await connect(data, async (schema, execute, dialect) => {
      if (action === "load")
        return { schema, history: await run(history().limit(500)) };
      if (
        action !== "ask" ||
        typeof question !== "string" ||
        !question.trim() ||
        question.length > 1000
      )
        throw Error();
      const previous = (await run(history().eq("thread", thread).limit(4)))
        .reverse()
        .map(({ question, statement, assumptions }) => ({ question, statement, assumptions }));
      error = "Could not run this query. Check the schema or simplify your question.";
      const { rows, statement, assumptions, attempts } = await answerQuestion(
        { schema, execute, dialect },
        { question, history: previous, sql, assumptions: req.body.assumptions },
      );
      if (Buffer.byteLength(JSON.stringify(rows)) > 1500000) {
        error = "Result too large. Select fewer columns or aggregate.";
        throw Error();
      }
      error = "Could not save your question.";
      const record = { owner, source_id: id, thread, question, statement, elapsed_ms: Date.now() - start };
      const save = fields => answers().insert(fields).select().single();
      // Older installs can still run until the additive migration is applied.
      const saved = await save({ ...record, assumptions });
      const answer = saved.error?.code === "PGRST204" && saved.error.message?.includes("assumptions")
        ? await run(save(record))
        : await run(saved);
      return { answer, assumptions, attempts, rows: rows.slice(0, 200), limited: rows.length > 200 };
    });
    res.json(result);
  } catch (cause) {
    if (cause instanceof ModelError)
      return res.status(502).json({ error: "Check your OpenRouter key, model and quota." });
    res.status(400).json({ error });
  }
});
export const server = app.listen(
  Number(process.env.PORT || 3000),
  process.env.STUDIO_HOST || "127.0.0.1",
  () => console.log("Studio listening on port", process.env.PORT || 3000),
);
