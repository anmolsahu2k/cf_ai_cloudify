# Prompts

Cloudflare's brief asks contributors to log AI prompts used during development. This file has two parts:

1. **Agent prompts** — the live prompts the running app uses (mirrored from `src/lib/prompts.ts`).
2. **Build prompts** — notable prompts used to design and author the project.

---

## 1. Agent prompts

These are mirrored from `src/lib/prompts.ts` and run on every migration session. They use Llama 3.3 70B Instruct (fp8-fast) on Workers AI by default, falling back to Claude if `CLAUDE_API_KEY` is set.

### AnalyzerAgent

**Purpose:** Identify the source application's stack, HTTP routes, data layer, and frontend framework from a small set of files fetched from the repo.

**System prompt:**
```
You are a senior cloud architect analyzing an application's source code to plan a migration to Cloudflare's edge stack. Identify the language/framework, HTTP routes, data layer, and frontend. Return strict JSON matching the provided schema. No prose, no markdown fences.
```

**User prompt template:**
```
Repo files (path → contents, truncated to ~1500 tokens each):

<<files joined as path/n```/ncontents/n```>>

Return JSON matching this schema:
{
  "stack": "node-express" | "spring-boot" | "unknown",
  "routes": [{ "method": string, "path": string, "handlerSummary": string }],
  "dataLayer": { "kind": "sqlite" | "h2" | "postgres" | "in-memory" | "unknown", "details": string },
  "frontend": { "framework": "react" | "vue" | "none" | "unknown", "buildTool"?: string },
  "notes": string
}
```

### PlannerAgent

**Purpose:** Translate the analysis into a concrete migration plan that maps each source-app piece to a Cloudflare primitive.

**System prompt:**
```
You are a senior Cloudflare solutions architect. Given an application analysis, produce a step-by-step migration plan. Map H2/SQLite to D1, file storage to R2, session/cache to KV, the SPA build to Workers Static Assets, and HTTP handlers to a single Worker fetch handler. Return strict JSON. No prose.
```

**User prompt template:**
```
Application analysis:
<<analysis as JSON>>

Return JSON matching:
{
  "steps": [{ "title": string, "rationale": string, "cloudflarePrimitive": string }],
  "dataMigration": { "from": string, "to": "d1" | "kv" | "r2", "notes": string },
  "caveats": string[]
}
```

### GeneratorAgent

**Purpose:** Emit concrete deployment artifacts — a `wrangler.toml`, a TypeScript Worker stub mirroring the source routes, and a one-page deploy README.

**System prompt:**
```
You are a senior Cloudflare engineer. Given a migration plan, generate three deployment artifacts: a valid wrangler.toml, a TypeScript Worker (single fetch handler with Hono routing) that mirrors the source app's routes, and a short deploy README. Each must be production-ready. Return strict JSON with three string fields. No prose, no markdown fences inside the JSON.
```

**User prompt template:**
```
Migration plan:
<<plan as JSON>>

Return JSON matching:
{
  "wranglerToml": string,
  "workerTs": string,
  "readmeDeploy": string
}
```

### JSON-repair fallback

When the model's first response fails to parse, every agent retries once with this system prompt prepended:

```
Your previous response failed JSON parsing with this error:
<<parser error>>

Return ONLY a JSON object that matches the requested schema. No prose, no markdown fences, no explanation.
```

---

## 2. Build prompts

Notable prompts used while authoring this project. Captured for transparency and to satisfy Cloudflare's brief.

### Initial design brainstorm

> "I have an optional fast-track assignment for a Cloudflare SWE Intern application. Need to build an AI-powered application on Cloudflare with LLM + workflow + chat input + memory. Repo prefix `cf_ai_`. I want to port my existing TartanHacks hackathon project (Cloudify, a multi-agent GCP migration tool) onto Cloudflare's stack. What's the right scope for a long weekend?"

→ Output: a 3-agent vertical-slice scoped to Llama 3.3 + Workflows + DO + Static Assets, with a bundled Express+SQLite fixture.

### Architecture review

> "Review this implementation plan for a Cloudflare AI agent assignment. Specifically check Workers AI model IDs, the Cloudflare Workflows API surface, the Pages-vs-Static-Assets topology choice, and how to bundle a demo fixture into the Worker."

→ Output: caught three priority fixes: (1) wrong Llama model ID (`@cf/meta/llama-3.3-70b-instruct` doesn't exist; use `@cf/meta/llama-3.3-70b-instruct-fp8-fast`), (2) Pages + separate Worker is the wrong topology in 2025/26 — use single-Worker Static Assets, (3) `import.meta.glob`-style fixture bundling does not exist for Workers — inline as a TS const map at build time.

### Agent prompt iteration

> "Rewrite the AnalyzerAgent prompt to handle the case where `package.json` exists but the routes are spread across multiple files in `routes/`. The current prompt only looks at the first route file."

→ Resulted in the file-truncation budget (12k tokens for input) and a fallback to drop less-important files (README.md first) when over budget.

### Worker template fallback

> "When Llama returns malformed JSON, what's the cleanest fallback for the Generator that still produces a runnable Worker? Don't depend on the LLM at all in the fallback path."

→ Output: `lib/templates.ts` with a deterministic `defaultWranglerToml(plan)` and `defaultWorkerStub(plan)` that compose static strings from the Plan's `steps` array.

### SSE design

> "I want a chat UI that streams agent progress live. Should I use polling, WebSockets, or SSE through a Durable Object? The Worker isolate may evict the connection."

→ Output: SSE, but with the stream owned **inside** the DO's `fetch()` rather than in a Worker-side handler that calls back into the DO. The Worker's route just returns `env.SESSION_DO.get(id).fetch(req)` directly, so the DO holds the open stream for the life of its isolate.

---

*Last updated when this project was first shipped.*
