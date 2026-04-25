import type { Env } from '../types';
import { FIXTURES } from './fixtures';

const CANDIDATE_FILES = [
  'package.json',
  'pom.xml',
  'build.gradle',
  'app.js',
  'index.js',
  'server.js',
  'src/app.js',
  'src/index.js',
  'src/server.js',
  'src/main/java/Application.java',
  'schema.sql',
  'README.md',
];

const MAX_FILES = 10;
const MAX_BYTES_PER_FILE = 6000;

export type RepoFile = { path: string; contents: string };

export async function fetchRepoFiles(repoUrl: string, env: Env): Promise<RepoFile[]> {
  if (repoUrl.startsWith('fixture://')) {
    return resolveFixture(repoUrl);
  }
  return fetchGithubFiles(repoUrl, env);
}

function resolveFixture(repoUrl: string): RepoFile[] {
  const name = repoUrl.replace('fixture://', '');
  const fixture = FIXTURES[name];
  if (!fixture) {
    throw new Error(`Unknown fixture: ${name}. Available: ${Object.keys(FIXTURES).join(', ')}`);
  }
  return Object.entries(fixture).map(([path, contents]) => ({
    path,
    contents: truncate(contents),
  }));
}

async function fetchGithubFiles(repoUrl: string, env: Env): Promise<RepoFile[]> {
  const parsed = parseGithubUrl(repoUrl);
  if (!parsed) {
    throw new Error(`Cannot parse GitHub URL: ${repoUrl}`);
  }
  const { owner, repo, branch } = parsed;
  const headers: Record<string, string> = {
    'User-Agent': 'cf_ai_cloudify',
    Accept: 'application/vnd.github.raw',
  };
  if (env.GITHUB_TOKEN) headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;

  const out: RepoFile[] = [];
  for (const path of CANDIDATE_FILES) {
    if (out.length >= MAX_FILES) break;
    const url = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
    const res = await fetch(url, { headers });
    if (res.status === 200) {
      const text = await res.text();
      out.push({ path, contents: truncate(text) });
    } else if (res.status === 403 && res.headers.get('X-RateLimit-Remaining') === '0') {
      throw new Error(
        'GitHub anonymous rate limit hit (60/hr). Set GITHUB_TOKEN secret to raise to 5000/hr.'
      );
    }
  }

  if (out.length === 0) {
    throw new Error(
      `No recognizable files found at ${owner}/${repo}@${branch}. The repo may be private, empty, or use a non-standard layout.`
    );
  }
  return out;
}

function parseGithubUrl(input: string): { owner: string; repo: string; branch: string } | null {
  try {
    const url = new URL(input);
    if (url.hostname !== 'github.com') return null;
    const parts = url.pathname.replace(/^\/+|\/+$/g, '').split('/');
    if (parts.length < 2) return null;
    const [owner, rawRepo, kind, branch] = parts;
    const repo = rawRepo.replace(/\.git$/, '');
    const resolvedBranch = kind === 'tree' && branch ? branch : 'main';
    return { owner, repo, branch: resolvedBranch };
  } catch {
    return null;
  }
}

function truncate(s: string): string {
  if (s.length <= MAX_BYTES_PER_FILE) return s;
  return s.slice(0, MAX_BYTES_PER_FILE) + '\n/* ...truncated... */';
}
