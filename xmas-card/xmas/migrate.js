// Copies local cards and photos to Turso + Blob. Local files are only read.
const fs = require('fs'), path = require('path');
const { put } = require('@vercel/blob');
const { createClient } = require('@libsql/client');
const db = require('./db');
(async () => {
  const file = process.argv[2] || 'cards.sqlite';
  if (!fs.existsSync(file)) throw new Error('Không thấy ' + file);
  const local = createClient({ url: 'file:' + file });
  for (const row of (await local.execute('SELECT slug, data FROM cards')).rows) {
    if (await db.get(row.slug)) { console.log('đã có, bỏ qua:', row.slug); continue; }
    const card = JSON.parse(row.data);
    for (const p of card.photos) {
      if (!p.url.startsWith('/uploads/')) continue;
      const name = path.basename(p.url);
      p.url = (await put('photos/' + name, fs.readFileSync(path.join(__dirname, 'uploads', name)), { access: 'public', addRandomSuffix: true })).url;
    }
    await db.insert(row.slug, JSON.stringify(card));
    console.log('đã chuyển:', row.slug);
  }
})().catch(e => { console.error(e); process.exit(1); });
