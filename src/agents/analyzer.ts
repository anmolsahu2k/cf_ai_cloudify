import type { Analysis, Env, Stack } from '../types';
import { fetchRepoFiles } from '../lib/github';
import { llmJson } from '../lib/llm';
import { analyzerPrompt } from '../lib/prompts';

export async function runAnalyzer(repoUrl: string, env: Env): Promise<Analysis> {
  let files;
  try {
    files = await fetchRepoFiles(repoUrl, env);
  } catch (err) {
    return {
      stack: 'unknown',
      routes: [],
      dataLayer: { kind: 'unknown', details: 'No files could be read.' },
      frontend: { framework: 'unknown' },
      notes: `Repo fetch failed: ${(err as Error).message}`,
    };
  }

  const req = analyzerPrompt(files);
  const raw = await llmJson<unknown>(env, req, (s) => JSON.parse(s), { maxTokens: 1500 });
  return coerceAnalysis(raw);
}

function coerceAnalysis(input: unknown): Analysis {
  const obj = (input ?? {}) as Record<string, unknown>;
  const stackVal = obj.stack;
  const stack: Stack = stackVal === 'node-express' || stackVal === 'spring-boot' ? stackVal : 'unknown';
  const dataLayer = (obj.dataLayer ?? {}) as Record<string, unknown>;
  const dataKindVal = dataLayer.kind;
  const dataKind = ['sqlite', 'h2', 'postgres', 'in-memory'].includes(dataKindVal as string)
    ? (dataKindVal as Analysis['dataLayer']['kind'])
    : 'unknown';
  const frontend = (obj.frontend ?? {}) as Record<string, unknown>;
  const fwVal = frontend.framework;
  const framework = ['react', 'vue', 'none'].includes(fwVal as string)
    ? (fwVal as Analysis['frontend']['framework'])
    : 'unknown';
  const routes = Array.isArray(obj.routes)
    ? (obj.routes as Array<Record<string, unknown>>).map((r) => ({
        method: String(r.method ?? 'GET'),
        path: String(r.path ?? '/'),
        handlerSummary: String(r.handlerSummary ?? ''),
      }))
    : [];
  return {
    stack,
    routes,
    dataLayer: { kind: dataKind, details: String(dataLayer.details ?? '') },
    frontend: {
      framework,
      buildTool: frontend.buildTool ? String(frontend.buildTool) : undefined,
    },
    notes: String(obj.notes ?? ''),
  };
}
