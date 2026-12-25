const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

function findWasmPath() {
  const candidates = [
    path.join(__dirname, 'sql-wasm.wasm'),
    path.join(process.cwd(), 'sql-wasm.wasm'),
    path.join(process.cwd(), 'xmas-card', 'xmas', 'sql-wasm.wasm'),
    path.join(__dirname, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function openDb(file) {
  const wasmPath = findWasmPath();
  const SQL = await initSqlJs(
    wasmPath ? { wasmBinary: fs.readFileSync(wasmPath) } : undefined
  );

  const isVercel = Boolean(process.env.VERCEL);
  const writeTarget = isVercel
    ? path.join('/tmp', path.basename(file || 'cards.sqlite'))
    : file;

  const initialFile =
    isVercel && fs.existsSync(writeTarget)
      ? writeTarget
      : file && fs.existsSync(file)
        ? file
        : undefined;

  const db = new SQL.Database(
    initialFile ? fs.readFileSync(initialFile) : undefined
  );
  db.run(
    'CREATE TABLE IF NOT EXISTS cards(slug TEXT PRIMARY KEY COLLATE NOCASE, data TEXT NOT NULL)'
  );

  // Write to a temp file first so a crash mid-write cannot truncate the database.
  const save = () => {
    const dir = path.dirname(writeTarget);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(writeTarget + '.tmp', db.export());
    fs.renameSync(writeTarget + '.tmp', writeTarget);
  };

  if (!isVercel) {
    save();
  }

  return {
    // false = slug taken; any other failure throws.
    insert(slug, data) {
      try {
        db.run('INSERT INTO cards VALUES(?,?)', [slug, data]);
      } catch (e) {
        if (/UNIQUE constraint/.test(e.message)) return false;
        throw e;
      }
      try {
        save();
      } catch (e) {
        db.run('DELETE FROM cards WHERE slug=?', [slug]);
        throw e;
      }
      return true;
    },
    get(slug) {
      const st = db.prepare('SELECT data FROM cards WHERE slug=?');
      try {
        st.bind([slug]);
        return st.step() ? st.getAsObject().data : null;
      } finally {
        st.free();
      }
    },
  };
}

module.exports = { openDb };
```[cite: 15]
