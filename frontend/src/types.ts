export type Stack = 'node-express' | 'spring-boot' | 'unknown';

export type Analysis = {
  stack: Stack;
  routes: { method: string; path: string; handlerSummary: string }[];
  dataLayer: { kind: string; details: string };
  frontend: { framework: string; buildTool?: string };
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

export type SessionMessage = { role: 'agent' | 'system'; content: string; ts: number };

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
