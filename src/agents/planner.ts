import type { Analysis, Env, Plan } from '../types';
import { llmJson } from '../lib/llm';
import { plannerPrompt } from '../lib/prompts';

const SPRING_CAVEAT =
  'Spring Boot path is experimental — the generated Worker may need manual route mapping for endpoints that rely on Java-specific patterns.';

export async function runPlanner(analysis: Analysis, env: Env): Promise<Plan> {
  const req = plannerPrompt(analysis);
  let plan: Plan;
  try {
    plan = await llmJson<Plan>(env, req, parsePlan, { maxTokens: 1500 });
  } catch {
    plan = fallbackPlan(analysis);
  }
  if (analysis.stack === 'spring-boot' && !plan.caveats.some((c) => c.startsWith('Spring Boot'))) {
    plan.caveats.push(SPRING_CAVEAT);
  }
  if (analysis.stack === 'unknown' && !plan.caveats.some((c) => c.toLowerCase().includes('unknown'))) {
    plan.caveats.push('Source stack is unknown. Generated artifacts are generic and likely need hand-tuning.');
  }
  return plan;
}

function parsePlan(raw: string): Plan {
  const obj = JSON.parse(raw);
  const to = ['d1', 'kv', 'r2'].includes(obj.dataMigration?.to) ? obj.dataMigration.to : 'd1';
  return {
    steps: Array.isArray(obj.steps)
      ? obj.steps.map((s: { title?: string; rationale?: string; cloudflarePrimitive?: string }) => ({
          title: String(s.title ?? ''),
          rationale: String(s.rationale ?? ''),
          cloudflarePrimitive: String(s.cloudflarePrimitive ?? ''),
        }))
      : [],
    dataMigration: {
      from: String(obj.dataMigration?.from ?? 'unknown'),
      to,
      notes: String(obj.dataMigration?.notes ?? ''),
    },
    caveats: Array.isArray(obj.caveats) ? obj.caveats.map((c: unknown) => String(c)) : [],
  };
}

function fallbackPlan(analysis: Analysis): Plan {
  const dataTo: 'd1' | 'kv' | 'r2' =
    analysis.dataLayer.kind === 'sqlite' ||
    analysis.dataLayer.kind === 'h2' ||
    analysis.dataLayer.kind === 'postgres'
      ? 'd1'
      : 'kv';
  return {
    steps: [
      {
        title: 'Translate HTTP handlers to a single Worker',
        rationale: 'Worker fetch handler with Hono mirrors the source app\'s routes.',
        cloudflarePrimitive: 'Workers',
      },
      {
        title: 'Move data layer onto Cloudflare',
        rationale: `Source uses ${analysis.dataLayer.kind}; Cloudflare ${dataTo.toUpperCase()} is the closest fit.`,
        cloudflarePrimitive: dataTo === 'd1' ? 'D1' : dataTo === 'kv' ? 'Workers KV' : 'R2',
      },
      {
        title: 'Serve the SPA via Workers Static Assets',
        rationale: 'Single-Worker hosting keeps API and UI on the same origin.',
        cloudflarePrimitive: 'Workers Static Assets',
      },
    ],
    dataMigration: {
      from: analysis.dataLayer.kind,
      to: dataTo,
      notes: analysis.dataLayer.details || 'Generic mapping; verify schema compatibility before production.',
    },
    caveats: [],
  };
}
