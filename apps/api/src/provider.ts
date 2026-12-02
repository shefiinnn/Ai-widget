import { sql } from "drizzle-orm";
import { db } from "../../../packages/db";
import { definitions } from "./tools";
import { createReplyTextFilter } from "./reply-text";

export type ToolRequest = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};
export type ModelMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolRequest[];
  tool_call_id?: string;
};
export interface ShoppingModel {
  complete(
    messages: ModelMessage[],
    withTools: boolean,
    onText?: (delta: string) => void,
  ): Promise<ModelMessage>;
}
const openRouterModel =
  process.env.OPENROUTER_MODEL || "google/gemma-4-31b-it:free";
const groqModel = process.env.GROQ_MODEL || "qwen/qwen3.8-27b";
export const providerMode = process.env.AI_PROVIDER || "groq";
if (!["groq", "openrouter", "simulator", "catalogue"].includes(providerMode))
  throw Error("Unsupported AI_PROVIDER");
if (
  providerMode === "openrouter" &&
  !/^[a-z0-9.-]+\/[a-z0-9._-]+:free$/i.test(openRouterModel)
)
  throw Error("OpenRouter requires an explicit :free model ID");
if (providerMode === "groq" && groqModel !== "qwen/qwen3.8-27b")
  throw Error("Groq model outside verified free allowlist");

const isRouter = providerMode === "openrouter";
const model = isRouter ? openRouterModel : groqModel;
const key = isRouter
  ? process.env.OPENROUTER_API_KEY
  : process.env.GROQ_API_KEY;
export const liveMode = providerMode === "groq" ? "groq" : "openrouter";
export const configured = Boolean(key);
let resumeAt = 0;
let verifiedUntil = 0;
let verification: Promise<void> | undefined;
type ListedModel = {
  id: string;
  pricing: Record<string, string>;
  supported_parameters: string[];
};
async function verifyFreeRoute() {
  if (!isRouter || Date.now() < verifiedUntil) return;
  if (!verification)
    verification = (async () => {
      const response = await fetch("https://openrouter.ai/api/v1/models", {
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw Error("Free-model catalogue unavailable");
      const catalogue = (await response.json()) as { data: ListedModel[] };
      const found = catalogue.data.find((entry) => entry.id === model);
      if (
        !found ||
        !found.supported_parameters.includes("tools") ||
        Number(found.pricing.prompt) !== 0 ||
        Number(found.pricing.completion) !== 0 ||
        Object.values(found.pricing).some(
          (price) => price != null && Number(price) !== 0,
        )
      )
        throw Error("Free route unavailable");
      verifiedUntil = Date.now() + 300000;
    })().finally(() => {
      verification = undefined;
    });
  return verification;
}
async function reserve(tokens: number) {
  const now = Date.now();
  const windows = isRouter
    ? [
        { key: "day", ms: 86400000, requests: 50, limit: 2000000 },
        { key: "minute", ms: 60000, requests: 20, limit: 200000 },
      ]
    : [
        { key: "day", ms: 86400000, requests: 1000, limit: 200000 },
        { key: "minute", ms: 60000, requests: 30, limit: 8000 },
      ];
  await db.transaction(async (tx) => {
    for (const w of windows) {
      const bucket = providerMode + "-" + w.key + Math.floor(now / w.ms);
      if (tokens > w.limit) throw Error("Prompt exceeds budget");
      const result = await tx.execute(
        sql`insert into quotas(bucket,calls,tokens) values(${bucket},1,${tokens}) on conflict(bucket) do update set calls=quotas.calls+1,tokens=quotas.tokens+excluded.tokens where quotas.calls<${w.requests} and quotas.tokens+excluded.tokens<=${w.limit} returning calls`,
      );
      if (!result.rowCount) throw Error("Free-tier budget exhausted");
    }
  });
}
async function streamedText(
  response: Response,
  onText: (delta: string) => void,
) {
  if (!response.body) throw Error("Empty model response");
  const filter = createReplyTextFilter();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "",
    content = "",
    finished = false;
  try {
    while (!finished) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      let next;
      while ((next = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, next).trim();
        buffer = buffer.slice(next + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") {
          finished = true;
          break;
        }
        const chunk = JSON.parse(data);
        if (chunk.error || chunk.choices?.[0]?.finish_reason === "error")
          throw Error("Provider interrupted");
        const text = chunk.choices?.[0]?.delta?.content;
        if (typeof text === "string") {
          const visible = filter(text);
          content += visible;
          if (visible) onText(visible);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
  if (!finished) throw Error("Incomplete provider stream");
  const tail = filter("", true);
  content += tail;
  if (tail) onText(tail);
  return { role: "assistant" as const, content };
}
export const shoppingModel: ShoppingModel = {
  async complete(messages, withTools, onText) {
    if (!key || Date.now() < resumeAt) throw Error("AI currently unavailable");
    await verifyFreeRoute();
    const body = {
      model,
      messages,
      ...(isRouter
        ? {
            max_tokens: 400,
            provider: {
              require_parameters: true,
              max_price: { prompt: 0, completion: 0, request: 0 },
            },
          }
        : { max_completion_tokens: 400 }),
      ...(withTools ? { tools: definitions } : {}),
      stream: !!onText,
    };
    // The JSON payload contains multiple bytes per token in ordinary shopping
    // prompts. Reserve a padded estimate and the full completion allowance.
    // Groq still enforces the account's actual token quota and returns 429.
    const inputBytes = Buffer.byteLength(JSON.stringify(body));
    await reserve(Math.ceil(inputBytes / 2) + 400);
    const url = isRouter
      ? "https://openrouter.ai/api/v1/chat/completions"
      : "https://api.groq.com/openai/v1/chat/completions";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 429)
      resumeAt =
        Date.now() + 1000 * (Number(response.headers.get("retry-after")) || 60);
    if (!response.ok) throw Error("Provider unavailable");
    return onText
      ? streamedText(response, onText)
      : (await response.json()).choices[0].message;
  },
};
