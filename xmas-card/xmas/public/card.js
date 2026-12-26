import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
const $ = s => document.querySelector(s), R = Math.random, TAU = Math.PI * 2;
const res = await fetch('/api/cards/' + encodeURIComponent(location.pathname.slice(1)));
const card = await res.json();
if (!res.ok) { document.body.textContent = card.error; throw Error(card.error); }

const renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), treeGroup = new THREE.Group();
scene.background = new THREE.Color(0x030716); scene.add(treeGroup);
// Card and photos live in their own scene, drawn after bloom so they stay sharp.
const top = new THREE.Scene(), front = new THREE.Group(); top.add(front);
const small = Math.min(innerWidth, innerHeight) < 700;
let opened = null, particleMode = true, gather = 0;
const cam = new THREE.PerspectiveCamera(55, 1, .1, 300); cam.position.set(0, 1.5, 18);
let spin = 0, camDist = 18, down = null, lastX = 0;
for (const type of ['wheel', 'gesturestart', 'dblclick', 'touchmove']) document.addEventListener(type, e => e.preventDefault(), { passive: false });
let W = 1, H = 1, forestFit = null, camY = .5, camElev = .12;
// Per scene: half width, half height and depth toward the camera that must stay in frame.
const FIT = [[5.2, 6.4, 5], [12, 7.6, 7], [6, 6.4, 5.6], [3.2, 4.9, .5], [6, 6.5, 2], [6.6, 6, 6.6]];
const TALL = { 0: [4.9, 6.4, 2.5], 1: [7.4, 7.6, 3], 2: [5.5, 6.4, 2.5], 5: [5.8, 6.4, 3] };
const fitDistance = a => { const [w, h, depth] = (cam.aspect < 1 && TALL[a]) || FIT[a], t = Math.tan(55 * Math.PI / 360);
  const hw = a === 4 ? 5.5 * Math.min(1, cam.aspect) + 1.6 : w; return depth + Math.max(h / t, hw / (t * cam.aspect)); };
