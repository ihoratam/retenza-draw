// Колесо фортуни: a colleague signs in with Zoho and spins once. The server picks the prize; a prize that is gone leaves the wheel.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORS = ['#6d28d9', '#1d4ed8', '#be185d', '#047857', '#b45309', '#0e7490', '#9f1239', '#4338ca', '#15803d', '#a16207', '#7e22ce', '#0f766e'];
const colorOf = id => COLORS[(parseInt(String(id).replace(/\D/g, ''), 10) || 0) % COLORS.length];
const initials = n => String(n).split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
let st = null, rot = 0, spinning = false, cv = null;

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Помилка, спробуйте ще раз');
  return d;
}

// three calm tones in turn (navy, purple, gold); the last slice never repeats the first one's tone
const TONES = [{ a: '#1b2350', b: '#0d1230', t: '#f5f3ff' }, { a: '#3b1f78', b: '#1d0f42', t: '#f5f3ff' }, { a: '#f3c552', b: '#c98f17', t: '#2a1a00' }];
const toneOf = (i, n) => TONES[i === n - 1 && n % 3 === 1 ? 1 : i % 3];
function drawWheel(prizes) {
  if (!cv) return;
  const S = cv.width, R = S / 2, g = cv.getContext('2d'), n = prizes.length;
  g.clearRect(0, 0, S, S);
  g.save(); g.translate(R, R);
  // metallic rim
  const rim = g.createLinearGradient(-R, -R, R, R);
  rim.addColorStop(0, '#fde68a'); rim.addColorStop(.35, '#c9932a'); rim.addColorStop(.6, '#f7d77a'); rim.addColorStop(1, '#9a6b14');
  g.beginPath(); g.arc(0, 0, R - 4, 0, Math.PI * 2); g.fillStyle = rim; g.fill();
  g.beginPath(); g.arc(0, 0, R - 30, 0, Math.PI * 2); g.fillStyle = '#07080f'; g.fill();
  const r = R - 36;
  if (!n) { g.fillStyle = '#94a3b8'; g.font = '600 34px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Призів більше немає', 0, 10); g.restore(); return; }
  g.save(); g.rotate(rot);
  const seg = Math.PI * 2 / n;
  prizes.forEach((p, i) => {
    const a0 = -Math.PI / 2 + i * seg, a1 = a0 + seg, tn = toneOf(i, n);
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a0, a1); g.closePath();
    const gr = g.createRadialGradient(0, 0, r * .2, 0, 0, r); gr.addColorStop(0, tn.b); gr.addColorStop(1, tn.a);
    g.fillStyle = gr; g.fill();
    // labels on the left half are turned over so nothing reads upside down
    const mid = a0 + seg / 2, flip = Math.cos(mid + rot) < 0;
    g.save(); g.rotate(mid + (flip ? Math.PI : 0)); g.fillStyle = tn.t; g.textAlign = flip ? 'left' : 'right'; g.textBaseline = 'middle';
    let fs = 34; const F = s => `800 ${s}px Montserrat, "Helvetica Neue", Arial, sans-serif`; g.font = F(fs);
    const label = p.name.toUpperCase(), maxW = r * .6;
    while (g.measureText(label).width > maxW && fs > 16) g.font = F(--fs);
    g.letterSpacing = '1px';
    g.fillText(label, flip ? -(r - 34) : r - 34, 0); g.restore();
  });
  // thin gold dividers
  g.strokeStyle = 'rgba(247,215,122,.75)'; g.lineWidth = 3;
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * seg; g.beginPath(); g.moveTo(Math.cos(a) * r * .2, Math.sin(a) * r * .2); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
  // pegs on the rim, one per divider
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * seg, x = Math.cos(a) * (R - 17), y = Math.sin(a) * (R - 17);
    const pg = g.createRadialGradient(x - 3, y - 3, 1, x, y, 10); pg.addColorStop(0, '#fff'); pg.addColorStop(1, '#d4a73a');
    g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fillStyle = pg; g.fill(); }
  g.restore();
  // inner shade for depth
  const sh = g.createRadialGradient(0, 0, r * .75, 0, 0, r); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.35)');
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = sh; g.fill();
  g.restore();
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c + (k < 0 ? c * k : (255 - c) * k))));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
}

