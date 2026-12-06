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
  return (before.length ? '<div class="qctx">' + paras(before) + '</div>' : '') + '<h2 class="qtext">' + esc(main) + '</h2>' + (after.length ? '<div class="qnote">' + paras(after) + '</div>' : '');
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
    el.onerror = () => { if (!box.querySelector('.clipErr')) box.insertAdjacentHTML('afterbegin', '<div class="listen clipErr">The clip could not be loaded.</div>'); };
    el.currentTime = m.start || 0;
    el.ontimeupdate = () => { if (m.end && el.currentTime >= m.end) el.pause(); };
    const p = el.play(); if (p && p.catch) p.catch(() => {});
  };
  $('replay').onclick = play;
  play();
}

// ---------- background music: only if the host uploaded a track in the dashboard ----------
const Bgm = (() => {
  const a = new Audio(); a.loop = true; a.preload = 'none';
  let ready = false, started = false, ducked = false, muted = localStorage.getItem('qmuted') === '1';
  let vol = parseFloat(localStorage.getItem('qvol')); if (!(vol >= 0 && vol <= 1)) vol = 0.3;
  const sync = () => {
    if (!ready) return;
    a.volume = vol; a.muted = muted;
    const want = started && !ducked && !muted && vol > 0;
    if (want) { if (a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); } } else if (!a.paused) a.pause();
  };
  const ui = () => { const b = $('bgmBtn'), r = $('bgmVol'); if (!b || !r) return; b.hidden = r.hidden = !ready; b.textContent = muted ? '\u{1F507}' : '\u{1F50A}'; r.value = Math.round(vol * 100); };
  fetch('/api/settings').then(r => r.json()).catch(() => ({}))
    .then(st => { if (st && st.bgm) { a.src = st.bgm; ready = true; } })
    .then(() => { ui(); sync(); });
  document.addEventListener('click', sync);
  window.addEventListener('DOMContentLoaded', () => {
    if ($('bgmBtn')) $('bgmBtn').onclick = () => { muted = !muted; localStorage.setItem('qmuted', muted ? '1' : '0'); ui(); sync(); };
    if ($('bgmVol')) $('bgmVol').oninput = e => { vol = +e.target.value / 100; localStorage.setItem('qvol', vol); if (muted && vol > 0) { muted = false; localStorage.setItem('qmuted', '0'); } ui(); sync(); };
  });
  return { start() { started = true; ui(); sync(); }, duck(v) { ducked = v; sync(); }, info() { return { ready, started, ducked, muted, vol }; } };
})();
