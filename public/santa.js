// "Santa Flight": tap / press Space to keep the sleigh in the air and pass between the icicles and the trees.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cv = $('cv'), ctx = cv.getContext('2d');
// The whole window is the game. The playing field is always FLOOR units high (same difficulty on every screen);
// the width follows the screen, and any extra height below the floor is just snow on the ground.
const FLOOR = 680, X = 130, R = 20;
let W = 480, H = 720;
const GRAVITY = 1400, FLAP = -420, PILLAR = 74, SPACING = 270;

let state = 'menu';            // menu | ready | play | over
let y = FLOOR / 2, vy = 0, score = 0, pillars = [], token = null, overAt = 0, last = 0, t = 0;
let player = { name: localStorage.getItem('sname') || '', telegram: localStorage.getItem('stg') || '' };
const snow = [];

function resize() {
  const dpr = window.devicePixelRatio || 1, vw = window.innerWidth, vh = window.innerHeight;
  const scale = Math.min(vh / 720, vw / 420);
  W = vw / scale; H = vh / scale;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  snow.length = 0;
  for (let i = 0; i < Math.round(W * H / 6000); i++) snow.push({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.2, v: 20 + Math.random() * 45 });
}
window.addEventListener('resize', resize);

const speed = () => Math.min(250, 160 + score * 3);        // slowly gets faster
const gapSize = () => Math.max(165, 220 - score * 2);      // and the passage gets narrower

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
// others are playing too: refresh the table now and then
setInterval(() => { if (!document.hidden) api('/api/game/santa').then(i => board(i.top)).catch(() => {}); }, 10000);

