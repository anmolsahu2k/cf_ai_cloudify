export type Stack = 'node-express' | 'spring-boot' | 'unknown';

export type Analysis = {
  stack: Stack;
  routes: { method: string; path: string; handlerSummary: string }[];
  dataLayer: {
    kind: 'sqlite' | 'h2' | 'postgres' | 'in-memory' | 'unknown';
    details: string;
  };
  frontend: {
    framework: 'react' | 'vue' | 'none' | 'unknown';
    buildTool?: string;
  };
  notes: string;
};

export type Plan = {
  steps: { title: string; rationale: string; cloudflarePrimitive: string }[];
  dataMigration: { from: string; to: 'd1' | 'kv' | 'r2'; notes: string };
  caveats: string[];
};

export type Artifacts = {
  wranglerToml: string;
  workerTs: string;
  readmeDeploy: string;
};

export type SessionStatus =
  | 'queued'
  | 'analyzing'
  | 'planning'
  | 'generating'
  | 'complete'
  | 'failed';

export type SessionMessage = {
  role: 'agent' | 'system';
  content: string;
  ts: number;
};

export type SessionState = {
  sessionId: string;
  status: SessionStatus;
  repoUrl: string;
  messages: SessionMessage[];
  analysis?: Analysis;
  plan?: Plan;
  artifacts?: Artifacts;
  error?: string;
};

export interface Env {
  AI: Ai;
  ASSETS: Fetcher;
  SESSION_DO: DurableObjectNamespace;
  MIGRATION_WORKFLOW: Workflow;
  CLAUDE_API_KEY?: string;
  GITHUB_TOKEN?: string;
}
