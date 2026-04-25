import type { SessionStatus } from '../types';

const STEPS: { key: SessionStatus; label: string }[] = [
  { key: 'analyzing', label: 'Analyzer' },
  { key: 'planning', label: 'Planner' },
  { key: 'generating', label: 'Generator' },
];

const ORDER: SessionStatus[] = ['queued', 'analyzing', 'planning', 'generating', 'complete', 'failed'];

export function Timeline({ status }: { status: SessionStatus }) {
  const currentIdx = ORDER.indexOf(status);
  return (
    <ol className="timeline">
      {STEPS.map((step) => {
        const stepIdx = ORDER.indexOf(step.key);
        const state =
          status === 'failed'
            ? stepIdx <= currentIdx
              ? 'failed'
              : 'pending'
            : stepIdx < currentIdx || status === 'complete'
              ? 'done'
              : stepIdx === currentIdx
                ? 'active'
                : 'pending';
        return (
          <li key={step.key} className={`timeline-item ${state}`}>
            <span className="timeline-dot" />
            <span className="timeline-label">{step.label}</span>
            <span className="timeline-state">{state}</span>
          </li>
        );
      })}
    </ol>
  );
}
