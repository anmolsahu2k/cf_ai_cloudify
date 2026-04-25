import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runAnalyzer } from '../../src/agents/analyzer';
import type { Env } from '../../src/types';

vi.mock('../../src/lib/llm', () => ({
  llmJson: vi.fn(),
  llm: vi.fn(),
  stripFences: (s: string) => s,
}));

vi.mock('../../src/lib/github', () => ({
  fetchRepoFiles: vi.fn(),
}));

import { llmJson } from '../../src/lib/llm';
import { fetchRepoFiles } from '../../src/lib/github';

const mockEnv = {} as Env;

describe('runAnalyzer', () => {
  beforeEach(() => vi.resetAllMocks());

  it('parses analyzer output for a node-express repo', async () => {
    vi.mocked(fetchRepoFiles).mockResolvedValue([
      { path: 'package.json', contents: '{"dependencies":{"express":"^4"}}' },
    ]);
    vi.mocked(llmJson).mockResolvedValue({
      stack: 'node-express',
      routes: [{ method: 'GET', path: '/api/todos', handlerSummary: 'list todos' }],
      dataLayer: { kind: 'sqlite', details: 'better-sqlite3' },
      frontend: { framework: 'none' },
      notes: '',
    });
    const a = await runAnalyzer('fixture://express-todo-app', mockEnv);
    expect(a.stack).toBe('node-express');
    expect(a.dataLayer.kind).toBe('sqlite');
    expect(a.routes).toHaveLength(1);
  });

  it('returns unknown analysis when repo fetch fails', async () => {
    vi.mocked(fetchRepoFiles).mockRejectedValue(new Error('404'));
    const a = await runAnalyzer('https://github.com/none/none', mockEnv);
    expect(a.stack).toBe('unknown');
    expect(a.notes).toContain('Repo fetch failed');
  });

  it('coerces unknown stack values', async () => {
    vi.mocked(fetchRepoFiles).mockResolvedValue([{ path: 'x', contents: 'y' }]);
    vi.mocked(llmJson).mockResolvedValue({
      stack: 'rails',
      routes: 'not-an-array',
      dataLayer: { kind: 'mongodb', details: '' },
      frontend: { framework: 'svelte' },
      notes: '',
    });
    const a = await runAnalyzer('fixture://x', mockEnv);
    expect(a.stack).toBe('unknown');
    expect(a.dataLayer.kind).toBe('unknown');
    expect(a.frontend.framework).toBe('unknown');
    expect(a.routes).toEqual([]);
  });
});
