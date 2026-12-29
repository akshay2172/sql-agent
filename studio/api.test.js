import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";

test("authenticated API uses the shared agent, saves SQL, and scopes sources", async t => {
  const originalFetch = globalThis.fetch;
  const owner = randomUUID(), other = randomUUID(), thread = randomUUID();
  Object.assign(process.env, {
    PORT: "0", STUDIO_HOST: "127.0.0.1", STUDIO_KEY: "01".repeat(32),
    SUPABASE_URL: "https://example.invalid", SUPABASE_PUBLISHABLE_KEY: "test",
    LLM_API_KEY: "test",
  });
  let source, record, calls = 0;
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (url.host === "openrouter.ai") {
      const payload = await req.json();
      requests.push(JSON.parse(payload.messages[1].content));
      const content = ++calls === 1 ? "select sum(cost) from sales" :
        "Assumptions: quantity times price\nQuery: select sum(quantity*price) as total from sales";
      return Response.json({choices:[{message:{content}}]});
    }
    if (url.host !== "example.invalid") throw Error("Unexpected network request");
    const id = req.headers.get("authorization") === "Bearer alice" ? owner : other;
    if (url.pathname === "/auth/v1/user") return Response.json({id});
    if (url.pathname.endsWith("/studio_sources")) {
      if (req.method === "POST") {
        source = await req.json();
        return new Response(null, {status:201});
      }
      if (url.searchParams.get("owner") !== "eq." + source.owner ||
          url.searchParams.get("id") !== "eq." + source.id)
        return Response.json({message:"missing"}, {status:406});
      return Response.json({payload:source.payload});
    }
    if (req.method === "POST") {
      record = {...await req.json(), id:randomUUID()};
      return Response.json(record);
    }
    if (url.searchParams.get("owner") !== "eq." + owner ||
        url.searchParams.get("source_id") !== "eq." + source.id ||
        url.searchParams.get("thread") !== "eq." + thread)
      return Response.json({message:"bad scope"}, {status:400});
    return Response.json(record ? [record] : []);
  });
  const {server} = await import("./server.js");
  t.after(() => server.close());
  if (!server.listening) await once(server, "listening");
  const endpoint = "http://127.0.0.1:" + server.address().port + "/api";
  const post = (body, user = "alice") => originalFetch(endpoint, {
    method:"POST", headers:{"Content-Type":"application/json", ...(user ? {Authorization:"Bearer " + user} : {})},
    body:JSON.stringify(body),
  });
  assert.equal((await post({action:"list"}, "")).status, 401);
  const added = await post({action:"add",kind:"Sample",name:"Sales"});
  assert.equal(added.status, 200);
  const {id} = await added.json();
  assert.equal((await post({action:"load",id},"bob")).status, 400);
  const ask = {action:"ask", id, thread, question:"Revenue?"};
  const response = await (await post(ask)).json();
  assert.equal(response.rows[0].total, 960000);
  assert.equal(record.owner, owner);
  assert.equal(record.assumptions, "quantity times price");
  assert.equal(calls,2);
  assert.equal(requests[1].rejectedSQL, "select sum(cost) from sales");
  assert.equal(JSON.stringify(requests).includes("Laptop"),false);
  const rerun = await post({...ask, sql:"select count(*) as total from sales"});
  assert.equal((await rerun.json()).rows[0].total, 5);
  assert.equal(calls, 2);
});