const fx = new EffectComposer(renderer); fx.addPass(new RenderPass(scene, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .45, .35, .58); fx.addPass(bloom);
// The canvas stops above the button bar, so buttons never cover the scene.
const resize = () => {
  W = document.body.clientWidth; H = Math.max(1, document.body.clientHeight - $('#bar').offsetHeight - 24);
  cam.aspect = W / H; cam.updateProjectionMatrix(); renderer.setSize(W, H); fx.setSize(W, H); forestFit = null;
};
addEventListener('resize', resize); resize();

const dotCanvas = document.createElement('canvas'); dotCanvas.width = dotCanvas.height = 32;
const dg = dotCanvas.getContext('2d'), glow = dg.createRadialGradient(16, 16, 2, 16, 16, 16);
glow.addColorStop(0, '#fff'); glow.addColorStop(.8, '#fff'); glow.addColorStop(1, '#fff0'); dg.fillStyle = glow; dg.fillRect(0, 0, 32, 32);
const dot = new THREE.CanvasTexture(dotCanvas);
function points(n, fn, size) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), c = new Float32Array(n * 3), col = new THREE.Color();
  for (let i = 0; i < n; i++) { const [x, y, z, k = 0xffffff] = fn(i, i / n); p.set([x, y, z], i * 3); col.set(k).toArray(c, i * 3); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const o = new THREE.Points(g, new THREE.PointsMaterial({ size, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  o.frustumCulled = false; return o;
}
const box = (w, h, d) => [(R() - .5) * w, (R() - .5) * h, (R() - .5) * d];
scene.add(points(1500, () => { const v = new THREE.Vector3().randomDirection().multiplyScalar(120); return [v.x, v.y, v.z]; }, .5));
// Fine star layer, denser than the large stars.
scene.add(points(4500, i => { const v = new THREE.Vector3().randomDirection().multiplyScalar(100); return [v.x, v.y, v.z, [0xffffff, 0xbcd4ff, 0xffe6b8][i % 3]]; }, .24));
const snow = [[900, .08, 1], [500, .15, 1.8]].map(([n, s, v]) => { const o = points(n, () => box(40, 24, 30), s); o.userData.v = v; scene.add(o); return o; });

const N = innerWidth < 700 ? 15000 : 48000, COL = [0xffc864, 0xff7a7a, 0x4fe0c0, 0xffffff], pick = i => COL[i % 4];
// Points on the surface of a ribboned gift box standing on the ground.
const WRAP = [0xe8324a, 0x2f7bff, 0x9b4dff, 0xff8a1f, 0x14b88a, 0xff4fa3];
const gift = (x, z, size, k) => {
  const q = [R() - .5, R() - .5, R() - .5]; q[R() * 3 | 0] = R() < .5 ? -.5 : .5;
  const ribbon = Math.abs(q[0]) < .08 || Math.abs(q[2]) < .08;
  return [x + q[0] * size, -5 + (q[1] + .5) * size, z + q[2] * size, ribbon ? 0xffdc73 : WRAP[k % 6]];
};
// Shared tiered pine: h runs 0..1 bottom to top, so both trees grow from the base.
const pineRadius = (h, f) => (1 - h) * 4.5 * (1 - f * .5) + .15;
const needle = (t, colors, tip) => {
  const h = 1 - Math.sqrt(1 - t * .985);
  const f = (h * 8) % 1, a = R() * TAU, outer = R() < .72, r = pineRadius(h, f) * (outer ? 1 - R() * .06 : Math.sqrt(R()));
  return [Math.cos(a) * r, h * 9.6 - 5 - (outer ? (1 - f) * .15 : 0), Math.sin(a) * r, outer && f < .14 ? tip : colors[R() * 3 | 0]];
};
const bauble = (h, colors) => {
  const n = h * 48 | 0, y = n / 48 * .9 + .03, a = n * 2.4, r = pineRadius(y, (y * 8) % 1) + .1;
  const v = new THREE.Vector3().randomDirection().multiplyScalar(.17);
  return [Math.cos(a) * r + v.x, y * 9.6 - 5 + v.y, Math.sin(a) * r + v.z, colors[n % colors.length]];
};
// Classic tree: golden spiral ribbon with red and white baubles.
const spiral = (i, h) => {
  const m = i % 100;
  if (m < 20) { const a = h * TAU * 6 + (R() - .5) * .08, r = (1 - h) * 4.6 + .35; return [Math.cos(a) * r, h * 9.6 - 5 + (R() - .5) * .14, Math.sin(a) * r, R() < .2 ? 0xffffff : 0xffc23d]; }
  if (m < 32) return bauble(h, [0xff3b4e, 0xffe9b0, 0xff3b4e, 0xffffff]);
  if (m < 36) { const a = R() * TAU; return [Math.cos(a) * .45, -5 - R() * .7, Math.sin(a) * .45, 0x9a6238]; }
  return needle(h, [0x12704a, 0x1fa365, 0x38c983], 0xb8ffd0);
};
// Round forest: trees sit on a golden-angle spiral inside a level disc.
const WIDE = innerWidth > innerHeight;
const RAD = WIDE ? 12 : 6.5, TALLEST = WIDE ? 4.8 : 8.5, CROWN = WIDE ? 1.5 : 1.7;
const TREES = Array.from({ length: WIDE ? 48 : 17 }, (_, n) => {
  const q = Math.sqrt((n + .5) / (WIDE ? 48 : 17)), a = n * 2.39996;
  return [Math.cos(a) * q * RAD * .9, Math.sin(a) * q * RAD * .9, (.62 + .38 * (n * .618 % 1)) * (1.12 - .25 * q)];
});
const LEAVES = [[0x197850, 0x269c6b, 0x45c28d], [0x176f87, 0x2393a3, 0x49b9c4], [0x4c7a29, 0x6c9e36, 0x93bf4e]];
const paint = new THREE.Color();
// Soft glow spread across the forest, slightly stronger in the middle and base bands.
const lit = (hex, light) => {
  paint.setHex(hex).multiplyScalar(Math.min(1.05, Math.max(0.16, light)));
  return paint.getHex();
};
const forest = (i) => {
  const a = R() * TAU, m = i % 50;
  if (m < 3) return [Math.cos(a) * RAD, -5, Math.sin(a) * RAD, lit(0x88b0e3, .38 + R() * .14)];
  if (m < 8) {
    const q = Math.sqrt(R());
    const groundGlow = .38 + .26 * (1 - q * .6);
    return [Math.cos(a) * q * RAD, -5, Math.sin(a) * q * RAD, lit(q < .65 ? 0x86cce6 : 0x6ba2d1, groundGlow)];
  }
  if (m < 11) {
    const k = (i / 50 | 0) % 14, b = k * 2.39996 + 1.2, q = Math.sqrt((k + .5) / 14) * RAD * .86;
    const [gx, gy, gz, gcol] = gift(Math.cos(b) * q, Math.sin(b) * q, .55 + (k % 3) * .15, k);
    return [gx, gy, gz, lit(gcol, .66)];
  }
  const n = (i * 7 + (i / 50 | 0)) % TREES.length, [x, z, s] = TREES[n], H = TALLEST * s;
  if (m < 13) return [x + Math.cos(a) * .1, -5 + R() * H * .25, z + Math.sin(a) * .1, lit(0xa87850, .5)];
  const tier = R() * 7 | 0, f = 1 - Math.sqrt(R()), edge = R() < .75 ? 1 : Math.sqrt(R());
  const r = s * CROWN * (1 - tier / 8) * (1 - f * .8) * edge, up = (tier + f * 1.5) / 8.6, y = -5 + H * (.14 + up);
  // Peak brightness sits in the lower-mid and mid bands, tapering toward the tip.
  const midBand = Math.exp(-((up - .5) ** 2) / .09);
  const lowBand = Math.exp(-((up - .18) ** 2) / .08) * .8;
  const tipFade = 1 - Math.pow(up, 1.7) * .52;
  const radialSpread = .88 + .18 * Math.cos(a * 2 + up * 2);
  const glow = (.42 + .24 * midBand + .2 * lowBand) * tipFade * radialSpread * (edge === 1 ? 1.05 : .88);
  const roll = R();
  const baseCol = roll < .024 ? [0x6fd4eb, 0xe8cf8e, 0x7ad9c4, 0x8bb6e8][R() * 4 | 0] : (roll < .08 ? 0xa7dceb : LEAVES[n % 3][tier % 3]);
  return [x + Math.cos(a) * r, y - (edge === 1 ? .1 * s : 0), z + Math.sin(a) * r, lit(baseCol, glow)];
};
// Solves camera distance and target so the disc spans the screen minus about 2 cm per side.
function fitForest() {
  const e = WIDE ? .34 : .5, fov = 30, t = Math.tan(fov * Math.PI / 360), probe = new THREE.PerspectiveCamera(fov, W / H, .1, 400);
  const margin = WIDE ? 76 : 8, frac = Math.max(.6, 1 - 2 * margin / W);
  const pts = TREES.map(([x, z, s]) => [x, -5 + TALLEST * s, z]);
  for (let i = 0; i < 48; i++) pts.push([Math.cos(i / 48 * TAU) * RAD, -5, Math.sin(i / 48 * TAU) * RAD]);
  let d = 50, ty = -3;
  for (let n = 0; n < 12; n++) {
    probe.position.set(0, ty + d * e, d); probe.lookAt(0, ty, 0); probe.updateMatrixWorld();
    const v = pts.map(p => new THREE.Vector3(...p).project(probe)), ys = v.map(q => q.y), lo = Math.min(...ys), hi = Math.max(...ys);
    ty += (lo + hi) / 2 * d * t;
    d *= Math.max(Math.max(...v.map(q => Math.abs(q.x))) / frac, (hi - lo) / 1.88);
  }
  return { d, ty, e, fov };
}
// Crystal tree: ice needles, three thin halos and gift boxes at the foot.
const rings = (i, h) => {
  const m = i % 100;
  if (m < 14) { const k = i % 3, y = [.14, .42, .7][k], a = R() * TAU, r = (1 - y) * 4.5 + 1.1; return [Math.cos(a) * r, y * 9.6 - 5 + Math.sin(a * 2 + k) * .18, Math.sin(a) * r, k === 1 ? 0xffe2a0 : 0xaee4ff]; }
  if (m < 24) return bauble(h, [0xffffff, 0x8fe6ff, 0xc9b6ff]);
  if (m < 33) {
    const k = (i / 100 | 0) % 6, a = k / 6 * TAU + .3, q = [R() - .5, R() - .5, R() - .5];
    q[R() * 3 | 0] = R() < .5 ? -.5 : .5;
    const ribbon = Math.abs(q[0]) < .09 || Math.abs(q[2]) < .09;
    return [Math.cos(a) * 4.9 + q[0] * .9, -5.2 + q[1] * .9, Math.sin(a) * 4.9 + q[2] * .9, ribbon ? 0xffe08a : [0xff5566, 0x4f8cff, 0x9b6bff][k % 3]];
  }
  return needle(h, [0x2b6cb0, 0x45a7dd, 0x86d4f5], 0xffffff);
};
const dust = () => [(R() - .5) * 44, (R() - .5) * 30, -6 - R() * 14, R() < .12 ? 0x8fa6d8 : 0x1c2748];
const burst = () => [...box(30, 20, 20), pick(R() * 4 | 0)];

const bowTree = (i, t) => {
  const m = i % 100;
  if (m < 13) return bauble(t, [0xff4560, 0xffc83d, 0xff6fc4, 0x4f9dff, 0xb57bff]);
  if (m < 23) { const k = (i / 100 | 0) % 8, a = k / 8 * TAU + .2; return gift(Math.cos(a) * 4.7, Math.sin(a) * 4.7, .75 + (k % 3) * .2, k); }
  return needle(t, [0x0f6b4a, 0x1a9a66, 0x2cc088], 0xa8e8c8);
};
const shapes = [spiral, forest, rings, dust, burst, bowTree].map(f => points(N, f, .075).geometry);
const cloud = points(N, () => [0, -5, 0], .075); treeGroup.add(cloud);
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? .34 : .8; starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: .22, bevelThickness: .1, bevelSize: .06, bevelSegments: 2 }); starGeo.center();
const star = new THREE.Mesh(starGeo, [new THREE.MeshBasicMaterial({ color: 0xffe08a }), new THREE.MeshBasicMaterial({ color: 0xc98a22 })]);
star.position.y = 5.6; treeGroup.add(star);

const isBows = card.style === 2;
if (isBows) { scene.background.set(0x061235); particleMode = false; }
const bowCanvas = document.createElement('canvas'); bowCanvas.width = bowCanvas.height = 128;
const bg2 = bowCanvas.getContext('2d'); bg2.fillStyle = bg2.strokeStyle = '#fff'; bg2.shadowColor = '#cfe4ff'; bg2.shadowBlur = 10; bg2.lineWidth = 9; bg2.lineCap = 'round';
bg2.beginPath();
bg2.moveTo(64, 56); bg2.bezierCurveTo(10, 10, 10, 100, 64, 62); bg2.bezierCurveTo(118, 100, 118, 10, 64, 56);
bg2.moveTo(60, 66); bg2.quadraticCurveTo(52, 92, 34, 112); bg2.moveTo(68, 66); bg2.quadraticCurveTo(76, 92, 94, 112);
bg2.stroke(); bg2.beginPath(); bg2.arc(64, 60, 10, 0, TAU); bg2.fill();
const bowMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(bowCanvas), color: 0xdddddd, transparent: true, depthWrite: false });
const bows = Array.from({ length: isBows ? 18 : 0 }, (_, i) => {
  const b = new THREE.Sprite(bowMat); b.userData = { h: i / 18, a: i * 2.4 }; b.scale.setScalar(.8 + (i % 3) * .2); treeGroup.add(b); return b;
});

