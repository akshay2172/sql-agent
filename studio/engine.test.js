import test from "node:test";
import assert from "node:assert/strict";
import {
  clean,
  connect,
  validate,
  seal,
  open,
  sample,
  rank,
} from "./engine.js";
test("encrypted payload is bound to its owner and source", () => {
  const key = Buffer.alloc(32, 1),
    cipher = seal(sample, "owner:a", key);
  assert.deepEqual(open(cipher, "owner:a", key), sample);
  assert.throws(() => open(cipher, "owner:b", key));
});
test("only supported queries and known tables", () => {
  for (const sql of [
    "delete from sales",
    "select * from unknown",
    "select * from sales;select * from sales",
  ])
    assert.throws(() => validate(sql, ["sales"], true));
});
test("sample revenue", async () =>
  connect(sample, (_, run) =>
    assert.equal(
      run(
        validate(
          "select sum(quantity*price) as revenue from sales",
          ["sales"],
          true,
        ),
      )[0].revenue,
      960000,
    ),
  ));
test("file headers", () => {
  assert.equal(clean([["Net Sales"], [2]])[0][0], "net_sales");
  assert.throws(() =>
    clean([
      ["A", "a"],
      [2, 3],
    ]),
  );
});
test("retrieve relevant tables", () =>
  assert.equal(
    rank(
      [
        { name: "users", cols: [] },
        { name: "orders", cols: ["amount"] },
      ],
      "total amount",
    )[0].name,
    "orders",
  ));
