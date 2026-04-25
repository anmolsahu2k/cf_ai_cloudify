import type { Analysis, Plan } from '../types';
import type { RepoFile } from './github';
import type { LlmRequest } from './llm';

export function analyzerPrompt(files: RepoFile[]): LlmRequest {
  const filesBlock = files
    .map((f) => `### ${f.path}\n\`\`\`\n${f.contents}\n\`\`\``)
    .join('\n\n');
  return {
    system: [
      'You are a senior cloud architect analyzing an application source tree to plan migration to Cloudflare\'s edge stack.',
      'Identify language/framework, HTTP routes, data layer, and frontend.',
      'Return STRICT JSON matching the requested schema. No prose, no markdown fences.',
    ].join(' '),
    user: [
      'Repo files (path → contents, possibly truncated):',
      '',
      filesBlock,
      '',
      'Return JSON matching:',
      '{',
      '  "stack": "node-express" | "spring-boot" | "unknown",',
      '  "routes": [{ "method": string, "path": string, "handlerSummary": string }],',
      '  "dataLayer": { "kind": "sqlite" | "h2" | "postgres" | "in-memory" | "unknown", "details": string },',
      '  "frontend": { "framework": "react" | "vue" | "none" | "unknown", "buildTool": string },',
      '  "notes": string',
      '}',
    ].join('\n'),
  };
}

export function plannerPrompt(analysis: Analysis): LlmRequest {
  return {
    system: [
      'You are a senior Cloudflare solutions architect.',
      'Given an application analysis, produce a step-by-step migration plan.',
      'Map H2/SQLite to D1, file storage to R2, session/cache to KV, the SPA build to Workers Static Assets, and HTTP handlers to a single Worker fetch handler.',
      'Return STRICT JSON. No prose.',
    ].join(' '),
    user: [
      'Application analysis:',
      JSON.stringify(analysis, null, 2),
      '',
      'Return JSON matching:',
      '{',
      '  "steps": [{ "title": string, "rationale": string, "cloudflarePrimitive": string }],',
      '  "dataMigration": { "from": string, "to": "d1" | "kv" | "r2", "notes": string },',
      '  "caveats": string[]',
      '}',
    ].join('\n'),
  };
}

export function generatorPrompt(plan: Plan): LlmRequest {
  return {
    system: [
      'You are a senior Cloudflare engineer.',
      'Given a migration plan, generate three deployment artifacts: a valid wrangler.toml, a TypeScript Worker (single fetch handler with Hono routing) that mirrors the source app routes, and a short deploy README.',
      'All three must be production-ready strings.',
      'Return STRICT JSON with three string fields. Inside the JSON strings, use \\n for newlines. No markdown fences in the JSON values.',
    ].join(' '),
    user: [
      'Migration plan:',
      JSON.stringify(plan, null, 2),
      '',
      'Return JSON matching:',
      '{',
      '  "wranglerToml": string,',
      '  "workerTs": string,',
      '  "readmeDeploy": string',
      '}',
    ].join('\n'),
  };
}
