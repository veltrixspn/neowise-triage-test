import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { triage } from "./triage.mjs";

const html = await readFile(new URL("./index.html", import.meta.url));

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readText(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const text = body?.text;
    const hasText = typeof text === "string" && text.trim().length > 0;
    if (!hasText) {
      return null;
    }
    return text;
  } catch {
    return null;
  }
}

async function handleTriage(request, response) {
  const text = await readText(request);
  if (text === null) {
    return json(response, 400, { status: "invalid_input" });
  }
  const result = await triage(text);
  return json(response, 200, result);
}

export function createAppServer() {
  return createServer(async (request, response) => {
    const { method, url } = request;
    const isHomePage = method === "GET" && url === "/";
    if (isHomePage) {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }
    const isTriageRequest = method === "POST" && url === "/api/triage";
    if (!isTriageRequest) {
      return json(response, 404, { status: "not_found" });
    }
    try {
      await handleTriage(request, response);
    } catch {
      json(response, 500, { status: "server_error" });
    }
  });
}

const entryPath = process.argv[1];
const isMainModule = Boolean(entryPath) && import.meta.url === pathToFileURL(entryPath).href;
if (isMainModule) {
  const port = Number(process.env.PORT || 3000);
  createAppServer().listen(port, "127.0.0.1");
}
