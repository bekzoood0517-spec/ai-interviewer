import { FAST_MODEL, type Difficulty, type ModelId } from "@/lib/types";

const AVAILABILITY = new Set([408, 409, 429, 500, 503, 504]);

export class ModelError extends Error {
  readonly code: string;
  readonly availability: boolean;

  constructor(code: string, availability: boolean) {
    super(code);
    this.code = code;
    this.availability = availability;
  }
}

export function reasoningEffort(model: ModelId, difficulty: Difficulty) {
  if (model === FAST_MODEL) {
    if (difficulty === "hard") return "medium";
    return "low";
  }
  if (difficulty === "gentle") return "low";
  if (difficulty === "medium") return "medium";
  return "high";
}

type GenerateInput = {
  model: ModelId;
  system: string;
  user: string;
  temperature: number;
  difficulty: Difficulty;
  schema: Record<string, unknown>;
  sessionId: string;
};

function tighten(schema: Record<string, unknown>): Record<string, unknown> {
  if (schema.type === "object" && schema.properties && typeof schema.properties === "object") {
    const properties = schema.properties as Record<string, Record<string, unknown>>;
    const next: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(properties)) next[key] = tighten(value);
    return {
      ...schema,
      properties: next,
      additionalProperties: false,
      required: Array.isArray(schema.required) ? schema.required : Object.keys(properties),
    };
  }
  if (schema.type === "array" && schema.items && typeof schema.items === "object") {
    return { ...schema, items: tighten(schema.items as Record<string, unknown>) };
  }
  return schema;
}

function messageText(content: unknown) {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
      return "";
    })
    .join("")
    .trim();
}

export async function generateRaw(input: GenerateInput): Promise<unknown> {
  const key = process.env.XAI_API_KEY || process.env.GROK_API_KEY;
  if (!key) throw new ModelError("missing_api_key", false);

  const started = Date.now();
  const payload = {
    model: input.model,
    messages: [
      { role: "system", content: input.system },
      { role: "user", content: input.user },
    ],
    temperature: input.temperature,
    max_tokens: 4096,
    reasoning_effort: reasoningEffort(input.model, input.difficulty),
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "cabinet_turn",
        strict: true,
        schema: tighten(input.schema),
      },
    },
  };

  const post = (body: object) =>
    fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      signal: AbortSignal.timeout(60_000),
      body: JSON.stringify(body),
    });

  let response: Response;
  try {
    response = await post(payload);
    if (response.status === 400) {
      const preview = await response.clone().text();
      if (/reasoning_effort|reasoning effort/i.test(preview)) {
        const { reasoning_effort: _omit, ...withoutEffort } = payload;
        response = await post(withoutEffort);
      }
    }
  } catch {
    console.info(JSON.stringify({ sessionId: input.sessionId, model: input.model, code: "timeout", ms: Date.now() - started }));
    throw new ModelError("timeout", true);
  }

  const body = await response.text();
  if (!response.ok) {
    const availability = AVAILABILITY.has(response.status) || /unavailable|overloaded|model_not_found|not_found/i.test(body);
    const code = availability ? `http_${response.status}` : `bad_request_${response.status}`;
    console.info(JSON.stringify({ sessionId: input.sessionId, model: input.model, code, ms: Date.now() - started }));
    throw new ModelError(code, availability || response.status === 404);
  }

  let parsed: { choices?: Array<{ message?: { content?: unknown } }> };
  try {
    parsed = JSON.parse(body) as typeof parsed;
  } catch {
    console.info(JSON.stringify({ sessionId: input.sessionId, model: input.model, code: "bad_envelope", ms: Date.now() - started }));
    throw new ModelError("bad_envelope", false);
  }

  const text = messageText(parsed.choices?.[0]?.message?.content);
  console.info(JSON.stringify({ sessionId: input.sessionId, model: input.model, code: "ok", ms: Date.now() - started }));
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  try {
    return JSON.parse(fenced ? fenced[1] : text);
  } catch {
    throw new ModelError("bad_json", false);
  }
}

export async function withFallback<T>(input: {
  preferred: ModelId;
  sessionId: string;
  run: (model: ModelId) => Promise<T>;
}): Promise<{ value: T; model: ModelId }> {
  let model = input.preferred;
  let switched = false;
  let hinted = false;
  let lastError = new ModelError("failed", false);

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const value = await input.run(model);
      return { value, model };
    } catch (error) {
      lastError = error instanceof ModelError ? error : new ModelError("failed", false);
      if (lastError.code === "missing_api_key" || lastError.code.startsWith("bad_request")) break;
      if (lastError.availability && model !== FAST_MODEL && !switched) {
        model = FAST_MODEL;
        switched = true;
        hinted = false;
        console.info(JSON.stringify({ sessionId: input.sessionId, model, code: "fallback" }));
        continue;
      }
      if (!lastError.availability && !hinted) {
        hinted = true;
        continue;
      }
      break;
    }
  }

  throw lastError;
}

export function temperatureFor(kind: "interview" | "debrief", difficulty: Difficulty) {
  if (kind === "debrief" || difficulty === "gentle") return 0.4;
  return 0.7;
}
