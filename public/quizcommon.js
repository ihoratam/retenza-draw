// Shared by the live quiz page and the shared-link page
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

// ---------- clips (YouTube link or audio/video file) ----------
function ytId(u) { const m = String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/); return m ? m[1] : null; }
function mediaHtml(m) {
  if (!m) return '';
  const hide = m.audioOnly ? ' hideVid' : '', id = ytId(m.url), btn = '<button id="replay" class="btn-ghost small">&#8635; Replay</button>';
  if (id) return `<div class="clip${hide}" data-yt="${id}"><div class="clipBox"><iframe id="ytf" allow="autoplay; encrypted-media" allowfullscreen referrerpolicy="origin"></iframe></div>${m.audioOnly ? '<div class="listen">Listen to the clip…</div>' : ''}${btn}</div>`;
  const video = /\.(mp4|webm|mov)(\?|#|$)/i.test(m.url);
  return `<div class="clip${hide}">${video ? '<video id="mel" playsinline></video>' : '<audio id="mel"></audio><div class="listen">Listen to the clip…</div>'}${btn}</div>`;
}
function startMedia(m) {
  if (!m) return;
  const box = document.querySelector('.clip'); if (!box) return;
  const play = () => {
    if (box.dataset.yt) {
      const q = new URLSearchParams({ autoplay: 1, start: m.start || 0, rel: 0, playsinline: 1, modestbranding: 1 });
      if (m.end) q.set('end', m.end);
      $('ytf').src = 'https://www.youtube-nocookie.com/embed/' + box.dataset.yt + '?' + q + '&_=' + Date.now();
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

// ---------- background music (optional: put a file named quiz-music.mp3 into public/) ----------
const Bgm = (() => {
  const a = new Audio(); a.loop = true; a.preload = 'none';
  let ok = false, ducked = false, muted = localStorage.getItem('qmuted') === '1';
  let vol = parseFloat(localStorage.getItem('qvol')); if (!(vol >= 0 && vol <= 1)) vol = 0.3;
  const sync = () => {
    a.volume = vol; a.muted = muted;
    const want = ok && !ducked && !muted;
    if (want && a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); } else if (!want && !a.paused) a.pause();
  };
  const ui = () => { const b = $('bgmBtn'), r = $('bgmVol'); if (!b || !r) return; b.hidden = r.hidden = !ok; b.textContent = muted ? '\u{1F507}' : '\u{1F50A}'; r.value = Math.round(vol * 100); };
  fetch('/api/settings').then(r => r.json()).catch(() => ({}))
    .then(st => { const src = (st && st.bgm) || 'quiz-music.mp3'; return fetch(src, { method: 'HEAD' }).then(r => { ok = r.ok && /audio|mpeg|octet/.test(r.headers.get('content-type') || 'audio'); if (ok) a.src = src; ui(); sync(); }); })
    .catch(() => {});
  document.addEventListener('click', sync);
  window.addEventListener('DOMContentLoaded', () => {
    if ($('bgmBtn')) $('bgmBtn').onclick = () => { muted = !muted; localStorage.setItem('qmuted', muted ? '1' : '0'); ui(); sync(); };
    if ($('bgmVol')) $('bgmVol').oninput = e => { vol = +e.target.value / 100; localStorage.setItem('qvol', vol); if (muted && vol > 0) { muted = false; localStorage.setItem('qmuted', '0'); } ui(); sync(); };
  });
  return { start() { ui(); sync(); }, duck(v) { ducked = v; sync(); } };
})();
