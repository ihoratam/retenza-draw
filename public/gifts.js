// "Gift Catcher": move Santa with the arrow keys, catch the presents, keep away from the coal and the icicles.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cv = $('cv'), ctx = cv.getContext('2d');
// The playing field has the same size on every screen, so the game is equally hard for everyone.
const FIELD = 760, FLOOR = 680, SPEED = 560, CATCH_Y = FLOOR - 50, LIVES = 3;
const COLORS = [['#dc2626', '#fbbf24'], ['#16a34a', '#fef3c7'], ['#6366f1', '#f9a8d4'], ['#db2777', '#bae6fd']];
let W = 760, H = 720, left = 0;

let state = 'menu';            // menu | ready | play | over
let x = FIELD / 2, face = 1, score = 0, lives = LIVES, items = [], pops = [], token = null, overAt = 0, last = 0, time = 0, next = 0, hurt = 0, idle = 0, anchor = 0;
let player = { name: localStorage.getItem('sname') || '' };
const snow = [], held = { left: false, right: false };

function resize() {
  const dpr = window.devicePixelRatio || 1, vw = window.innerWidth, vh = window.innerHeight;
  const scale = Math.min(vh / 720, vw / FIELD);
  W = vw / scale; H = vh / scale; left = (W - FIELD) / 2;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  snow.length = 0;
  for (let i = 0; i < Math.round(W * H / 6000); i++) snow.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.2, v: 20 + Math.random() * 45 });
}
window.addEventListener('resize', resize);

async function api(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
}
const panel = html => { $('panel').innerHTML = html; $('panel').hidden = !html; };

function board(top) {
  if (!top) return;
  const me = player.name.toLowerCase();
  $('lb').hidden = false;
  $('lbList').innerHTML = top.length
    ? top.map((p, i) => `<div class="lbRow${p.name.toLowerCase() === me ? ' me' : ''}"><span>${i + 1}</span><span class="nm">${esc(p.name)}</span><b>${p.score}</b></div>`).join('')
    : `<div class="lbEmpty">${T('No results yet. Be the first!')}</div>`;
}
setInterval(() => { if (!document.hidden) api('/api/game/gifts').then(i => board(i.top)).catch(() => {}); }, 10000);

