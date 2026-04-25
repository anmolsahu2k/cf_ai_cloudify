import { DurableObject } from 'cloudflare:workers';
import type { Env, SessionState } from './types';

const SSE_HEADERS = {
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache',
  'Connection': 'keep-alive',
  'X-Accel-Buffering': 'no',
};

export class SessionDO extends DurableObject<Env> {
  private subscribers = new Set<WritableStreamDefaultWriter<Uint8Array>>();
  private encoder = new TextEncoder();

  override async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname === '/init' && req.method === 'POST') {
      const { sessionId, repoUrl } = await req.json<{ sessionId: string; repoUrl: string }>();
      const initial: SessionState = {
        sessionId,
        status: 'queued',
        repoUrl,
        messages: [{ role: 'system', content: `Session ${sessionId} initialized for ${repoUrl}`, ts: Date.now() }],
      };
      await this.ctx.storage.put('state', initial);
      return new Response('ok');
    }

    if (url.pathname === '/state' && req.method === 'GET') {
      const state = await this.ctx.storage.get<SessionState>('state');
      if (!state) return new Response('not found', { status: 404 });
      return Response.json(state);
    }

    if (url.pathname === '/update' && req.method === 'POST') {
      const partial = await req.json<Partial<SessionState>>();
      const current = (await this.ctx.storage.get<SessionState>('state')) ?? null;
      if (!current) return new Response('no session', { status: 404 });
      const merged: SessionState = {
        ...current,
        ...partial,
        messages: partial.messages ? [...current.messages, ...partial.messages] : current.messages,
      };
      await this.ctx.storage.put('state', merged);
      this.broadcast(merged);
      return new Response('ok');
    }

    if (url.pathname === '/stream' && req.headers.get('Accept')?.includes('text/event-stream')) {
      const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
      const writer = writable.getWriter();
      this.subscribers.add(writer);

      // 2 KB of comment padding flushes any edge buffer immediately so the browser
      // can start dispatching events without waiting for the buffer to fill on its own.
      void writer
        .write(this.encoder.encode(`: ${' '.repeat(2048)}\n\n`))
        .catch(() => {});

      // Initial state push, fired-and-forgotten so we can return the Response first.
      void this.ctx.storage
        .get<SessionState>('state')
        .then((state) => {
          if (state) {
            return writer.write(
              this.encoder.encode(`event: state\ndata: ${JSON.stringify(state)}\n\n`)
            );
          }
        })
        .catch(() => {});

      // Keepalive heartbeat every 15s; SSE comments don't trigger client events.
      const keepalive = setInterval(() => {
        writer
          .write(this.encoder.encode(`: ka\n\n`))
          .catch(() => {
            clearInterval(keepalive);
            this.subscribers.delete(writer);
          });
      }, 15000);

      const detach = () => {
        clearInterval(keepalive);
        this.subscribers.delete(writer);
        writer.close().catch(() => {});
      };
      req.signal?.addEventListener('abort', detach);

      return new Response(readable, { headers: SSE_HEADERS });
    }

    return new Response('not found', { status: 404 });
  }

  private broadcast(state: SessionState): void {
    const payload = this.encoder.encode(`event: state\ndata: ${JSON.stringify(state)}\n\n`);
    for (const writer of this.subscribers) {
      writer.write(payload).catch(() => {
        this.subscribers.delete(writer);
      });
    }
    if (state.status === 'complete' || state.status === 'failed') {
      for (const writer of this.subscribers) {
        writer.close().catch(() => {});
      }
      this.subscribers.clear();
    }
  }
}
