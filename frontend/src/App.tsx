import { useEffect, useRef, useState } from 'react';
import type { SessionState, SessionStatus } from './types';
import { Timeline } from './components/Timeline';
import { ArtifactViewer } from './components/ArtifactViewer';
import { MessageLog } from './components/MessageLog';

const FIXTURE_URL = 'fixture://express-todo-app';

export function App() {
  const [repoUrl, setRepoUrl] = useState('');
  const [state, setState] = useState<SessionState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const sourceRef = useRef<EventSource | null>(null);

  useEffect(() => () => sourceRef.current?.close(), []);

  async function start(url: string) {
    setSubmitError(null);
    setSubmitting(true);
    sourceRef.current?.close();
    setState(null);
    try {
      const res = await fetch('/api/migrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repoUrl: url }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error((err as { error?: string }).error || `migrate failed: ${res.status}`);
      }
      const { sessionId } = (await res.json()) as { sessionId: string };
      const source = new EventSource(`/api/stream/${sessionId}`);
      source.addEventListener('state', (ev) => {
        try {
          setState(JSON.parse((ev as MessageEvent).data) as SessionState);
        } catch {
          // ignore malformed event
        }
      });
      source.onerror = () => {
        // SSE will retry; close on terminal status
      };
      sourceRef.current = source;
    } catch (e) {
      setSubmitError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function downloadArtifacts() {
    if (!state?.artifacts) return;
    const a = state.artifacts;
    const bundle = [
      '====== wrangler.toml ======',
      a.wranglerToml,
      '',
      '====== worker.ts ======',
      a.workerTs,
      '',
      '====== README.md ======',
      a.readmeDeploy,
      '',
    ].join('\n');
    const blob = new Blob([bundle], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cf_ai_cloudify_${state.sessionId.slice(0, 8)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const status: SessionStatus = state?.status ?? 'queued';
  const isSpringExperimental = state?.analysis?.stack === 'spring-boot';

  return (
    <div className="app">
      <header>
        <h1>cf_ai_cloudify</h1>
        <p className="tagline">
          Multi-agent migration assistant on Cloudflare's edge stack. Paste a GitHub repo URL — three agents
          (Workers AI Llama 3.3) analyze, plan, and generate a Cloudflare deployment for it. Orchestrated by
          Cloudflare Workflows. Live progress streamed from a Durable Object over SSE.
        </p>
      </header>

      <section className="input-row">
        <input
          type="text"
          value={repoUrl}
          onChange={(e) => setRepoUrl(e.target.value)}
          placeholder="https://github.com/owner/repo"
          disabled={submitting}
          onKeyDown={(e) => e.key === 'Enter' && repoUrl.trim() && start(repoUrl.trim())}
        />
        <button onClick={() => start(repoUrl.trim())} disabled={submitting || !repoUrl.trim()}>
          Migrate
        </button>
        <button className="secondary" onClick={() => start(FIXTURE_URL)} disabled={submitting}>
          Use bundled fixture
        </button>
      </section>

      {submitError && <div className="error">Failed to start: {submitError}</div>}

      {state && (
        <>
          <Timeline status={status} />
          {isSpringExperimental && (
            <div className="banner banner-warning">
              Spring Boot is experimental. The generated Worker may need manual route mapping.
            </div>
          )}
          {state.error && <div className="banner banner-error">Error: {state.error}</div>}
          <MessageLog messages={state.messages} />
          {state.analysis && (
            <details className="card">
              <summary>Analysis</summary>
              <pre>{JSON.stringify(state.analysis, null, 2)}</pre>
            </details>
          )}
          {state.plan && (
            <details className="card" open>
              <summary>Plan</summary>
              <pre>{JSON.stringify(state.plan, null, 2)}</pre>
            </details>
          )}
          {state.artifacts && (
            <>
              <ArtifactViewer artifacts={state.artifacts} />
              <button className="primary download" onClick={downloadArtifacts}>
                Download all artifacts
              </button>
            </>
          )}
        </>
      )}

      <footer>
        <a href="https://agents.cloudflare.com/" target="_blank" rel="noreferrer">
          Cloudflare Agents
        </a>{' '}
        ·{' '}
        <a href="https://github.com/anmolsahu2k/cf_ai_cloudify" target="_blank" rel="noreferrer">
          source
        </a>
      </footer>
    </div>
  );
}