function canvasPlane(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w * 128; c.height = h * 128;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  draw(c.getContext('2d'), c.width, c.height);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
  m.userData.tex = tex; return m;
}
const load = src => new Promise(ok => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
function wrap(g, text, x, y, max, lh) {
  for (const para of text.split('\n')) { let line = '';
    for (const ch of para.match(/\S+\s*/g) || ['']) { if (line && g.measureText(line + ch).width > max) { g.fillText(line, x, y); y += lh; line = ''; } line += ch; }
    g.fillText(line, x, y, max); y += lh; }
  return y;
}
const uniforms = { m: { value: 0 }, scale: { value: 1 }, size: { value: 1 } };
const dotMat = new THREE.ShaderMaterial({ uniforms, vertexColors: true,
  vertexShader: `attribute vec3 away; uniform float m, scale, size; varying vec3 vC;
    void main() { vC = color; vec4 v = modelViewMatrix * vec4(mix(away, position, m), 1.);
      gl_PointSize = size * scale / -v.z; gl_Position = projectionMatrix * v; }`,
  fragmentShader: `varying vec3 vC; void main() { if (length(gl_PointCoord - .5) > .55) discard; gl_FragColor = vec4(vC, 1.); }` });
function dots(source) {
  const cols = small ? 48 : 72, rows = Math.round(cols * 3.5 / 3), c = document.createElement('canvas');
  c.width = cols; c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(source, 0, 0, cols, rows);
  const d = g.getImageData(0, 0, cols, rows).data, pos = [], col = [], away = [];
  for (let i = 0; i < cols * rows; i++) {
    pos.push(((i % cols + .5) / cols - .5) * 3, (.5 - (Math.floor(i / cols) + .5) / rows) * 3.5, 0);
    col.push(d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255); away.push(...box(8, 8, 4));
  }
  const geo = new THREE.BufferGeometry();
  for (const [n, a] of [['position', pos], ['color', col], ['away', away]]) geo.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
  uniforms.size.value = 3.3 / cols;
  const o = new THREE.Points(geo, dotMat); o.frustumCulled = false; return o;
}
const bgImg = await load('/admin-bg/' + card.bg);
const greet = canvasPlane(6, 8.8, (g, w, h) => {
  if (bgImg) g.drawImage(bgImg, 0, 0, w, h);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 48px serif'; g.fillText(card.title, w / 2, h * .27, w - 120);
  // Shrink the message until it ends above the tree artwork.
  const draw = size => { g.font = size + 'px serif'; return wrap(g, card.message, w / 2, h * .35, w - 140, size * 1.35); };
  let size = 36; g.globalAlpha = 0; while (size > 16 && draw(size) > h * .79) size -= 2;
  g.globalAlpha = 1; draw(size);
});
greet.material.side = THREE.FrontSide; greet.position.z = .02;
// The back face has its own canvas, so it never changes or mirrors while turning.
const back = canvasPlane(6, 8.8, (g, w, h) => {
  g.fillStyle = { '1.svg': '#5c0a10', '2.svg': '#08301f', '3.svg': '#0b1c38' }[card.bg] || '#0b1c38';
  g.beginPath(); g.roundRect(0, 0, w, h, 30); g.fill();
  g.strokeStyle = g.fillStyle = '#e9c46a'; g.lineWidth = 4; g.strokeRect(36, 36, w - 72, h - 72); g.strokeRect(52, 52, w - 104, h - 104);
  g.textAlign = 'center'; g.font = '110px serif'; g.fillText('❄', w / 2, h * .3);
  g.font = 'italic 46px serif'; g.fillText('Thân gửi', w / 2, h * .46);
  g.font = 'bold 52px serif'; g.fillText(card.title, w / 2, h * .54, w - 160);
  g.font = 'italic 38px serif'; g.fillText('Giáng sinh an lành', w / 2, h * .68);
  g.font = '40px serif'; g.fillText('✦  ✦  ✦', w / 2, h * .78);
});
back.material.side = THREE.FrontSide; back.rotation.y = Math.PI; back.position.z = -.02;
const cardGroup = new THREE.Group(); cardGroup.add(greet, back); front.add(cardGroup);
const photos = await Promise.all(card.photos.map(async (p, i) => {
  const img = await load(p.url);
  const m = canvasPlane(3, 3.5, (g, w, h) => {
    g.fillStyle = '#fffaf0'; g.roundRect(0, 0, w, h, 24); g.fill();
    if (img) { const s = Math.min(img.width, img.height); g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 20, 20, w - 40, w - 40); }
    g.fillStyle = '#23304f'; g.textAlign = 'center'; g.font = '28px cursive'; g.fillText(p.caption, w / 2, h - 30, w - 30);
  });
  m.userData = { x: ((i * .618) % 1 - .5) * 11, z: (i % 4) * 1.4 - 2, y: i * 14 / card.photos.length };
  front.add(m);
  if (img) { m.userData.src = p.url; m.userData.caption = p.caption; m.add(dots(m.material.map.image)); }
  return m;
}));

