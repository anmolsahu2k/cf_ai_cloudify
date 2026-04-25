import type { Env } from '../types';

export type LlmRequest = {
  system: string;
  user: string;
};

export type LlmCallOpts = {
  maxTokens?: number;
};

const PRIMARY_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast' as keyof AiModels;
const FALLBACK_MODEL = '@cf/meta/llama-3.1-8b-instruct' as keyof AiModels;
const CLAUDE_MODEL = 'claude-haiku-4-5-20251001';

export async function llm(env: Env, req: LlmRequest, opts: LlmCallOpts = {}): Promise<string> {
  if (env.CLAUDE_API_KEY) {
    return callClaude(env.CLAUDE_API_KEY, req, opts);
  }
  return callWorkersAI(env.AI, req, opts);
}

async function callWorkersAI(ai: Ai, req: LlmRequest, opts: LlmCallOpts): Promise<string> {
  const messages = [
    { role: 'system' as const, content: req.system },
    { role: 'user' as const, content: req.user },
  ];
  const params = { messages, max_tokens: opts.maxTokens ?? 2048 };
  try {
    const res = await ai.run(PRIMARY_MODEL, params);
    return extractText(res);
  } catch (err) {
    const res = await ai.run(FALLBACK_MODEL, params);
    try {
      return extractText(res);
    } catch (innerErr) {
      throw new Error(
        `both Workers AI models failed: primary=${(err as Error).message}; fallback=${(innerErr as Error).message}`
      );
    }
  }
}

function extractText(result: unknown): string {
  if (typeof result === 'string') return result;
  if (!result || typeof result !== 'object') {
    throw new Error(`Workers AI returned non-object: ${typeof result}`);
  }
  const r = result as Record<string, unknown>;

  // Plain { response: "..." } — most cf/meta/llama models
  if (typeof r.response === 'string') return r.response;

  // OpenAI-compatible chat completion shape — used by some fp8-fast variants
  if (Array.isArray(r.choices) && r.choices.length > 0) {
    const choice = r.choices[0] as Record<string, unknown>;
    const msg = choice.message as Record<string, unknown> | undefined;
    if (msg && typeof msg.content === 'string') return msg.content;
    if (typeof choice.text === 'string') return choice.text;
  }

  // { result: "..." } variant
  if (typeof r.result === 'string') return r.result;

  // Some models emit { response: { content: "..." } }
  const respObj = r.response as Record<string, unknown> | undefined;
  if (respObj && typeof respObj === 'object' && typeof respObj.content === 'string') {
    return respObj.content;
  }

  throw new Error(
    `Workers AI returned unexpected shape: ${JSON.stringify(result).slice(0, 300)}`
  );
}

async function callClaude(apiKey: string, req: LlmRequest, opts: LlmCallOpts): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: opts.maxTokens ?? 2048,
      system: req.system,
      messages: [{ role: 'user', content: req.user }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Claude API ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as { content: { type: string; text: string }[] };
  return data.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n');
}

export async function llmJson<T>(
  env: Env,
  req: LlmRequest,
  parse: (raw: string) => T,
  opts: LlmCallOpts = {}
): Promise<T> {
  const first = await llm(env, req, opts);
  try {
    return parse(stripFences(first));
  } catch (firstErr) {
    const repaired = await llm(
      env,
      {
        system:
          'Your previous response failed JSON parsing. Return ONLY a JSON object that matches the requested schema. No prose, no markdown fences, no explanation.',
        user: `Parser error: ${(firstErr as Error).message}\n\nOriginal request:\n${req.user}\n\nYour previous response:\n${first}`,
      },
      opts
    );
    return parse(stripFences(repaired));
  }
}

export function stripFences(s: string): string {
  if (typeof s !== 'string') {
    throw new Error(`stripFences expected a string, got ${typeof s}: ${JSON.stringify(s).slice(0, 200)}`);
  }
  return s
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}