function avatar(me) {
  return me.photo ? `<img src="${esc(me.photo)}" alt="">` : `<span class="ini">${esc(initials(me.name))}</span>`;
}

function render() {
  const err = new URLSearchParams(location.search).get('err');
  const s = st;
  let action;
  if (!s.active) action = '<p class="note">Колесо зараз закрите. Загляньте пізніше 🎄</p>';
  else if (!s.auth) action = '<p class="note">Вхід через Zoho ще не налаштований. Напишіть організатору.</p>';
  else if (!s.me) action = `<a class="spinBtn" href="/api/vote/zoho/login?next=wheel" style="text-align:center;text-decoration:none">Увійти через Zoho</a><p class="note">Щоб крутити, увійдіть робочим акаунтом Zoho. Кожен крутить один раз.</p>`;
  else if (s.mine && s.mine.pending) action = `<button class="spinBtn" id="pick">Обрати свій приз</button><p class="note">Вам випав «Your Choice»: оберіть будь-який приз, що залишився.</p>`;
  else if (s.mine) action = `<div class="me">${avatar(s.me)}<span>${esc(s.me.name)}</span></div><p class="note">Ваш приз: <b style="color:#fbbf24">${esc(s.mine.prize)}</b>. Організатор зв'яжеться з вами 💛</p>`;
  else if (!s.prizes.length) action = '<p class="note">Усі призи вже розіграно. Дякуємо всім! 🎉</p>';
  else action = `<div class="me">${avatar(s.me)}<span>${esc(s.me.name)}</span></div><button class="spinBtn" id="spin">Крутити колесо</button>`;
  const open = new Set(s.prizes.map(p => p.id));
  const cards = s.all.concat(s.prizes.filter(p => p.choice));
  $('app').innerHTML = `
    <div class="head"><div class="eyebrow"><i></i>Retenza · Новий рік<i></i></div><h1>Колесо фортуни</h1>
      <p class="sub">Крутіть колесо та забирайте свій приз. Кожен крутить один раз, а приз, який уже виграли, зникає з колеса.</p></div>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}
    <div class="wheelBox">
      <div class="wheelWrap"><svg class="pointer" viewBox="0 0 60 78"><defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".5" stop-color="#f2c04b"/><stop offset="1" stop-color="#a8740f"/></linearGradient></defs><path d="M30 76 L6 26 A26 26 0 1 1 54 26 Z" fill="url(#pg)" stroke="#5c3d05" stroke-width="2"/><circle cx="30" cy="26" r="9" fill="#0b0c14"/></svg>
        <canvas id="wheel" width="1200" height="1200"></canvas><div class="hubC"><img src="logo.png" alt=""></div></div>
      <div class="action">${action}</div>
    </div>
    <div class="sectT"><i></i>Призи<i></i></div>
    <div class="prizes">${cards.map(p => `<div class="prz${open.has(p.id) ? '' : ' gone'}"><b>${esc(p.name)}</b><small>${esc(p.desc)}</small>${p.left > 1 ? `<span class="cnt">×${p.left}</span>` : ''}${open.has(p.id) ? '' : '<span class="tag">розіграно</span>'}</div>`).join('')}</div>
    ${s.recent.length ? `<div class="sectT"><i></i>Уже виграли<i></i></div><div class="recent">${s.recent.map(x => `<span class="rec"><b>${esc(x.name)}</b> — ${esc(x.prize)}</span>`).join('')}</div>` : ''}`;
  cv = $('wheel'); drawWheel(s.prizes);
  if ($('spin')) $('spin').onclick = spin;
  if ($('pick')) $('pick').onclick = showChoice;
}

