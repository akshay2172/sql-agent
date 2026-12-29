import { sample, connect, validate, generate } from "./engine.js";
if (!process.env.LLM_API_KEY) throw Error("Configure LLM_API_KEY first");
const cases = [
  ["Total revenue (sum of quantity times price)", 960000],
  ["Units sold", 38],
  ["Phone revenue (quantity times price)", 440000],
  ["Distinct product count", 3],
  ["Count records in March 2026", 1],
];
await connect(sample, async (schema, run, dialect) => {
  let passed = 0;
  for (const [question, expected] of cases) {
    const start = Date.now();
    try {
      const sql = validate(
        await generate(schema, dialect, question),
        ["sales"],
        true,
      );
      const rows = run(sql);
      const ok =
        rows.length === 1 &&
        Object.keys(rows[0]).length === 1 &&
        Number(Object.values(rows[0])[0]) === expected;
      if (ok) passed++;
      console.log({ question, sql, ok, ms: Date.now() - start });
    } catch {
      console.log({ question, error: true });
    }
  }
  console.log(passed + "/" + cases.length + " matched");
});
