// Insert and read only: nothing in this app updates or deletes a user's card.
const { createClient } = require('@libsql/client');
let ready;
function client() {
  return ready ||= (async () => {
    const url = process.env.TURSO_DATABASE_URL;
    if (!url) throw new Error('TURSO_DATABASE_URL is not set');
    const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
    await db.execute('CREATE TABLE IF NOT EXISTS cards(slug TEXT PRIMARY KEY COLLATE NOCASE, data TEXT NOT NULL)');
    return db;
  })().catch(e => { ready = undefined; throw e; });
}
// false = slug taken
async function insert(slug, data) {
  const r = await (await client()).execute({ sql: 'INSERT OR IGNORE INTO cards VALUES(?,?)', args: [slug, data] });
  return r.rowsAffected === 1;
}
async function get(slug) {
  const r = await (await client()).execute({ sql: 'SELECT data FROM cards WHERE slug=?', args: [slug] });
  return r.rows[0]?.data ?? null;
}
module.exports = { insert, get };