const acts = [...(isBows ? [5] : card.tree ? [card.tree - 1] : [0, 1, 2]), 3, ...(photos.length ? [4] : [])];
let act = 0, time = 0, fall = 0, playing = true;
let leave = 0;
const next = () => { act = (act + 1) % acts.length; time = 0; leave = 0; spin = 0; };
// The card scene only advances through its own button while there are photos to reveal.
const locked = () => acts[act] === 3 && photos.length > 0;
$('#next').onclick = () => { if (!locked()) next(); };
const unwrap = document.createElement('button'); unwrap.id = 'unwrap'; unwrap.textContent = '🎁 Mở quà'; unwrap.hidden = true;
unwrap.onclick = () => { leave = .001; };
document.body.append(unwrap);
$('#play').onclick = e => { playing = !playing; e.target.textContent = playing ? 'Dừng' : 'Phát'; };

let audio, timer, note = 0;
const TUNE = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659, 0, 0, 0];
const musicLabel = () => { $('#music').textContent = timer && audio?.state === 'running' ? 'Tắt nhạc' : 'Bật nhạc'; };
function setMusic(on) {
  if (!on) { clearInterval(timer); timer = 0; musicLabel(); return; }
  if (!audio) { audio = new AudioContext(); audio.onstatechange = musicLabel; }
  audio.resume(); musicLabel();
  if (timer) return;
  timer = setInterval(() => { if (audio.state !== 'running') return;
    const f = TUNE[note++ % TUNE.length]; if (!f) return;
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .5);
    o.frequency.value = f; o.connect(g).connect(audio.destination); o.start(); o.stop(t + .5); }, 280);
}
$('#music').onclick = () => setMusic(!(timer && audio.state === 'running'));
// Autoplay is tried on load; if the browser blocks it, the first click or key press resumes it.
setMusic(true);
for (const type of ['click', 'keydown']) addEventListener(type, () => audio.resume(), { once: true });

