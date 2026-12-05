import { classify } from "./mock-ai.mjs";

const MODEL_TIMEOUT_MS = 300;
const ALLOWED_TOPICS = ["delivery", "pricing", "other"];

export function parseAiResult(raw) {
  const { topic, draft } = JSON.parse(raw) ?? {};
  const isAllowedTopic = ALLOWED_TOPICS.includes(topic);
  const hasDraft = typeof draft === "string" && draft.trim().length > 0;
  if (!isAllowedTopic || !hasDraft) {
    throw new Error("Invalid model result");
  }
  return { topic, draft };
}

export async function triage(text) {
  try {
    const signal = AbortSignal.timeout(MODEL_TIMEOUT_MS);
    const raw = await classify(text, { signal });
    const result = parseAiResult(raw);
    return { status: "ready", ...result };
  } catch {
    return { status: "manual_review", topic: null, draft: null };
  }
}