async function menu() {
  state = 'menu';
  let info;
  try { info = await api('/api/game/gifts'); } catch (e) { return panel(`<p class="muted">${esc(T(e.message))}</p>`); }
  board(info.top);
  if (!info.active) return panel(`<h1 class="gradient-text">Gift Catcher</h1>${langPicker()}<p class="waitMsg">${T('The game is closed right now. Ask the host to open it, then reload this page.')}</p>`);
  panel(`<h1 class="gradient-text">Gift Catcher</h1>
    <div class="rules">
      <div><span>${T('Move')}</span><b><kbd>&larr;</kbd> <kbd>&rarr;</kbd></b></div>
      <div><span>&#127873; ${T('Present')}</span><b class="plus">+1</b></div>
      <div><span><img src="logo.png" alt=""> ${T('Retenza present')}</span><b class="gold">+10</b></div>
      <div><span>${T('Coal or icicle')}</span><b class="minus">${T('−1 life')}</b></div>
      <div><span>${T('Lives')}</span><b>${LIVES}</b></div>
    </div>
    <input id="n" class="input" placeholder="${T('Name Surname')}" maxlength="30" value="${esc(player.name)}">
    ${langPicker()}
    <div id="err" class="qerr" hidden></div>
    <button id="go" class="btn-primary">${T('Start')}</button>`);
  restoreTyped();
  const go = () => {
    player = { name: $('n').value.trim() };
    if (!/\S\s+\S/.test(player.name)) { $('err').textContent = T('Enter your name and surname'); $('err').hidden = false; return; }
    localStorage.setItem('sname', player.name);
    newRun();
  };
  $('go').onclick = go;
  $('n').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

async function newRun() {
  begun = true; playSong(); // the music starts with the game (right in the Start click, so the browser allows sound)
  try { token = (await api('/api/game/gifts/start', player)).token; }
  catch (e) { return panel(`<p class="waitMsg">${esc(T(e.message))}</p>`); }
  x = FIELD / 2; score = 0; lives = LIVES; items = []; pops = []; time = 0; next = 0; hurt = 0; idle = 0; anchor = x; state = 'ready';
  held.left = held.right = false;
  document.body.classList.add('playing');
  if (document.activeElement) document.activeElement.blur();
  panel('');
}

async function finish() {
  state = 'over'; overAt = Date.now();
  document.body.classList.remove('playing');
  const mine = score;
  panel(`<h1 class="gradient-text">${T('Game over')}</h1><div class="big">${mine}</div><p class="muted" id="best">${T('Saving…')}</p><button id="again" class="btn-primary">${T('Play again')}</button>`);
  $('again').onclick = () => { if (Date.now() - overAt > 400) newRun(); };
  try {
    const d = await api('/api/game/gifts/finish', { token, score: mine });
    if ($('best')) $('best').textContent = T('Your best: {n}', { n: d.best });
    board(d.top);
  } catch (e) { if ($('best')) $('best').textContent = T('The result was not saved: {e}', { e: T(e.message) }); }
}

function spawn() {
  // standing still does not pay: after two seconds on one spot, coal and icicles fall right on Santa
  const camping = idle > 2;
  const bad = Math.random() < (camping ? .7 : Math.min(.45, .2 + time / 300));
  const kind = bad ? (Math.random() < .5 ? 'coal' : 'ice') : (Math.random() < .12 ? 'retenza' : 'gift');
  const at = bad && camping ? Math.max(30, Math.min(FIELD - 30, x + (Math.random() - .5) * 40)) : 30 + Math.random() * (FIELD - 60);
  items.push({ kind, x: at, y: -40, v: (190 + time * 3.2) * (.85 + Math.random() * .3), c: Math.floor(Math.random() * COLORS.length) });
}

function update(dt) {
  snow.forEach(s => { s.y += s.v * dt; if (s.y > H) { s.y = -4; s.x = Math.random() * W; } });
  const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  if (state === 'ready') { if (dir) state = 'play'; else return; }
  if (state !== 'play') return;
  time += dt; hurt = Math.max(0, hurt - dt);
  if (dir) face = dir;
  x = Math.max(34, Math.min(FIELD - 34, x + dir * SPEED * dt));
  // "standing still" = not leaving a small spot (wiggling on one place or pushing against the wall counts too)
  if (Math.abs(x - anchor) > 70) { anchor = x; idle = 0; } else idle += dt;
  next -= dt;
  if (next <= 0) { spawn(); next = Math.max(.34, .85 - time / 150); }
  items.forEach(it => {
    it.y += it.v * dt;
    const good = it.kind === 'gift' || it.kind === 'retenza';
    // presents are easy to catch, the dangerous things have to hit properly
    if (!it.gone && it.y > CATCH_Y - 30 && it.y < CATCH_Y + 30 && Math.abs(it.x - x) < (good ? 56 : 40)) {
      it.gone = true;
      if (good) { const add = it.kind === 'retenza' ? 10 : 1; score += add; pops.push({ x: it.x, y: CATCH_Y - 40, text: '+' + add, big: add > 1, t: 0 }); }
      else { lives--; hurt = .5; }
    }
  });
  items = items.filter(it => !it.gone && it.y < FLOOR + 10);
  pops.forEach(p => { p.t += dt; p.y -= 50 * dt; });
  pops = pops.filter(p => p.t < .8);
  if (lives <= 0) finish();
}

// the present with the company logo in Santa's sleigh
const logo = new Image(); logo.src = 'logo.png';
function gift(x, y, size, ribbon) {
  if (!logo.complete || !logo.naturalWidth) { ctx.fillStyle = '#f5b942'; ctx.fillRect(x, y, size, size); }
  else ctx.drawImage(logo, x, y, size, size);
  ctx.strokeStyle = ribbon; ctx.lineWidth = Math.max(2, size * .08);
  ctx.strokeRect(x, y, size, size);
  ctx.fillStyle = ribbon;                                           // bow on top
  const cx = x + size / 2, w = size * .26, h = size * .2;
  ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx - w, y - h); ctx.lineTo(cx - w * .2, y - h * 1.1); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx + w, y - h); ctx.lineTo(cx + w * .2, y - h * 1.1); ctx.fill();
}

function item(it) {
  const px = left + it.x, py = it.y;
  if (it.kind === 'gift') {
    const [box, rib] = COLORS[it.c];
    ctx.fillStyle = box; ctx.fillRect(px - 18, py - 18, 36, 36);
    ctx.fillStyle = rib; ctx.fillRect(px - 4, py - 18, 8, 36);
    ctx.beginPath(); ctx.arc(px - 7, py - 22, 6, 0, 7); ctx.arc(px + 7, py - 22, 6, 0, 7); ctx.fill();
  } else if (it.kind === 'retenza') {
    ctx.save(); ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = 24;
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(px - 25, py - 25, 50, 50); ctx.restore();
    gift(px - 25, py - 25, 50, '#16a34a');
  } else if (it.kind === 'coal') {
    ctx.fillStyle = '#0b0b0f'; ctx.strokeStyle = '#f87171'; ctx.lineWidth = 2.5; ctx.beginPath();
    [[-18, -6], [-8, -18], [10, -15], [19, 0], [10, 17], [-11, 15]].forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](px + a, py + b));
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle = '#bae6fd'; ctx.beginPath(); ctx.moveTo(px - 13, py - 24); ctx.lineTo(px + 13, py - 24); ctx.lineTo(px, py + 26); ctx.fill();
  }
}

