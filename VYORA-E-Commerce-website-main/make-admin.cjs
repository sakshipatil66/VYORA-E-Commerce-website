const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync('./data/vyora.sqlite');

const result = db.prepare(
  'UPDATE users SET role = ? WHERE email = ?'
).run('admin', 'sakshibpatil66@gmail.com');

console.log('Accounts updated:', result.changes);

db.close();