const view = document.createElement('div'); view.id = 'view';
view.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure><button aria-label="Đóng">✕</button>';
document.body.append(view);
const fig = view.querySelector('figure');
let from = '';
function openPhoto(m) {
  opened = m;
  const v = m.getWorldPosition(new THREE.Vector3()).project(cam);
  from = `translate(${v.x * W / 2}px, ${(1 - v.y) / 2 * H - innerHeight / 2}px) scale(.3)`;
  const img = view.querySelector('img'); img.src = m.userData.src;
  view.querySelector('figcaption').textContent = m.userData.caption;
  fig.style.transform = from; fig.getBoundingClientRect();
  view.classList.add('on'); fig.style.transform = 'none';
}
function closePhoto() {
  if (!opened) return;
  view.classList.remove('on'); fig.style.transform = from; opened = null;
}
view.onclick = e => { if (!fig.contains(e.target)) closePhoto(); };
addEventListener('keydown', e => { if (e.key === 'Escape') closePhoto(); });
const mode = document.createElement('button'); mode.textContent = 'Chế độ: Hạt';
$('#bar').append(mode);
mode.onclick = () => { particleMode = !particleMode; gather = 0; mode.textContent = particleMode ? 'Chế độ: Hạt' : 'Chế độ: Ảnh'; };
const ray = new THREE.Raycaster();
renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; lastX = e.clientX; });
// Dragging turns only the tree or the card; camera and background never move.
addEventListener('pointermove', e => { if (down && !opened && acts[act] !== 4) spin += (e.clientX - lastX) * .008; lastX = e.clientX; });
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { down = null; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2), cam);
  const hit = ray.intersectObjects(photos.filter(m => m.visible && m.userData.src), false)[0];
  if (hit) openPhoto(hit.object);
});

