import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runPlanner } from '../../src/agents/planner';
import type { Analysis, Env } from '../../src/types';

vi.mock('../../src/lib/llm', () => ({
  llmJson: vi.fn(),
  llm: vi.fn(),
  stripFences: (s: string) => s,
}));

import { llmJson } from '../../src/lib/llm';

const mockEnv = {} as Env;

const baseAnalysis: Analysis = {
  stack: 'node-express',
  routes: [{ method: 'GET', path: '/api/todos', handlerSummary: 'list' }],
  dataLayer: { kind: 'sqlite', details: 'better-sqlite3' },
  frontend: { framework: 'none' },
  notes: '',
};

describe('runPlanner', () => {
  beforeEach(() => vi.resetAllMocks());

  it('parses a well-formed JSON plan', async () => {
    vi.mocked(llmJson).mockResolvedValue({
      steps: [{ title: 'Translate routes', rationale: 'mirror', cloudflarePrimitive: 'Workers' }],
      dataMigration: { from: 'sqlite', to: 'd1', notes: 'direct map' },
      caveats: [],
    });
    const plan = await runPlanner(baseAnalysis, mockEnv);
    expect(plan.dataMigration.to).toBe('d1');
    expect(plan.steps).toHaveLength(1);
    expect(plan.caveats).toEqual([]);
  });

  it('appends Spring caveat when stack is spring-boot', async () => {
    vi.mocked(llmJson).mockResolvedValue({
      steps: [],
      dataMigration: { from: 'h2', to: 'd1', notes: '' },
      caveats: [],
    });
    const plan = await runPlanner({ ...baseAnalysis, stack: 'spring-boot' }, mockEnv);
    expect(plan.caveats.some((c) => c.startsWith('Spring Boot'))).toBe(true);
  });

  it('falls back when LLM throws', async () => {
    vi.mocked(llmJson).mockRejectedValue(new Error('boom'));
    const plan = await runPlanner(baseAnalysis, mockEnv);
    expect(plan.steps.length).toBeGreaterThan(0);
    expect(plan.dataMigration.to).toBe('d1');
  });

  it('flags unknown stack with caveat', async () => {
    vi.mocked(llmJson).mockResolvedValue({
      steps: [],
      dataMigration: { from: 'unknown', to: 'kv', notes: '' },
      caveats: [],
    });
    const plan = await runPlanner({ ...baseAnalysis, stack: 'unknown' }, mockEnv);
    expect(plan.caveats.some((c) => c.includes('unknown'))).toBe(true);
  });
});
