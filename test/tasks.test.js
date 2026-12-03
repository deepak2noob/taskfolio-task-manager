import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/database.js';

async function start(filename) {
  const db = openDatabase(filename);
  const server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  return {
    async call(method, path, body) {
      return fetch(url + path, {
        method,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
      db.close();
    }
  };
}

test('create, read, replace and delete a task through HTTP', async (t) => {
  const app = await start(':memory:');
  t.after(() => app.close());
  const added = await app.call('POST', '/api/tasks', { title: '  Learn fetch  ' });
  assert.equal(added.status, 201);
  const path = added.headers.get('location');
  const task = await added.json();
  assert.deepEqual(task, { id: 1, title: 'Learn fetch', notes: '', status: 'todo' });
  assert.deepEqual(await (await app.call('GET', path)).json(), task);
  const updated = await app.call('PUT', path, { title: 'Learn fetch', notes: 'Read JSON', status: 'done' });
  assert.equal((await updated.json()).status, 'done');
  assert.equal((await app.call('DELETE', path)).status, 204);
  assert.equal((await app.call('GET', path)).status, 404);
  assert.equal((await app.call('DELETE', path)).status, 404);
});

test('search and status filters work together, including literal percent signs', async (t) => {
  const app = await start(':memory:');
  t.after(() => app.close());
  for (const task of [
    { title: 'Read guide', notes: 'SQLite 100%', status: 'doing' },
    { title: 'sqlite basics', status: 'done' },
    { title: 'Review fetch', status: 'doing' }
  ]) assert.equal((await app.call('POST', '/api/tasks', task)).status, 201);
  const search = async (params) => (await app.call('GET', '/api/tasks?' + params)).json();
  assert.deepEqual((await search('q=SQLITE')).map((t) => t.id), [2, 1]);
  assert.deepEqual((await search('q=sQLite&status=doing')).map((t) => t.id), [1]);
  assert.deepEqual((await search('q=%25')).map((t) => t.id), [1]);
  assert.deepEqual(await search('status=todo'), []);
});

test('validation rejects bad input and preserves the saved task', async (t) => {
  const app = await start(':memory:');
  t.after(() => app.close());
  for (const body of [{ title: ' ' }, { title: 'a'.repeat(121) }, [], { title: 'A', status: 'later' }, { title: 'A', notes: 'a'.repeat(1001) }]) {
    const result = await app.call('POST', '/api/tasks', body);
    assert.equal(result.status, 400);
    assert.equal(typeof (await result.json()).error, 'string');
  }
  await app.call('POST', '/api/tasks', { title: 'Keep me' });
  assert.equal((await app.call('PUT', '/api/tasks/1', { title: '' })).status, 400);
  assert.equal((await (await app.call('GET', '/api/tasks/1')).json()).title, 'Keep me');
  assert.equal((await app.call('GET', '/api/tasks/abc')).status, 400);
  assert.equal((await app.call('GET', '/api/tasks?status=other')).status, 400);
  assert.equal((await app.call('POST', '/api/tasks')).status, 415);
});

test('tasks survive closing and reopening the server and database', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'taskfolio-test-'));
  const file = join(folder, 'tasks.sqlite');
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const first = await start(file);
  try {
    await first.call('POST', '/api/tasks', { title: 'Survives restart' });
  } finally {
    await first.close();
  }
  const second = await start(file);
  try {
    const rows = await (await second.call('GET', '/api/tasks')).json();
    assert.equal(rows[0].title, 'Survives restart');
  } finally {
    await second.close();
  }
});
