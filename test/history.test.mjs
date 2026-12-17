import test from 'node:test';
import assert from 'node:assert/strict';
import { localDb } from '../lib/database.mjs';
import { handle } from '../lib/service.mjs';
test('Saved conversations are scoped by owner, even with an identical chat ID', async () => {
  const db = localDb();
  const api = (owner, method = 'GET', body, origin = 'https://app.test') =>
    handle(
      new Request('https://app.test/api/chats/12345678', {
        method,
        headers: { origin, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      }),
      { db, owner },
    );
  const doc = { title: 'Private', turns: [{ q: '1+1', answer: '2', sources: [] }] };
  try {
    assert.equal((await api('')).status, 401);
    assert.equal((await api('a', 'POST', doc, 'https://elsewhere.test')).status, 403);
    assert.equal((await api('a', 'POST', doc)).status, 200);
    assert.equal((await api('b')).status, 404);
    await api('b', 'POST', { ...doc, title: 'Separate' });
    assert.equal((await (await api('a')).json()).title, 'Private');
    await api('a', 'POST', { ...doc, title: 'Renamed', saved: true });
    assert.equal((await (await api('a')).json()).saved, true);
    await api('a', 'DELETE');
    assert.equal((await api('a')).status, 404);
    assert.equal((await (await api('b')).json()).title, 'Separate');
  } finally {
    db.close();
  }
});