async function menu() {
  state = 'menu';
  let info;
  try { info = await api('/api/game/santa'); } catch (e) { return panel(`<p class="muted">${esc(T(e.message))}</p>`); }
  board(info.top);
  if (!info.active) return panel(`<h1 class="gradient-text">Santa Flight</h1>${langPicker()}<p class="waitMsg">${T('The game is closed right now. Ask the host to open it, then reload this page.')}</p>`);
  panel(`<h1 class="gradient-text">Santa Flight</h1>
    ${langPicker()}
    <div class="rules">
      <div><span>${T('Fly up')}</span><b><kbd>Space</kbd> ${T('or tap')}</b></div>
      <div><span>&#127876; ${T('Pass an obstacle')}</span><b class="plus">+1</b></div>
      <div><span>${T('Hit a tree, icicle or snow')}</span><b class="minus">${T('Game over')}</b></div>
      <div><span>${T('Attempts')}</span><b>${T('Unlimited')}</b></div>
    </div>
    <input id="n" class="input" placeholder="${T('Name Surname')}" maxlength="30" value="${esc(player.name)}">
    <input id="tg" class="input" placeholder="${T('Telegram (optional)')}" maxlength="40" value="${esc(player.telegram)}">
    <div id="err" class="qerr" hidden></div>
    <button id="go" class="btn-primary">${T('Start')}</button>`);
  restoreTyped();
  const go = () => {
    player = { name: $('n').value.trim(), telegram: $('tg').value.trim() };
    if (!player.name) { $('err').textContent = T('Enter your name'); $('err').hidden = false; return; }
    localStorage.setItem('sname', player.name); localStorage.setItem('stg', player.telegram);
    newRun();
  };
  $('go').onclick = go;
  $('n').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

async function newRun() {
  try { token = (await api('/api/game/santa/start', player)).token; }
  catch (e) { return panel(`<p class="waitMsg">${esc(T(e.message))}</p>`); }
  y = FLOOR / 2; vy = 0; score = 0; pillars = []; state = 'ready';
  document.body.classList.add('playing');
  if (document.activeElement) document.activeElement.blur();
  panel('');
}

function flap() {
  if (state === 'ready') state = 'play';
  if (state === 'play') vy = FLAP;
}

async function crash() {
  state = 'over'; overAt = Date.now();
  document.body.classList.remove('playing');
  const mine = score;
  panel(`<h1 class="gradient-text">${T('Game over')}</h1><div class="big">${mine}</div><p class="muted" id="best">${T('Saving…')}</p><button id="again" class="btn-primary">${T('Play again')}</button>`);
  $('again').onclick = () => { if (Date.now() - overAt > 400) newRun(); };
  try {
    const d = await api('/api/game/santa/finish', { token, score: mine });
    if ($('best')) $('best').textContent = T('Your best: {n}', { n: d.best });
    board(d.top);
  } catch (e) { if ($('best')) $('best').textContent = T('The result was not saved: {e}', { e: T(e.message) }); }
}

function update(dt) {
  t += dt;
  snow.forEach(s => { s.y += s.v * dt; s.x -= (state === 'play' ? 25 : 6) * dt; if (s.y > H) { s.y = -4; s.x = Math.random() * W; } if (s.x < 0) s.x += W; });
  if (state === 'ready') { y = FLOOR / 2 + Math.sin(t * 4) * 8; return; }
  if (state !== 'play') return;
  vy += GRAVITY * dt; y += vy * dt;
  if (y < R) { y = R; vy = 0; }
  // keep the field filled up to the right edge; the first obstacle comes soon even on a wide screen
  for (;;) {
    const prev = pillars[pillars.length - 1];
    if (prev && prev.x > W) break;
    const gap = gapSize(), top = 70 + Math.random() * (FLOOR - gap - 140);
    pillars.push({ x: prev ? prev.x + SPACING : X + 420, top, gap, passed: false });
  }
  pillars.forEach(p => {
    p.x -= speed() * dt;
    if (!p.passed && p.x + PILLAR < X - R) { p.passed = true; score++; }
  });
  pillars = pillars.filter(p => p.x > -PILLAR - 10);
  // collisions (a little forgiving)
  const hit = pillars.some(p => X + R - 6 > p.x + 6 && X - R + 6 < p.x + PILLAR - 6 && (y - R + 6 < p.top || y + R - 6 > p.top + p.gap));
  if (hit || y + R > FLOOR) crash();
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

function icicle(p) {
  const g = ctx.createLinearGradient(p.x, 0, p.x + PILLAR, 0);
  g.addColorStop(0, '#7dd3fc'); g.addColorStop(.5, '#e0f2fe'); g.addColorStop(1, '#38bdf8');
  ctx.fillStyle = g;
  ctx.fillRect(p.x, 0, PILLAR, p.top - 26);
  for (let i = 0; i < 3; i++) {
    const w = PILLAR / 3, x = p.x + i * w, len = i === 1 ? 26 : 18;
    ctx.beginPath(); ctx.moveTo(x, p.top - 27); ctx.lineTo(x + w, p.top - 27); ctx.lineTo(x + w / 2, p.top - 26 + len); ctx.fill();
  }
}
function tree(p) {
  const from = p.top + p.gap, base = FLOOR, cx = p.x + PILLAR / 2;
  ctx.fillStyle = '#15803d';
  ctx.beginPath(); ctx.moveTo(cx, from); ctx.lineTo(cx + 34, from + 46); ctx.lineTo(cx - 34, from + 46); ctx.fill();
  for (let yy = from + 22; yy < base; yy += 38) {
    ctx.fillStyle = '#166534';
    ctx.beginPath(); ctx.moveTo(cx, yy); ctx.lineTo(p.x + PILLAR + 4, yy + 56); ctx.lineTo(p.x - 4, yy + 56); ctx.fill();
  }
  // round baubles all over the tree (same places every frame)
  const COLORS = ['#f87171', '#fbbf24', '#818cf8', '#38bdf8', '#f472b6'];
  const ROWS = [[-12, 12], [17, -3], [-20, 5], [21, -9], [1, -17]];
  for (let by = from + 34, i = 0; by <= base - 10; by += 26, i++) {
    ROWS[i % ROWS.length].forEach((dx, k) => {
      const bx = cx + dx, yy = by + k * 9; if (yy > base - 8) return;
      ctx.fillStyle = COLORS[(i * 2 + k) % COLORS.length]; ctx.beginPath(); ctx.arc(bx, yy, 5.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.beginPath(); ctx.arc(bx - 1.8, yy - 1.8, 1.7, 0, 7); ctx.fill();
    });
  }
  ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(cx, from + 2, 6, 0, 7); ctx.fill();
}
function santa() {
  ctx.save();
  ctx.translate(X, y);
  ctx.rotate(Math.max(-.35, Math.min(.6, vy / 900)));
  ctx.scale(1.2, 1.2);
  ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3;                 // sleigh runner
  ctx.beginPath(); ctx.moveTo(-26, 20); ctx.lineTo(20, 20); ctx.quadraticCurveTo(32, 20, 28, 8); ctx.stroke();
  ctx.fillStyle = '#dc2626';                                      // sleigh
  ctx.beginPath(); ctx.moveTo(-28, -2); ctx.quadraticCurveTo(-28, 16, -10, 16); ctx.lineTo(18, 16); ctx.quadraticCurveTo(28, 14, 27, 2); ctx.lineTo(8, 5); ctx.quadraticCurveTo(-10, 8, -28, -2); ctx.fill();
  gift(-30, -15, 20, '#16a34a');                                  // the present in the sleigh
  ctx.fillStyle = '#fecaca'; ctx.beginPath(); ctx.arc(2, -8, 10, 0, 7); ctx.fill();    // face
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(5, 0, 8, 0, 7); ctx.fill();         // beard
  ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(-9, -13); ctx.lineTo(13, -14); ctx.lineTo(-10, -30); ctx.fill(); // hat
  ctx.fillStyle = '#fff'; ctx.fillRect(-9, -16, 22, 4); ctx.beginPath(); ctx.arc(-11, -30, 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(7, -9, 1.8, 0, 7); ctx.fill();   // eye
  ctx.restore();
}

function draw() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0f1530'); sky.addColorStop(1, '#1e2a55');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.arc(W - 90, 90, 28, 0, 7); ctx.fill();   // moon
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  snow.forEach(s => { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); });
  pillars.forEach(p => { icicle(p); tree(p); });
  ctx.fillStyle = '#e2e8f0'; ctx.fillRect(0, FLOOR, W, H - FLOOR);
  if (state !== 'menu') santa();
  if (state === 'play' || state === 'ready') {
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 56px system-ui, sans-serif';
    ctx.fillText(score, W / 2, 90);
    if (state === 'ready') { ctx.font = '700 20px system-ui, sans-serif'; ctx.fillText(T('Press Space or tap to fly'), W / 2, FLOOR / 2 + 90); }
  }
}

function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000 || 0); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}

