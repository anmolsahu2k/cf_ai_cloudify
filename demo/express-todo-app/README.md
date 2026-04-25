# express-todo-app

Tiny Express + SQLite todo API. Demo input for `cf_ai_cloudify`.

```bash
npm install
npm start  # listens on :3000
```

Routes:
- `GET /api/todos`
- `POST /api/todos` `{ title }`
- `PATCH /api/todos/:id` `{ done }`
- `DELETE /api/todos/:id`

Static frontend (vanilla HTML/JS) is served from `public/`.
