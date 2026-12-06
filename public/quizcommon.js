// Shared by the live quiz page and the shared-link page
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// ---------- question text: background as paragraphs, the question itself big ----------
// Lines typed with Enter become paragraphs (the last one is the big question).
// A long one-line text is split by sentences: sentences before the last "?" sentence are the background,
// the "?" sentence is the question, anything after it is a small note.
function fmtQuestion(text) {
  const t = String(text || '').trim();
  const lines = t.split(/\n+/).map(s => s.trim()).filter(Boolean);
  let before = [], main = t, after = [];
  if (lines.length > 1) { before = lines.slice(0, -1); main = lines[lines.length - 1]; }
  else {
    const s = (t.match(/[^.!?\u2026]+[.!?\u2026]+["\u00bb)]*|[^.!?\u2026]+$/g) || [t]).map(x => x.trim()).filter(Boolean);
    let k = -1; s.forEach((x, i) => { if (/\?["\u00bb)]*$/.test(x)) k = i; });
    if (s.length > 1 && k >= 0) { before = s.slice(0, k); main = s[k]; after = s.slice(k + 1); }
  }
  const paras = a => a.map(x => '<p>' + esc(x) + '</p>').join('');
  return (before.length ? '<div class="qctx">' + paras(before) + '</div>' : '') + '<h2 class="qtext">' + esc(main) + '</h2>' + (after.length ? '<div class="qnote"><span class="qnoteLabel">Fact</span><div>' + paras(after) + '</div></div>' : '');
}

// ---------- clips (YouTube link or audio/video file) ----------
function ytId(u) { const m = String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/); return m ? m[1] : null; }
function mediaHtml(m) {
  if (!m) return '';
  const hide = m.audioOnly ? ' hideVid' : '', id = ytId(m.url), btn = '<button id="replay" class="btn-ghost small">&#8635; Replay</button>';
  if (id) return `<div class="clip${hide}" data-yt="${id}"><div class="clipBox"><iframe id="ytf" allow="autoplay; encrypted-media" referrerpolicy="origin" tabindex="-1"></iframe><div class="clipTop"></div><div class="clipShield"></div></div>${m.audioOnly ? '<div class="listen">Listen to the clip…</div>' : ''}${btn}</div>`;
  const video = /\.(mp4|webm|mov)(\?|#|$)/i.test(m.url);
  return `<div class="clip${hide}">${video ? '<video id="mel" playsinline></video>' : '<audio id="mel"></audio><div class="listen">Listen to the clip…</div>'}${btn}</div>`;
}
function startMedia(m) {
  if (!m) return;
  const box = document.querySelector('.clip'); if (!box) return;
  const play = () => {
    if (box.dataset.yt) {
      clearTimeout(box._t); const cb = box.querySelector('.clipBox'); cb.classList.remove('ended');
      const q = new URLSearchParams({ autoplay: 1, start: m.start || 0, rel: 0, playsinline: 1, modestbranding: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, cc_load_policy: 0 });
      if (m.end) q.set('end', m.end);
      $('ytf').src = 'https://www.youtube-nocookie.com/embed/' + box.dataset.yt + '?' + q + '&_=' + Date.now();
      // when the excerpt is over, hide the player so nobody can see what comes next or the suggested videos
      if (m.end > (m.start || 0)) box._t = setTimeout(() => { cb.classList.add('ended'); const f = $('ytf'); if (f) f.src = 'about:blank'; }, (m.end - (m.start || 0)) * 1000 + 1500);
      return;
    }
    const el = $('mel'); if (!el) return;
    if (!el.src) el.src = m.url;
    el.currentTime = m.start || 0;
    el.ontimeupdate = () => { if (m.end && el.currentTime >= m.end) el.pause(); };
    const p = el.play(); if (p && p.catch) p.catch(() => {});
  };
  $('replay').onclick = play;
  play();
}

// ---------- built-in New Year tune ("Jingle Bells", public domain) played with WebAudio ----------
const Synth = (() => {
  const E = 64, G = 67, C = 60, D = 62, F = 65;
  const bars = [
    [[E, 1], [E, 1], [E, 2]], [[E, 1], [E, 1], [E, 2]], [[E, 1], [G, 1], [C, 1.5], [D, .5]], [[E, 4]],
    [[F, 1], [F, 1], [F, 1.5], [F, .5]], [[F, 1], [E, 1], [E, 1], [E, .5], [E, .5]], [[E, 1], [D, 1], [D, 1], [E, 1]], [[D, 2], [G, 2]],
    [[E, 1], [E, 1], [E, 2]], [[E, 1], [E, 1], [E, 2]], [[E, 1], [G, 1], [C, 1.5], [D, .5]], [[E, 4]],
    [[F, 1], [F, 1], [F, 1.5], [F, .5]], [[F, 1], [E, 1], [E, 1], [E, .5], [E, .5]], [[G, 1], [G, 1], [F, 1], [D, 1]], [[C, 4]]
  ];
  const roots = [48, 48, 48, 48, 53, 48, 55, 55, 48, 48, 48, 48, 53, 48, 55, 48];
  const EV = [];
  bars.forEach((bar, bi) => {
    let b = bi * 4; bar.forEach(([m, d]) => { EV.push({ b, m, d, k: 'm' }); b += d; });
    EV.push({ b: bi * 4, m: roots[bi], d: 2, k: 'b' }, { b: bi * 4 + 2, m: roots[bi], d: 2, k: 'b' });
  });
  EV.sort((x, y) => x.b - y.b);
  const LOOP = 66, beat = 60 / 124;
  let ctx = null, master = null, timer = null, base = 0, idx = 0, vol = 0.3;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function tone(type, f, when, amp, decay) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(amp, when + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
    o.connect(g); g.connect(master); o.start(when); o.stop(when + decay + 0.05);
  }
  function voice(e, when) {
    if (e.k === 'b') return tone('triangle', hz(e.m), when, 0.28, Math.max(0.5, e.d * beat));
    const f = hz(e.m + 12), d = Math.max(0.35, e.d * beat * 1.6); // music-box / bell colour
    tone('sine', f, when, 0.5, d); tone('sine', f * 2, when, 0.15, d * 0.5); tone('sine', f * 3.01, when, 0.06, d * 0.25);
  }
  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination); base = ctx.currentTime + 0.15; idx = 0; return true;
  }
  function pump() {
    if (!ctx || ctx.state !== 'running') return;
    for (;;) {
      const e = EV[idx], t = base + e.b * beat;
      if (t > ctx.currentTime + 0.6) break;
      if (t >= ctx.currentTime - 0.05) voice(e, t);
      if (++idx >= EV.length) { idx = 0; base += LOOP * beat; }
    }
  }
  return {
    play(v) { vol = v; if (!ensure()) return; master.gain.value = vol * 0.7; if (ctx.state === 'suspended') ctx.resume(); if (!timer) timer = setInterval(pump, 120); pump(); },
    pause() { clearInterval(timer); timer = null; if (ctx && ctx.state === 'running') ctx.suspend(); },
    setVol(v) { vol = v; if (master) master.gain.value = v * 0.7; },
    state() { return ctx ? ctx.state : 'none'; }
  };
})();

// ---------- background music: uploaded track / quiz-music.mp3 if present, otherwise the built-in tune ----------
const Bgm = (() => {
  const a = new Audio(); a.loop = true; a.preload = 'none';
  let mode = null, started = false, ducked = false, muted = localStorage.getItem('qmuted') === '1';
  let vol = parseFloat(localStorage.getItem('qvol')); if (!(vol >= 0 && vol <= 1)) vol = 0.3;
  const sync = () => {
    if (!mode) return;
    const want = started && !ducked && !muted && vol > 0;
    if (mode === 'file') {
      a.volume = vol; a.muted = muted;
      if (want) { if (a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); } } else if (!a.paused) a.pause();
    } else { Synth.setVol(vol); if (want) Synth.play(vol); else Synth.pause(); }
  };
  const ui = () => { const b = $('bgmBtn'), r = $('bgmVol'); if (!b || !r) return; b.hidden = r.hidden = !mode; b.textContent = muted ? '\u{1F507}' : '\u{1F50A}'; r.value = Math.round(vol * 100); };
  fetch('/api/settings').then(r => r.json()).catch(() => ({}))
    .then(st => { const src = (st && st.bgm) || 'quiz-music.mp3'; return fetch(src, { method: 'HEAD' }).then(r => { if (r.ok && /audio|mpeg|octet/.test(r.headers.get('content-type') || 'audio')) { mode = 'file'; a.src = src; } else mode = 'synth'; }); })
    .catch(() => { mode = 'synth'; })
    .then(() => { ui(); sync(); });
  document.addEventListener('click', sync);
  window.addEventListener('DOMContentLoaded', () => {
    if ($('bgmBtn')) $('bgmBtn').onclick = () => { muted = !muted; localStorage.setItem('qmuted', muted ? '1' : '0'); ui(); sync(); };
    if ($('bgmVol')) $('bgmVol').oninput = e => { vol = +e.target.value / 100; localStorage.setItem('qvol', vol); if (muted && vol > 0) { muted = false; localStorage.setItem('qmuted', '0'); } ui(); sync(); };
  });
  return { start() { started = true; ui(); sync(); }, duck(v) { ducked = v; sync(); }, info() { return { mode, started, ducked, muted, vol, ctx: Synth.state() }; } };
})();
