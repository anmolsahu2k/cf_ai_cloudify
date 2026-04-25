import { Hono } from 'hono';
import type { Env } from './types';

export { SessionDO } from './do';
export { MigrationWorkflow } from './workflow';

const app = new Hono<{ Bindings: Env }>();

app.post('/api/migrate', async (c) => {
  const body = await c.req.json<{ repoUrl?: string }>().catch(() => ({}) as { repoUrl?: string });
  const repoUrl = body.repoUrl?.trim();
  if (!repoUrl) {
    return c.json({ error: 'repoUrl required' }, 400);
  }

  const sessionId = crypto.randomUUID();
  const id = c.env.SESSION_DO.idFromName(sessionId);
  const stub = c.env.SESSION_DO.get(id);

  await stub.fetch('https://do/init', {
    method: 'POST',
    body: JSON.stringify({ sessionId, repoUrl }),
  });

  await c.env.MIGRATION_WORKFLOW.create({
    id: sessionId,
    params: { sessionId, repoUrl },
  });

  return c.json({ sessionId });
});

app.get('/api/stream/:sessionId', (c) => {
  const sessionId = c.req.param('sessionId');
  const id = c.env.SESSION_DO.idFromName(sessionId);
  const stub = c.env.SESSION_DO.get(id);
  return stub.fetch(new Request('https://do/stream', { headers: { Accept: 'text/event-stream' } }));
});

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
