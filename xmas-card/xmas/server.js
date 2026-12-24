const express = require('express'), multer = require('multer');
const { openDb } = require('./db');
const { nanoid } = require('nanoid'), fs = require('fs'), path = require('path');
const PUB = path.join(__dirname, 'public'), UP = path.join(__dirname, 'uploads');
fs.mkdirSync(UP, { recursive: true });
let db;
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.diskStorage({ destination: UP, filename: (r, f, cb) => cb(null, nanoid() + EXT[f.mimetype]) }),
  limits: { files: 20, fileSize: 8e6, fields: 30, fieldSize: 4000 },
  fileFilter: (r, f, cb) => EXT[f.mimetype] ? cb(null, true) : cb(new Error('Chỉ nhận JPG, PNG, WEBP, GIF'))
}).array('photos', 20);
const backgrounds = () => fs.readdirSync(path.join(PUB, 'admin-bg')).filter(f => /\.(svg|jpe?g|png|webp)$/i.test(f)).sort().slice(0, 3);
const RESERVED = ['api', 'uploads', 'admin-bg'];
const app = express();
app.use(express.static(PUB));
app.use('/uploads', express.static(UP, { setHeaders: r => r.set('X-Content-Type-Options', 'nosniff') }));
app.get('/api/backgrounds', (req, res) => res.json(backgrounds()));
app.post('/api/cards', (req, res) => upload(req, res, err => {
  const files = req.files || [];
  const fail = (code, error) => { files.forEach(f => fs.rmSync(f.path, { force: true })); res.status(code).json({ error }); };
  if (err) return fail(400, err.message);
  const b = req.body || {}, str = (v, n) => String(v || '').trim().slice(0, n);
  const title = str(b.title, 80), message = str(b.message, 600), custom = str(b.slug, 40);
  if (!title || !message) return fail(400, 'Cần nhập tiêu đề và lời chúc');
  if (!backgrounds().includes(b.bg)) return fail(400, 'Mẫu nền không hợp lệ');
  if (custom && (!/^[\w-]{3,40}$/.test(custom) || RESERVED.includes(custom.toLowerCase()))) return fail(400, 'Slug: 3-40 ký tự a-z, 0-9, _ -');
  const captions = [].concat(b.captions ?? []);
  const data = JSON.stringify({ title, message, bg: b.bg, tree: [1, 2, 3].includes(+b.tree) ? +b.tree : 0, style: +b.style === 2 ? 2 : 1,
    photos: files.map((f, i) => ({ url: '/uploads/' + f.filename, caption: str(captions[i], 80) })) });
  for (let i = 0; i < 5; i++) {
    const slug = custom || nanoid(8);
    if (RESERVED.includes(slug.toLowerCase())) continue;
    try {
      if (db.insert(slug, data)) return res.json({ slug });
    } catch (e) { console.error(e); return fail(500, 'Lỗi lưu dữ liệu'); }
    if (custom) return fail(409, 'Slug đã tồn tại');
  }
  fail(500, 'Không tạo được slug');
}));
app.get('/api/cards/:slug', (req, res) => {
  const data = db.get(req.params.slug);
  data ? res.type('json').send(data) : res.status(404).json({ error: 'Không tìm thấy thiệp' });
});
app.get('/:slug', (req, res) => res.sendFile(path.join(PUB, 'card.html')));
const PORT = process.env.PORT || 3000;
openDb(path.join(__dirname, 'cards.sqlite'))
  .then(d => { db = d; app.listen(PORT, () => console.log('http://localhost:' + PORT)); })
  .catch(e => { console.error(e); process.exit(1); });
