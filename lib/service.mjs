import { search } from './search.mjs';
import { link } from './reason.mjs';
const response = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' },
  });
const error = (message, status = 400) => response({ error: message }, status);
export async function handle(request, { owner, db, env = {}, net = fetch }) {
  const url = new URL(request.url),
    path = url.pathname,
    method = request.method;
  if (!owner) return error('Sign in to open your private workspace.', 401);
  if (
    method !== 'GET' &&
    request.headers.get('origin') &&
    request.headers.get('origin') !== url.origin
  )
    return error('Open this action in Lumen.', 403);
  try {
    let body = {};
    if (method === 'POST') {
      if (!request.headers.get('content-type')?.includes('application/json'))
        return error('Expected JSON.', 415);
      const max = path === '/api/search' ? 18000 : 1400000;
      if (Number(request.headers.get('content-length')) > max)
        return error(
          'This conversation is too large to sync. Export it and start a new chat.',
          413,
        );
      const raw = await request.text();
      if (new TextEncoder().encode(raw).length > max)
        return error(
          'This conversation is too large to sync. Export it and start a new chat.',
          413,
        );
      try {
        body = JSON.parse(raw);
      } catch {
        return error('Invalid input.');
      }
      if (!body || typeof body !== 'object') return error('Invalid request.');
    }
    if (method === 'POST' && path === '/api/search') {
      if (typeof body.question !== 'string' || !body.question.trim() || body.question.length > 3500)
        return error('Enter a search question of up to 3,500 characters.');
      return response(await search(body, env, net));
    }
    if (path === '/api/chats' && method === 'GET') {
      const r = await db
        .prepare(
          'SELECT id,title,updated,saved FROM chats WHERE owner=? ORDER BY updated DESC LIMIT 300',
        )
        .bind(owner)
        .all();
      return response({ items: r.results });
    }
    const id = path.match(/^\/api\/chats\/([a-z0-9-]{8,46})$/i)?.[1];
    if (!id) return error('Not found.', 404);
    if (method === 'GET') {
      const x = await db
        .prepare('SELECT body FROM chats WHERE owner=? AND id=?')
        .bind(owner, id)
        .first();
      return x ? response(JSON.parse(x.body)) : error('Conversation unavailable.', 404);
    }
    if (method === 'DELETE') {
      await db.prepare('DELETE FROM chats WHERE owner=? AND id=?').bind(owner, id).run();
      return response({ deleted: true });
    }
    if (method !== 'POST') return error('Unsupported request.', 405);
    if (
      typeof body.title !== 'string' ||
      !body.title.trim() ||
      !Array.isArray(body.turns) ||
      body.turns.length === 0 ||
      body.turns.length > 180
    )
      return error('Invalid conversation or too many turns. Start a new chat.');
    const doc = {
      id,
      title: body.title.slice(0, 130),
      saved: !!body.saved,
      updated: Date.now(),
      turns: [],
    };
    for (const t of body.turns) {
      if (
        typeof t?.q !== 'string' ||
        typeof t?.answer !== 'string' ||
        !Array.isArray(t.sources) ||
        t.sources.length > 24 ||
        t.sources.some(
          (d) =>
            typeof d?.title !== 'string' ||
            typeof d.text !== 'string' ||
            (d.kind !== 'file' && !link(d.url)),
        )
      )
        return error('Invalid source data.');
      doc.turns.push({
        q: t.q,
        answer: t.answer,
        topic: String(t.topic || ''),
        sources: t.sources,
        engine: String(t.engine || ''),
        time: Number(t.time),
        scope: String(t.scope || 'web'),
        queries: Array.isArray(t.queries) ? t.queries.map(String).slice(0, 8) : [],
        notice: String(t.notice || ''),
      });
    }
    await db
      .prepare(
        'INSERT INTO chats (owner,id,title,updated,body,saved) VALUES(?,?,?,?,?,?) ON CONFLICT(owner,id) DO UPDATE SET title=excluded.title,updated=excluded.updated,body=excluded.body,saved=excluded.saved',
      )
      .bind(owner, id, doc.title, doc.updated, JSON.stringify(doc), Number(doc.saved))
      .run();
    return response({ updated: doc.updated });
  } catch {
    return error('This action could not be completed. Try again in a moment.', 503);
  }
}
