import { afterEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const env = { WORKER_SECRET: "secret", BLIPBIRD_API_KEY: "server" };
const call = (headers: Record<string, string>) => worker.fetch(new Request("https://worker.test", {
  method: "POST",
  headers,
  body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: {
    name: "get_trending_topics", arguments: {},
  }}),
}), env);

afterEach(() => mock.restoreAll());

for (const [header, host, key] of [
  ["x-twitterapi-key", "api.twitterapi.io", "caller"],
  ["x-blipbird-key", "api.blipbird.com", "caller"],
  ["x-worker-secret", "api.blipbird.com", "server"],
] as const) {
  test(`routes ${header} independently`, async () => {
    const get = mock.method(globalThis, "fetch", async () => Response.json({ trends: [] }));
    const result = await call({ [header]: key === "server" ? "secret" : key });
    assert.equal(result.status, 200);
    assert.equal(get.mock.callCount(), 1);
    const [url, init] = get.mock.calls[0].arguments;
    assert.equal(new URL(String(url)).hostname, host);
    assert.equal(new Headers(init?.headers).get("X-API-Key"), key);
    assert.equal(init?.redirect, "error");
    assert.match(await result.text(), /trends/);
  });
}

test("rejects missing or ambiguous credentials before any fetch", async () => {
  const get = mock.method(globalThis, "fetch", async () => Response.json({}));
  assert.equal((await call({})).status, 401);
  assert.equal((await call({ "x-blipbird-key": "a", "x-twitterapi-key": "b" })).status, 400);
  assert.equal(get.mock.callCount(), 0);
});
