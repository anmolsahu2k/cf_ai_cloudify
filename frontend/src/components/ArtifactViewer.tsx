import { useState } from 'react';
import type { Artifacts } from '../types';

const TABS: { key: keyof Artifacts; label: string; filename: string }[] = [
  { key: 'wranglerToml', label: 'wrangler.toml', filename: 'wrangler.toml' },
  { key: 'workerTs', label: 'worker.ts', filename: 'worker.ts' },
  { key: 'readmeDeploy', label: 'README.md', filename: 'README.md' },
];

export function ArtifactViewer({ artifacts }: { artifacts: Artifacts }) {
  const [active, setActive] = useState<keyof Artifacts>('workerTs');
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard
      .writeText(artifacts[active])
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  }

  function downloadActive() {
    const tab = TABS.find((t) => t.key === active);
    if (!tab) return;
    const blob = new Blob([artifacts[active]], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = tab.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <section className="artifacts">
      <div className="artifacts-tabs">
        {TABS.map((t) => (
          <button
            key={t.key}
            className={t.key === active ? 'active' : ''}
            onClick={() => setActive(t.key)}
          >
            {t.label}
          </button>
        ))}
        <span className="spacer" />
        <button className="copy" onClick={downloadActive}>
          Download
        </button>
        <button className="copy" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="artifact-content">{artifacts[active]}</pre>
    </section>
  );
}
