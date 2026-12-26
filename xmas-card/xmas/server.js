const express = require('express'), fs = require('fs'), path = require('path');
const { nanoid } = require('nanoid');
const { handleUpload } = require('@vercel/blob/client');
const db = require('./db');

const PAGE = fs.readFileSync(path.join(__dirname, 'public', 'card.html'), 'utf8');
const BACKGROUNDS = ['1.svg', '2.svg', '3.svg'];
const RESERVED = ['api', 'admin-bg', 'uploads'];
const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.get('/api/backgrounds', (req, res) => res.json(BACKGROUNDS));

app.post('/api/upload', async (req, res) => {
  try {
    res.json(await handleUpload({ request: req, body: req.body,
      onBeforeGenerateToken: async pathname => {
        if (!pathname.startsWith('photos/')) throw new Error('Đường dẫn ảnh không hợp lệ');
        return { allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
          maximumSizeInBytes: 8e6, addRandomSuffix: true };
      } }));
  } catch (e) { console.error(e); res.status(400).json({ error: e.message }); }
});

const isBlob = url => { try { const u = new URL(url); return u.protocol === 'https:' && u.hostname.endsWith('.public.blob.vercel-storage.com'); } catch { return false; } };

app.post('/api/cards', async (req, res) => {
  const b = req.body || {}, str = (v, n) => String(v || '').trim().slice(0, n);
  const fail = (code, error) => res.status(code).json({ error });
  const title = str(b.title, 80), message = str(b.message, 600), custom = str(b.slug, 40);
  const photos = Array.isArray(b.photos) ? b.photos : [];
  if (!title || !message) return fail(400, 'Cần nhập tiêu đề và lời chúc');
  if (!BACKGROUNDS.includes(b.bg)) return fail(400, 'Mẫu nền không hợp lệ');
  if (custom && (!/^[\w-]{3,40}$/.test(custom) || RESERVED.includes(custom.toLowerCase()))) return fail(400, 'Slug: 3-40 ký tự a-z, 0-9, _ -');
  if (photos.length > 20 || !photos.every(p => p && isBlob(p.url))) return fail(400, 'Danh sách ảnh không hợp lệ');
  const data = JSON.stringify({ title, message, bg: b.bg, tree: [1, 2, 3].includes(+b.tree) ? +b.tree : 0,
    style: +b.style === 2 ? 2 : 1, photos: photos.map(p => ({ url: p.url, caption: str(p.caption, 80) })) });
  try {
    for (let i = 0; i < 5; i++) {
      const slug = custom || nanoid(8);
      if (await db.insert(slug, data)) return res.json({ slug });
      if (custom) return fail(409, 'Slug đã tồn tại');
    }
    fail(500, 'Không tạo được slug');
  } catch (e) { console.error(e); fail(500, 'Lỗi lưu dữ liệu'); }
});

app.get('/api/cards/:slug', async (req, res) => {
  try {
    const data = await db.get(req.params.slug);
    data ? res.type('json').send(data) : res.status(404).json({ error: 'Không tìm thấy thiệp' });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Lỗi đọc dữ liệu' }); }
});
app.get('/:slug', (req, res) => res.type('html').send(PAGE));

module.exports = app;
if (require.main === module) app.listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
