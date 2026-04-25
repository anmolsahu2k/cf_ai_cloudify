const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'todos.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0
  );
`);

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/todos', (_req, res) => {
  const rows = db.prepare('SELECT * FROM todos ORDER BY id DESC').all();
  res.json(rows);
});

app.post('/api/todos', (req, res) => {
  const title = String(req.body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'title required' });
  const info = db.prepare('INSERT INTO todos (title) VALUES (?)').run(title);
  res.status(201).json({ id: info.lastInsertRowid, title, done: 0 });
});

app.patch('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  const done = req.body.done ? 1 : 0;
  const info = db.prepare('UPDATE todos SET done = ? WHERE id = ?').run(done, id);
  if (info.changes === 0) return res.status(404).json({ error: 'not found' });
  res.json({ id, done });
});

app.delete('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM todos WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'not found' });
  res.status(204).end();
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`todo-app listening on :${port}`));
