import { DatabaseSync } from 'node:sqlite';

export function localDb(location = ':memory:') {
  const db = new DatabaseSync(location);
  db.exec(
    'CREATE TABLE IF NOT EXISTS chats (owner TEXT NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, updated INTEGER NOT NULL, body TEXT NOT NULL, saved INTEGER DEFAULT 0 NOT NULL, PRIMARY KEY(owner,id)); CREATE INDEX IF NOT EXISTS history ON chats(owner,updated)',
  );
  return {
    close: () => db.close(),
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...params) {
          return {
            all: () => ({ results: statement.all(...params) }),
            first: () => statement.get(...params),
            run: () => statement.run(...params),
          };
        },
      };
    },
  };
}
