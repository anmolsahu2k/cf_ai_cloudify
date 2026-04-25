import type { Plan, Artifacts } from '../types';

export function defaultArtifacts(plan: Plan): Artifacts {
  return {
    wranglerToml: defaultWranglerToml(plan),
    workerTs: defaultWorkerStub(plan),
    readmeDeploy: defaultDeployReadme(plan),
  };
}

export function defaultWranglerToml(plan: Plan): string {
  const needsD1 = plan.dataMigration.to === 'd1';
  const needsKV = plan.dataMigration.to === 'kv';
  const needsR2 = plan.dataMigration.to === 'r2';
  const lines = [
    'name = "migrated-app"',
    'main = "src/worker.ts"',
    'compatibility_date = "2025-04-01"',
    '',
    '[assets]',
    'directory = "frontend/dist"',
    'binding = "ASSETS"',
    '',
  ];
  if (needsD1) {
    lines.push('[[d1_databases]]');
    lines.push('binding = "DB"');
    lines.push('database_name = "migrated-app-db"');
    lines.push('database_id = "REPLACE_WITH_REAL_ID"');
    lines.push('');
  }
  if (needsKV) {
    lines.push('[[kv_namespaces]]');
    lines.push('binding = "KV"');
    lines.push('id = "REPLACE_WITH_REAL_ID"');
    lines.push('');
  }
  if (needsR2) {
    lines.push('[[r2_buckets]]');
    lines.push('binding = "BUCKET"');
    lines.push('bucket_name = "migrated-app-bucket"');
    lines.push('');
  }
  return lines.join('\n');
}

export function defaultWorkerStub(plan: Plan): string {
  const dataBindings: string[] = [];
  if (plan.dataMigration.to === 'd1') dataBindings.push('  DB: D1Database;');
  if (plan.dataMigration.to === 'kv') dataBindings.push('  KV: KVNamespace;');
  if (plan.dataMigration.to === 'r2') dataBindings.push('  BUCKET: R2Bucket;');
  const envType = ['type Env = {', '  ASSETS: Fetcher;', ...dataBindings, '};'].join('\n');

  const stepComments = plan.steps
    .map((s, i) => `  // ${i + 1}. ${s.title} — ${s.rationale} (${s.cloudflarePrimitive})`)
    .join('\n');

  return [
    "import { Hono } from 'hono';",
    '',
    envType,
    '',
    'const app = new Hono<{ Bindings: Env }>();',
    '',
    '// TODO: replace these stubs with handlers translated from the source app.',
    stepComments,
    '',
    "app.get('/api/health', (c) => c.json({ ok: true }));",
    '',
    "app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));",
    '',
    'export default app;',
    '',
  ].join('\n');
}

export function defaultDeployReadme(plan: Plan): string {
  const lines = ['# Deploy', '', '## Steps', ''];
  plan.steps.forEach((s, i) => {
    lines.push(`${i + 1}. **${s.title}** — ${s.rationale} (\`${s.cloudflarePrimitive}\`)`);
  });
  lines.push('', '## Data migration', '', `- From: ${plan.dataMigration.from}`);
  lines.push(`- To: \`${plan.dataMigration.to}\``);
  lines.push(`- Notes: ${plan.dataMigration.notes}`);
  if (plan.caveats.length > 0) {
    lines.push('', '## Caveats', '');
    plan.caveats.forEach((c) => lines.push(`- ${c}`));
  }
  lines.push('', '## Run', '', '```bash', 'npm install', 'wrangler deploy', '```', '');
  return lines.join('\n');
}
