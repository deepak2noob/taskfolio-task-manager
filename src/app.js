import express from 'express';
import { fileURLToPath } from 'node:url';

const statuses = ['todo', 'doing', 'done'];
const publicFolder = fileURLToPath(new URL('../public/', import.meta.url));

function readTask(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Send a JSON object with a title.');
  }
  const { title, notes = '', status = 'todo' } = body;
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 120) {
    throw new Error('Enter a title between 1 and 120 characters.');
  }
  if (typeof notes !== 'string' || notes.trim().length > 1000) {
    throw new Error('Keep notes within 1,000 characters.');
  }
  if (!statuses.includes(status)) throw new Error('Choose a valid task status.');
  return { title: title.trim(), notes: notes.trim(), status };
}

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use(express.static(publicFolder));

  const find = db.prepare('SELECT * FROM tasks WHERE id = ?');
  const list = db.prepare(`
    SELECT * FROM tasks
    WHERE (? = '' OR status = ?)
      AND (instr(lower(title), lower(?)) > 0 OR instr(lower(notes), lower(?)) > 0)
    ORDER BY id DESC
  `);
  const add = db.prepare('INSERT INTO tasks (title, notes, status) VALUES (?, ?, ?) RETURNING *');
  const edit = db.prepare('UPDATE tasks SET title = ?, notes = ?, status = ? WHERE id = ? RETURNING *');
  const remove = db.prepare('DELETE FROM tasks WHERE id = ?');

  app.param('id', (req, res, next, value) => {
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
      return res.status(400).json({ error: 'Use a positive integer task ID.' });
    }
    next();
  });

  app.get('/api/tasks', (req, res) => {
    const { status = '', q = '' } = req.query;
    if ((status !== '' && !statuses.includes(status)) || typeof q !== 'string') {
      return res.status(400).json({ error: 'Use a valid status and one search term.' });
    }
    res.json(list.all(status, status, q.trim(), q.trim()));
  });

  app.get('/api/tasks/:id', (req, res) => {
    const task = find.get(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    res.json(task);
  });

  function validate(req, res, next) {
    if (!req.is('application/json')) return res.status(415).json({ error: 'Send application/json.' });
    try {
      req.task = readTask(req.body);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }
    next();
  }

  app.post('/api/tasks', validate, (req, res) => {
    const { title, notes, status } = req.task;
    const task = add.get(title, notes, status);
    res.location('/api/tasks/' + task.id).status(201).json(task);
  });

  app.put('/api/tasks/:id', validate, (req, res) => {
    const { title, notes, status } = req.task;
    const task = edit.get(title, notes, status, req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    res.json(task);
  });

  app.delete('/api/tasks/:id', (req, res) => {
    if (!remove.run(req.params.id).changes) return res.status(404).json({ error: 'Task not found.' });
    res.sendStatus(204);
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route.' }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 413) return res.status(413).json({ error: 'Request is too large.' });
    if (error.status === 400) return res.status(400).json({ error: 'Invalid request or JSON.' });
    console.error(error);
    res.status(500).json({ error: 'The server could not complete this request.' });
  });
  return app;
}
