import assert from "node:assert/strict";
import { once } from "node:events";
import { after, before, test } from "node:test";
import { createAppServer } from "../server.mjs";
import { parseAiResult } from "../triage.mjs";

const server = createAppServer();
let url;

before(async () => {
  await once(server.listen(0, "127.0.0.1"), "listening");
  url = `http://127.0.0.1:${server.address().port}/api/triage`;
});

after(async () => {
  const closed = once(server, "close");
  server.close();
  await closed;
});

async function post(body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(3_000),
  });
  return { status: response.status, body: await response.json() };
}

for (const [name, body] of [
  ["empty body", ""],
  ["malformed JSON", '{"text":'],
  ["null body", "null"],
  ["array body", '["text"]'],
  ["missing text", "{}"],
  ["non-string text", '{"text":42}'],
  ["empty text", '{"text":""}'],
  ["whitespace-only text", '{"text":"  \\t\\n"}'],
]) {
  test(`rejects ${name} with invalid_input`, async () => {
    assert.deepEqual(await post(body), {
      status: 400,
      body: { status: "invalid_input" },
    });
  });
}

for (const [text, topic] of [
  ["Когда будет доставка?", "delivery"],
  ["Какая цена заказа?", "pricing"],
  ["Добрый день!", "other"],
]) {
  test(`returns a ready draft for ${topic}`, async () => {
    assert.deepEqual(await post(JSON.stringify({ text })), {
      status: 200,
      body: {
        status: "ready",
        topic,
        draft: "Спасибо за обращение. Уточним детали заявки.",
      },
    });
  });
}

for (const marker of ["[timeout]", "[error]", "[bad-json]", "[bad-topic]", "[empty-draft]"]) {
  test(`returns manual_review for ${marker}`, async () => {
    const start = performance.now();
    assert.deepEqual(await post(JSON.stringify({ text: marker })), {
      status: 200,
      body: { status: "manual_review", topic: null, draft: null },
    });
    if (marker === "[timeout]") {
      const elapsed = Math.round(performance.now() - start);
      assert.ok(elapsed < 900, `Timeout response took ${elapsed} ms`);
    }
  });
}

for (const [name, raw] of [
  ["null", "null"],
  ["an array", "[]"],
  ["missing topic", '{"draft":"Draft"}'],
  ["missing draft", '{"topic":"delivery"}'],
  ["non-string draft", '{"topic":"delivery","draft":42}'],
]) {
  test(`rejects a model result with ${name}`, () => {
    assert.throws(() => parseAiResult(raw), { message: "Invalid model result" });
  });
}

test("keeps only the validated model fields", () => {
  assert.deepEqual(
    parseAiResult('{"topic":"delivery","draft":" Draft ","status":"unexpected","extra":true}'),
    { topic: "delivery", draft: " Draft " },
  );
});