async function load() {
  try { st = await api('GET', '/api/wheel'); } catch (e) { $('app').innerHTML = `<p class="err" style="margin-top:80px">${esc(e.message)}</p>`; return; }
  if (!spinning) render();
}

async function spin() {
  if (spinning) return;
  const btn = $('spin'); btn.disabled = true; btn.textContent = 'Крутиться…';
  let r;
  try { r = await api('POST', '/api/wheel/spin'); } catch (e) { btn.disabled = false; btn.textContent = 'Крутити колесо'; alert(e.message); return load(); }
  spinning = true;
  // the wheel shows exactly the prizes the server chose from, then turns to the won slice
  const prizes = r.prizes, n = prizes.length, seg = Math.PI * 2 / n, i = prizes.findIndex(p => p.id === r.prizeId);
  st.prizes = prizes;
  const jitter = (Math.random() - .5) * seg * .7;
  const want = -((i + .5) * seg + jitter);
  const norm = a => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const from = rot, to = from + Math.PI * 2 * 7 + norm(want - from);
  const T = 6500, t0 = performance.now();
  await new Promise(done => {
    const step = now => {
      const k = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - k, 4);
      rot = from + (to - from) * e; drawWheel(prizes);
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
  rot = norm(rot);
  confetti();
  const pr = prizes[i];
  if (r.pending) { spinning = false; await load(); showChoice(true); return; }
  showWin(pr.name, pr.desc);
  spinning = false;
}

function showWin(name, desc) {
  $('win').innerHTML = `<div class="eyebrow"><i></i>Вітаємо<i></i></div><h2>${esc(name)}</h2><p>${esc(desc || '')}</p>
    <p style="font-size:13px;color:#94a3b8">Організатор зв'яжеться з вами, щоб передати приз.</p><button class="spinBtn" id="ok" style="min-width:160px">Чудово!</button>`;
  $('modal').hidden = false; $('ok').onclick = () => { $('modal').hidden = true; load(); };
}

function showChoice(fresh) {
  const left = st.all.filter(p => p.left > 0);
  $('win').innerHTML = `<div class="eyebrow"><i></i>${fresh ? 'Вам випав' : 'Ваш вибір'}<i></i></div><h2>Your Choice</h2><p>Оберіть будь-який приз, що залишився:</p>
    <div class="choices">${left.map(p => `<button data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></button>`).join('') || '<p class="note">На жаль, призів уже не залишилось.</p>'}</div>
    <button class="btn-ghost small" id="later">Оберу пізніше</button>`;
  $('modal').hidden = false;
  $('later').onclick = () => { $('modal').hidden = true; load(); };
  $('win').querySelectorAll('[data-id]').forEach(b => (b.onclick = async () => {
    const p = left.find(x => x.id === b.dataset.id);
    if (!confirm(`Обрати «${p.name}»?`)) return;
    try { await api('POST', '/api/wheel/choose', { prizeId: p.id }); showWin(p.name, p.desc); confetti(); }
    catch (e) { alert(e.message); await load(); showChoice(); }
  }));
}

function confetti() {
  const c = $('confetti'), g = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const bits = Array.from({ length: 160 }, () => ({ x: innerWidth / 2, y: innerHeight / 2.4, vx: (Math.random() - .5) * 16, vy: -Math.random() * 15 - 4, s: 5 + Math.random() * 6, c: ['#fbbf24', '#f472b6', '#60a5fa', '#34d399', '#fff'][Math.floor(Math.random() * 5)], r: Math.random() * 6 }));
  const t0 = performance.now();
  const step = now => {
    g.clearRect(0, 0, c.width, c.height);
    for (const b of bits) { b.vy += .45; b.x += b.vx; b.y += b.vy; b.r += .15; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore(); }
    if (now - t0 < 3000) requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
  };
  requestAnimationFrame(step);
}

load();
// others spin too: the wheel follows what is left
setInterval(() => { if (!spinning && $('modal').hidden) load(); }, 15000);
