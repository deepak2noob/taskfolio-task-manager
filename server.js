import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './src/database.js';
import { createApp } from './src/app.js';

const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Choose a PORT between 1 and 65535.');
}
mkdirSync(new URL('./data/', import.meta.url), { recursive: true });
const db = openDatabase(fileURLToPath(new URL('./data/tasks.sqlite', import.meta.url)));
const server = createApp(db).listen(port, '127.0.0.1', () => {
  console.log(`Taskfolio is open at http://127.0.0.1:${port}`);
});
server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. See README.md to change it.` : error.message);
  db.close();
  process.exitCode = 1;
});