let px = 0, py = 0, hide;
const wake = () => { $('#bar').classList.remove('hide'); clearTimeout(hide);  };
addEventListener('pointermove', e => { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; wake(); });
addEventListener('pointerdown', wake); wake();
const tilt = e => { if (e.gamma != null) { px = e.gamma / 90; py = (e.beta - 45) / 180; } };
addEventListener('pointerup', () => { const D = window.DeviceOrientationEvent; if (!D) return;
  (D.requestPermission ? D.requestPermission() : Promise.resolve('granted')).then(s => s === 'granted' && addEventListener('deviceorientation', tilt)).catch(() => {}); }, { once: true });

let started = false;
function begin() {
  started = true; spin = 0; act = 0; time = 0; fall = 0; gather = 0; playing = true;
  $('#play').textContent = 'Dừng';
  const pos = cloud.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, 0, -5, 0);
  leave = 0;
  pos.needsUpdate = true;
  wake();
}
const again = document.createElement('button'); again.textContent = 'Xem lại quà'; again.onclick = begin;
$('#bar').append(again);
$('#loading').remove();
resize();
begin();
if (isBows) document.body.style.background = '#061235';

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05), k = 1 - Math.exp(-dt * 2.5);
  cloud.visible = started;
  if (started && playing && !opened) { time += dt; if (acts[act] !== 3 && time > (acts[act] === 4 ? 20 : 9)) next(); }
  if (leave && (leave += dt) > .6) next();
  $('#next').disabled = locked();
  const a = acts[act];
  for (const name of ['position', 'color']) {
    const cur = cloud.geometry.attributes[name], to = shapes[a].attributes[name].array;
    const limit = name === 'position' && (a === 0 || a === 5) ? time * N / 4 * 3 : Infinity;
    for (let i = 0; i < cur.array.length; i++) if (i < limit) cur.array[i] += (to[i] - cur.array[i]) * k;
    cur.needsUpdate = true;
  }
  star.visible = started && (a === 0 || a === 2 || a === 5); star.position.y = 5.1;
  bloom.strength = (a === 1 ? (WIDE ? .14 : .20) : a === 5 ? .32 : .45) * (small ? .72 : 1);
  cloud.material.blending = a === 1 ? THREE.NormalBlending : THREE.AdditiveBlending;
  cloud.material.size = a === 1 ? (WIDE ? .060 : .076) / Math.tan(cam.fov * Math.PI / 360) : .08;
  bows.forEach(b => { const u = b.userData, t = clock.elapsedTime, ang = u.a + t * .25, r = (1 - u.h) * 4 + 1.6;
    b.visible = started && a === 5 && time > u.h * 4;
    b.position.set(Math.cos(ang) * r, u.h * 10 - 4.5 + Math.sin(t + u.a) * .25, Math.sin(ang) * r); });
  star.rotation.y = -treeGroup.rotation.y; star.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * .06);
  const isTree = a !== 3 && a !== 4;
  if (isTree && playing && !down && !opened) spin += dt * .25;
  treeGroup.rotation.y = isTree ? spin : 0; cardGroup.rotation.y = a === 3 ? spin : 0;
  greet.visible = a === 3; greet.scale.setScalar(a === 3 ? .7 + .3 * Math.min(time / 2, 1) : .7);
  const shrink = leave ? Math.max(0, 1 - leave / .6) : 1;
  greet.material.opacity = (playing ? Math.min(time / 2, 1) : 1) * shrink;
  greet.scale.multiplyScalar(.3 + .7 * shrink);
  if (a === 4 && playing && !opened) fall += dt;
  gather = a === 4 ? Math.min(1, gather + dt / 1.8) : 0;
  uniforms.m.value = 1 - (1 - gather) ** 3;
  uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360));
  photos.forEach((m, i) => { const u = m.userData; m.visible = a === 4;
    m.material.visible = !particleMode || !u.src;
    m.position.set(u.x * Math.min(1, cam.aspect), 7 - ((u.y + fall * 1.1) % 14), u.z);
    m.rotation.set(0, Math.sin(fall * .6 + i) * .4, Math.sin(fall * .4 + i) * .15); });
  for (const s of snow) { const p = s.geometry.attributes.position; for (let i = 1; i < p.array.length; i += 3) { p.array[i] -= dt * s.userData.v; if (p.array[i] < -12) p.array[i] = 12; } p.needsUpdate = true; }

  back.visible = greet.visible; back.scale.copy(greet.scale); back.material.opacity = greet.material.opacity;
  const view = a === 1 ? (forestFit ||= fitForest()) : { d: fitDistance(a), ty: .5, e: .12, fov: 55 };
  camDist += (view.d - camDist) * k; camY += (view.ty - camY) * k; camElev += (view.e - camElev) * k;
  cam.fov += (view.fov - cam.fov) * k; cam.updateProjectionMatrix();
  cam.position.set(0, camY + camDist * camElev, camDist); cam.lookAt(0, camY, 0);
  fx.render();
  renderer.autoClear = false; renderer.clearDepth(); renderer.render(top, cam); renderer.autoClear = true;
  unwrap.hidden = !(started && a === 3 && photos.length && !leave && Math.cos(spin) > .8);
  if (!unwrap.hidden) {
    greet.updateWorldMatrix(true, false);
    const c = greet.localToWorld(new THREE.Vector3(-2.7, -3.8, 0)).project(cam);
    unwrap.style.left = Math.max(8, (c.x + 1) / 2 * W) + 'px';
    unwrap.style.top = Math.min(H - 8, (1 - c.y) / 2 * H) + 'px';
  }
});