document.addEventListener('keydown', e => {
  if (e.code !== 'Space' && e.code !== 'ArrowUp') return;
  if (/TEXTAREA/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type !== 'range')) return;
  e.preventDefault();
  if (state === 'over') { if (Date.now() - overAt > 700) newRun(); return; }
  if (!e.repeat) flap();
});
$('box').addEventListener('pointerdown', e => { if (state === 'ready' || state === 'play') { e.preventDefault(); flap(); } });

// ---------- background music: 10% by default; browsers may hold sound back until the first click or key ----------
const START_AT = 33;
const song = new Audio('music.mp3');
let vol = parseFloat(localStorage.getItem('santaVol5')); if (!(vol >= 0 && vol <= 1)) vol = 0.1;
let muted = localStorage.getItem('santaMuted') === '1';
song.addEventListener('loadedmetadata', () => { song.currentTime = START_AT; }, { once: true });
song.addEventListener('ended', () => { song.currentTime = START_AT; playSong(); });
function playSong() {
  song.volume = vol;
  if (muted || !vol) return song.pause();
  if (song.paused) { const p = song.play(); if (p) p.catch(() => {}); }
}
function soundUi() { $('mute').textContent = muted || !vol ? '\u{1F507}' : '\u{1F50A}'; $('vol').value = Math.round(vol * 100); }
$('mute').onclick = () => { muted = !muted; localStorage.setItem('santaMuted', muted ? '1' : '0'); $('mute').blur(); soundUi(); playSong(); };
$('vol').oninput = e => { vol = e.target.value / 100; muted = false; localStorage.setItem('santaVol5', vol); localStorage.setItem('santaMuted', '0'); soundUi(); playSong(); };
$('vol').onchange = () => $('vol').blur();
document.addEventListener('pointerdown', e => { if (!e.target.closest('#snd')) playSong(); });
document.addEventListener('keydown', playSong);
soundUi(); playSong();

resize();
requestAnimationFrame(frame);
menu();
