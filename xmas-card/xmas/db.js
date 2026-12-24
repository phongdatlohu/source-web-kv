const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

async function openDb(file) {
  const SQL = await initSqlJs({
    locateFile: (f) => path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', f),
  });
  const db = new SQL.Database(fs.existsSync(file) ? fs.readFileSync(file) : undefined);
  db.run('CREATE TABLE IF NOT EXISTS cards(slug TEXT PRIMARY KEY COLLATE NOCASE, data TEXT NOT NULL)');

  // Write to a temp file first so a crash mid-write cannot truncate the database.
  const save = () => {
    fs.writeFileSync(file + '.tmp', db.export());
    fs.renameSync(file + '.tmp', file);
  };
  save();

  return {
    // false = slug taken; any other failure throws.
    insert(slug, data) {
      try { db.run('INSERT INTO cards VALUES(?,?)', [slug, data]); }
      catch (e) { if (/UNIQUE constraint/.test(e.message)) return false; throw e; }
      try { save(); }
      catch (e) { db.run('DELETE FROM cards WHERE slug=?', [slug]); throw e; }
      return true;
    },
    get(slug) {
      const st = db.prepare('SELECT data FROM cards WHERE slug=?');
      try { st.bind([slug]); return st.step() ? st.getAsObject().data : null; }
      finally { st.free(); }
    }
  };
}
module.exports = { openDb };
