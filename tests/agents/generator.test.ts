import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runGenerator } from '../../src/agents/generator';
import type { Env, Plan } from '../../src/types';

vi.mock('../../src/lib/llm', () => ({
  llmJson: vi.fn(),
  llm: vi.fn(),
  stripFences: (s: string) => s,
}));

import { llmJson } from '../../src/lib/llm';

const mockEnv = {} as Env;

const plan: Plan = {
  steps: [
    { title: 'A', rationale: 'a', cloudflarePrimitive: 'Workers' },
    { title: 'B', rationale: 'b', cloudflarePrimitive: 'D1' },
  ],
  dataMigration: { from: 'sqlite', to: 'd1', notes: '' },
  caveats: [],
};

describe('runGenerator', () => {
  beforeEach(() => vi.resetAllMocks());

  it('returns LLM artifacts when valid', async () => {
    vi.mocked(llmJson).mockResolvedValue({
      wranglerToml: 'name = "abc"\nmain = "src/worker.ts"',
      workerTs: "import { Hono } from 'hono';\nconst app = new Hono();\nexport default app;",
      readmeDeploy: '# Deploy\nrun wrangler deploy',
    });
    const a = await runGenerator(plan, mockEnv);
    expect(a.wranglerToml).toContain('name');
    expect(a.workerTs).toContain('Hono');
  });

  it('falls back to defaults on parse failure', async () => {
    vi.mocked(llmJson).mockRejectedValue(new Error('bad json'));
    const a = await runGenerator(plan, mockEnv);
    expect(a.wranglerToml).toContain('compatibility_date');
    expect(a.workerTs).toContain('Hono');
    expect(a.workerTs).toContain('// 1. A');
    expect(a.readmeDeploy).toContain('# Deploy');
  });

  it('replaces too-short fields with defaults', async () => {
    vi.mocked(llmJson).mockResolvedValue({
      wranglerToml: 'x',
      workerTs: '',
      readmeDeploy: 'ok deployable readme content',
    });
    const a = await runGenerator(plan, mockEnv);
    expect(a.wranglerToml).toContain('compatibility_date');
    expect(a.workerTs).toContain('Hono');
    expect(a.readmeDeploy).toContain('ok deployable readme');
  });
});
