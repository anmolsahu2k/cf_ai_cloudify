import type { SessionMessage } from '../types';

export function MessageLog({ messages }: { messages: SessionMessage[] }) {
  if (messages.length === 0) return null;
  return (
    <ul className="message-log">
      {messages.map((m, i) => (
        <li key={i} className={`message message-${m.role}`}>
          <span className="message-time">{new Date(m.ts).toLocaleTimeString()}</span>
          <span className="message-content">{m.content}</span>
        </li>
      ))}
    </ul>
  );
}
