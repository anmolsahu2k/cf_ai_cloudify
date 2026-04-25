# cf_ai_cloudify

> Multi-agent migration assistant on Cloudflare's edge stack. Paste a GitHub repo URL, watch three AI agents analyze, plan, and generate a Cloudflare deployment for it.

**Workers AI (Llama 3.3)** runs the three agents (Analyzer, Planner, Generator). **Cloudflare Workflows** orchestrates them with durable retry. A **Durable Object** holds per-session state and streams live progress over Server-Sent Events. The chat UI is a React SPA served from the same Worker via **Workers Static Assets** — single deploy, same origin, no CORS. This is a Cloudflare-native port of [Cloudify](https://github.com/anmolsahu2k/cloudify) (TartanHacks 2026), where the original 6-agent Python system migrates Spring Boot + React + H2 apps to GCP. Here, the orchestration brain is preserved and retargeted at Cloudflare primitives.

## Live demo

https://cf-ai-cloudify.anmolsahu2k.workers.dev/


## Architecture

```
Browser (chat UI, SSE consumer)
    │
    ▼
Single Worker
    ├── [assets] frontend/dist                — SPA at /
    ├── POST /api/migrate { repoUrl }         — starts a Workflow run
    ├── GET  /api/stream/:sessionId           — SSE, forwarded to DO
    └── GET  /api/artifacts/:sessionId        — downloads zip of generated files
        │
        ▼
    MigrationWorkflow (Cloudflare Workflows)
        │
        ├── step.do('analyze') → AnalyzerAgent  → reads repo files via GitHub API
        ├── step.do('plan')    → PlannerAgent
        └── step.do('generate')→ GeneratorAgent → emits wrangler.toml + worker.ts
        │
        ▼
    SessionDO (Durable Object, one per session)
        - state.storage: { status, messages, analysis, plan, artifacts }
        - fetch(req): owns the SSE ReadableStream
```

## Components

| Component | File | Responsibility |
|---|---|---|
| API Worker | `src/index.ts` | HTTP entry; routes; serves SPA |
| MigrationWorkflow | `src/workflow.ts` | Orchestrates 3 agent steps with retry |
| SessionDO | `src/do.ts` | Per-session state + SSE fan-out |
| AnalyzerAgent | `src/agents/analyzer.ts` | Detects stack, routes, data layer |
| PlannerAgent | `src/agents/planner.ts` | Maps source pieces → Cloudflare primitives |
| GeneratorAgent | `src/agents/generator.ts` | Emits `wrangler.toml`, `worker.ts`, deploy README |
| `llm()` helper | `src/lib/llm.ts` | Llama 3.3 default; Claude override; JSON-repair |
| GitHub fetcher | `src/lib/github.ts` | Pulls repo files; resolves `fixture://` URLs |
| Prompts | `src/lib/prompts.ts` | All agent prompt templates |
| Fallback templates | `src/lib/templates.ts` | Deterministic output if Llama JSON parse fails |
| Fixture map | `src/lib/fixtures.ts` | Generated at build time from `demo/express-todo-app/` |
| SPA frontend | `frontend/src/App.tsx` | Vite + React chat UI |

## Local quickstart

```bash
git clone <this repo>
cd cf_ai_cloudify
npm install
cd frontend && npm install && cd ..

# Authenticate with Cloudflare (needed for Workers AI even in dev).
# Wrangler is installed locally as a devDependency, so always run it via npx.
npx wrangler login

# Run the dev server (Vite frontend on :5173 + wrangler dev Worker on :8787)
npm run dev
```

Open `http://localhost:5173`, click **Use bundled fixture**, watch the three agents run.

## Deploy

```bash
npm run deploy
```

This runs `build:fixtures` (inlines the demo repo into the Worker bundle), `build:frontend` (Vite production build), then `wrangler deploy` (Worker + DO + Workflow + Static Assets, all in one go).

After deploy, paste your `*.workers.dev` URL into the **Live demo** section above.

## Optional secrets

| Secret | Effect | Set with |
|---|---|---|
| `CLAUDE_API_KEY` | Overrides Llama 3.3 with Anthropic Claude (more reliable on hard migrations, costs money) | `npx wrangler secret put CLAUDE_API_KEY` |
| `GITHUB_TOKEN` | Raises GitHub anonymous rate limit from 60/hr → 5000/hr (needed for heavy demo days) | `npx wrangler secret put GITHUB_TOKEN` |

Neither is required for the bundled fixture or for low-volume use against public repos.

## Caveats

- **Spring Boot** input is supported but flagged experimental. The generated Worker stub will need manual route mapping; Llama's Java→TypeScript translation is uneven.
- **Monorepos** without a root `package.json` may yield `stack: 'unknown'`. The plan still completes with a generic recommendation.
- Workers AI Llama 3.3 fp8-fast has a ~24k token context. Very large input files are truncated.

## Roadmap

- Voice input via Cloudflare Realtime
- Auto-deploy on the user's behalf via Cloudflare API
- D1 for cross-session migration history
- GitHub OAuth for private repos
- Post-deploy health checks and rollback

## License

MIT