function santa() {
  ctx.save();
  ctx.translate(left + x, FLOOR - 36);
  ctx.scale(1.5 * face, 1.5);
  if (hurt > 0 && Math.floor(hurt * 12) % 2) ctx.globalAlpha = .35;
  ctx.fillStyle = '#111827'; ctx.fillRect(-12, 18, 10, 6); ctx.fillRect(4, 18, 10, 6);          // boots
  ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.ellipse(0, 9, 17, 13, 0, 0, 7); ctx.fill();   // coat
  ctx.fillStyle = '#92400e'; ctx.beginPath(); ctx.moveTo(14, -2); ctx.lineTo(34, -2); ctx.quadraticCurveTo(36, 18, 24, 20); ctx.quadraticCurveTo(12, 18, 14, -2); ctx.fill(); // open sack
  ctx.fillStyle = '#fecaca'; ctx.beginPath(); ctx.arc(0, -10, 10, 0, 7); ctx.fill();            // face
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(2, -2, 8, 0, 7); ctx.fill();                 // beard
  ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(-11, -15); ctx.lineTo(11, -16); ctx.lineTo(-12, -32); ctx.fill(); // hat
  ctx.fillStyle = '#fff'; ctx.fillRect(-11, -18, 22, 4); ctx.beginPath(); ctx.arc(-13, -32, 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(5, -11, 1.8, 0, 7); ctx.fill();
  ctx.restore();
}

function draw() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0f1530'); sky.addColorStop(1, '#1e2a55');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  snow.forEach(s => { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); });
  if (left > 1) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, left, FLOOR); ctx.fillRect(left + FIELD, 0, left, FLOOR); } // outside the field
  items.forEach(item);
  ctx.fillStyle = '#e2e8f0'; ctx.fillRect(0, FLOOR, W, H - FLOOR);
  if (state === 'menu') return;
  santa();
  ctx.textAlign = 'center';
  pops.forEach(p => { ctx.fillStyle = p.big ? '#fbbf24' : '#fff'; ctx.font = `900 ${p.big ? 34 : 24}px system-ui, sans-serif`; ctx.fillText(p.text, left + p.x, p.y); });
  if (state === 'play' || state === 'ready') {
    ctx.fillStyle = '#fff'; ctx.font = '900 56px system-ui, sans-serif'; ctx.fillText(score, W / 2, 90);
    ctx.font = '24px system-ui, sans-serif'; ctx.fillText('\u2764\uFE0F'.repeat(Math.max(0, lives)), W / 2, 126);
    if (state === 'ready') { ctx.fillStyle = '#fff'; ctx.font = '700 20px system-ui, sans-serif'; ctx.fillText(T('Press \u2190 or \u2192 to start'), W / 2, FLOOR / 2); }
  }
}

function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000 || 0); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}

const side = e => (e.code === 'ArrowLeft' || e.code === 'KeyA' ? 'left' : e.code === 'ArrowRight' || e.code === 'KeyD' ? 'right' : null);
document.addEventListener('keydown', e => {
  if (/TEXTAREA/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type !== 'range')) return;
  if (state === 'over' && e.code === 'Space') { e.preventDefault(); if (Date.now() - overAt > 700) newRun(); return; }
  const k = side(e); if (!k) return;
  e.preventDefault(); held[k] = true;
});
document.addEventListener('keyup', e => { const k = side(e); if (k) held[k] = false; });
window.addEventListener('blur', () => { held.left = held.right = false; });
// phones: hold the left or the right half of the screen
$('box').addEventListener('pointerdown', e => { if (state === 'ready' || state === 'play') { e.preventDefault(); held[e.clientX < window.innerWidth / 2 ? 'left' : 'right'] = true; } });
['pointerup', 'pointercancel'].forEach(n => document.addEventListener(n, () => { held.left = held.right = false; }));

// ---------- background music: 10% by default; it starts when the player presses Start ----------
let begun = false;
const START_AT = 33;
const song = new Audio('music.m4a');
let vol = parseFloat(localStorage.getItem('giftsVol')); if (!(vol >= 0 && vol <= 1)) vol = 0.1;
let muted = localStorage.getItem('giftsMuted') === '1';
song.addEventListener('loadedmetadata', () => { song.currentTime = START_AT; }, { once: true });
song.addEventListener('ended', () => { song.currentTime = START_AT; playSong(); });
function playSong() {
  song.volume = vol;
  if (!begun || muted || !vol) return song.pause();
  if (song.paused) { const p = song.play(); if (p) p.catch(() => {}); }
}
function soundUi() { $('mute').textContent = muted || !vol ? '\u{1F507}' : '\u{1F50A}'; $('vol').value = Math.round(vol * 100); }
$('mute').onclick = () => { muted = !muted; localStorage.setItem('giftsMuted', muted ? '1' : '0'); $('mute').blur(); soundUi(); playSong(); };
$('vol').oninput = e => { vol = e.target.value / 100; muted = false; localStorage.setItem('giftsVol', vol); localStorage.setItem('giftsMuted', '0'); soundUi(); playSong(); };
$('vol').onchange = () => $('vol').blur();
soundUi();

resize();
requestAnimationFrame(frame);
menu();
