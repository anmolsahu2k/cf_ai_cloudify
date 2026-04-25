import type { Artifacts, Env, Plan } from '../types';
import { llmJson } from '../lib/llm';
import { generatorPrompt } from '../lib/prompts';
import { defaultArtifacts } from '../lib/templates';

export async function runGenerator(plan: Plan, env: Env): Promise<Artifacts> {
  const req = generatorPrompt(plan);
  try {
    const a = await llmJson<Artifacts>(env, req, parseArtifacts, { maxTokens: 3000 });
    return mergeWithDefaults(a, plan);
  } catch {
    return defaultArtifacts(plan);
  }
}

function parseArtifacts(raw: string): Artifacts {
  const obj = JSON.parse(raw);
  if (
    typeof obj.wranglerToml !== 'string' ||
    typeof obj.workerTs !== 'string' ||
    typeof obj.readmeDeploy !== 'string'
  ) {
    throw new Error('artifact JSON missing required string fields');
  }
  return {
    wranglerToml: obj.wranglerToml,
    workerTs: obj.workerTs,
    readmeDeploy: obj.readmeDeploy,
  };
}

function mergeWithDefaults(a: Artifacts, plan: Plan): Artifacts {
  const fallback = defaultArtifacts(plan);
  return {
    wranglerToml: a.wranglerToml.trim().length > 20 ? a.wranglerToml : fallback.wranglerToml,
    workerTs: a.workerTs.trim().length > 20 ? a.workerTs : fallback.workerTs,
    readmeDeploy: a.readmeDeploy.trim().length > 20 ? a.readmeDeploy : fallback.readmeDeploy,
  };
}
