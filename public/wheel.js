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

function drawWheel(prizes) {
  if (!cv) return;
  const S = cv.width, R = S / 2, g = cv.getContext('2d'), n = prizes.length;
  g.clearRect(0, 0, S, S);
  g.save(); g.translate(R, R);
  // the gold rim with lights
  g.beginPath(); g.arc(0, 0, R - 2, 0, Math.PI * 2); g.fillStyle = '#c99a1e'; g.fill();
  g.beginPath(); g.arc(0, 0, R - 18, 0, Math.PI * 2); g.fillStyle = '#0b0c14'; g.fill();
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * (R - 10), Math.sin(a) * (R - 10), 4.5, 0, Math.PI * 2); g.fillStyle = i % 2 ? '#fff7d6' : '#fde68a'; g.fill(); }
  const r = R - 26;
  if (!n) { g.fillStyle = '#94a3b8'; g.font = '600 30px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Призів більше немає', 0, -r / 2); g.restore(); return; }
  g.rotate(rot);
  const seg = Math.PI * 2 / n;
  prizes.forEach((p, i) => {
    const a0 = -Math.PI / 2 + i * seg, a1 = a0 + seg;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a0, a1); g.closePath();
    const gr = g.createRadialGradient(0, 0, r * .15, 0, 0, r);
    gr.addColorStop(0, colorOf(p.id)); gr.addColorStop(1, shade(colorOf(p.id), -0.35));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(253,230,138,.55)'; g.lineWidth = 2; g.stroke();
    // the name along the radius
    g.save(); g.rotate(a0 + seg / 2); g.fillStyle = '#fff'; g.textAlign = 'right'; g.textBaseline = 'middle';
    let fs = n > 8 ? 26 : 32; g.font = `800 ${fs}px Montserrat, "Helvetica Neue", Arial, sans-serif`;
    const maxW = r * .62; while (g.measureText(p.name).width > maxW && fs > 14) { fs--; g.font = `800 ${fs}px Montserrat, "Helvetica Neue", Arial, sans-serif`; }
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 6;
    g.fillText(p.name, r - 22, 0); g.restore();
  });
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
  $('app').innerHTML = `
    <div class="head"><div class="eyebrow"><i></i>Retenza · Новий рік<i></i></div><h1>Колесо фортуни</h1>
      <p class="sub">Крутіть колесо та забирайте свій приз. Кожен крутить один раз, а приз, який уже виграли, зникає з колеса.</p></div>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}
    <div class="stage">
      <div class="wheelBox">
        <div class="wheelWrap"><div class="pointer"></div><canvas id="wheel" width="1120" height="1120"></canvas><div class="hubC"><img src="logo.png" alt=""></div></div>
        ${action}
      </div>
      <div class="side">
        <div class="card panel"><h3>Призи</h3>${s.all.map(p => `<div class="prz${open.has(p.id) ? '' : ' gone'}"><i class="dot" style="background:${colorOf(p.id)}"></i><div><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></div>${p.left > 1 ? `<span class="cnt">×${p.left}</span>` : ''}</div>`).join('')}
          ${s.prizes.some(p => p.choice) ? `<div class="prz"><i class="dot" style="background:${colorOf(s.prizes.find(p => p.choice).id)}"></i><div><b>Your Choice</b><small>Можливість самостійно обрати будь-який із доступних призів</small></div></div>` : ''}</div>
        ${s.recent.length ? `<div class="card panel"><h3>Уже виграли</h3>${s.recent.map(x => `<div class="rec">${esc(x.name)}<span>${esc(x.prize)}</span></div>`).join('')}</div>` : ''}
      </div>
    </div>`;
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
