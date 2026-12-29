import test from "node:test";
import assert from "node:assert/strict";
import { connect, sample, answerQuestion, ModelError } from "./engine.js";
import { mysqlSource, bigQuerySource } from "../src/datasource/reporting.mjs";

const run = (request, model) => connect(sample, (schema, execute, dialect) =>
  answerQuestion({schema, execute, dialect}, request, model));

test("retries a failed column, respects context and returns assumptions", async () => {
  const history = [{question: "Sales?", statement: "SELECT * FROM sales"}];
  let calls = 0;
  const answer = await run({question: "Total?", assumptions:"use price times quantity", history},
    async (schema, dialect, question, context, instructions, retry) => {
      assert.deepEqual(context, history);
      assert.equal(instructions, "use price times quantity");
      if (++calls === 1) return "select sum(cost) from sales";
      assert.equal(retry.query, "select sum(cost) from sales");
      return "Assumptions: all rows\nQuery:\n```sql\nselect sum(price * quantity) as revenue from sales\n```";
    });
  assert.equal(answer.rows[0].revenue, 960000);
  assert.equal(answer.attempts, 2);
  assert.equal(answer.assumptions, "all rows");
});

test("edited SQL never invokes the model or retries", async () => {
  let calls = 0;
  const model = async () => { calls++; };
  await assert.rejects(run({sql: "delete from sales"}, model));
  await assert.rejects(run({sql: "select * from unknown"}, model));
  assert.equal((await run({sql:"select count(*) as n from sales"}, model)).rows[0].n, 5);
  assert.equal(calls, 0);
});

test("checks each model draft and stops after three failures", async () => {
  let calls = 0;
  await assert.rejects(run({question:"test"}, async () => {
    calls++;
    return "select * from missing";
  }));
  assert.equal(calls, 3);
  await assert.rejects(run({question:"test"}, async () => {throw Error();}), ModelError);
});

test("MySQL uses an approved target, read-only transaction and cleanup", async t => {
  const config = {host:"localhost", port:3306, database:"test", user:"reader",password:"example"};
  const log = [];
  const driver = {createConnection: async () => ({
    query: async sql => {log.push(sql); return [[{name:"sales", field:"amount",type:"int"}]];},
    execute: async sql => {log.push(sql); return [[{amount:1}]];},
    rollback: async () => log.push("rollback"), end: async () => log.push("end")
  })};
  const before = process.env.MYSQL_TARGETS;
  t.after(() => { if (before === undefined) delete process.env.MYSQL_TARGETS; else process.env.MYSQL_TARGETS = before; });
  process.env.MYSQL_TARGETS = "localhost:3306/test/reader";
  await assert.rejects(mysqlSource({...config, database:"other"}, null, driver));
  await mysqlSource(config, async (schema, execute, dialect) => {
    assert.equal(dialect, "MySQL");
    assert.equal(schema[0].name, "sales");
    await execute("select amount from sales");
  }, driver);
  assert.equal(log.at(-4), "START TRANSACTION READ ONLY");
  assert.match(log.at(-3), /LIMIT 201/);
  assert.deepEqual(log.slice(-2), ["rollback","end"]);
});

test("BigQuery binds the approved dataset and limits billing", async t => {
  const before = process.env.BQ_TARGETS;
  t.after(() => { if (before === undefined) delete process.env.BQ_TARGETS; else process.env.BQ_TARGETS = before; });
  const config = {project:"sample-project",dataset:"sales",email:"reader@example.iam.gserviceaccount.com",privateKey:"-----BEGIN PRIVATE KEY-----example"};
  process.env.BQ_TARGETS = [config.project,config.dataset,config.email].join("/");
  class Fake {
    async query(options) {
      assert.equal(options.defaultDataset.datasetId, "sales");
      assert.equal(options.maximumBytesBilled, "100000000");
      return [[{table_name:"products",column_name:"price",data_type:"INT64"}]];
    }
  }
  await assert.rejects(bigQuerySource({...config,dataset:"other"}, null, Fake));
  await bigQuerySource(config, async (schema, execute, dialect) => {
    assert.equal(dialect,"BigQuery");
    assert.equal(schema[0].name,"products");
    await execute("select price from products");
  }, Fake);
});
