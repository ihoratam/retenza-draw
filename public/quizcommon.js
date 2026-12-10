// Shared by the live quiz page and the shared-link page
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const tr = s => (window.T ? window.T(s) : s); // the dashboard has no language switch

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
const fmtT = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function mediaHtml(m, kind) {
  if (!m) return '';
  const id = ytId(m.url), video = !id && /\.(mp4|webm|mov)(\?|#|$)/i.test(m.url);
  const audioMode = !!m.audioOnly || (!id && !video); // an audio file always gets the audio card
  const title = tr(kind === 'melody' ? 'Listen to the melody' : 'Listen to the clip');
  const card = audioMode ? `<div class="audioCard"><div class="eq off" id="eq"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="audInfo"><div class="audTitle">${title}</div><div class="audSub" id="audSub">${tr('Starting…')}</div><div class="audBar" id="audBar"><i id="audFill"></i></div></div></div>` : '';
  const btn = audioMode ? '<button id="replay" class="btn-primary small">&#8635; ' + tr('Play again ↻').replace(' ↻', '') + '</button>' : '<button id="replay" class="btn-ghost small">&#8635; ' + tr('Replay') + '</button>';
  const hide = audioMode ? ' hideVid' : '';
  if (id) return `<div class="clip${hide}" data-yt="${id}"><div class="clipBox"><iframe id="ytf" allow="autoplay; encrypted-media" referrerpolicy="origin" tabindex="-1"></iframe><div class="clipTop"></div><div class="clipShield" data-end="${esc(tr('Clip finished'))}"></div></div>${card}${btn}</div>`;
  return `<div class="clip${hide}">${video ? '<video id="mel" playsinline></video>' : '<audio id="mel"></audio>'}${card}${btn}</div>`;
}
function startMedia(m, onStarted) {
  if (!m) return;
  const box = document.querySelector('.clip'); if (!box) return;
  const yt = box.dataset.yt, start = m.start || 0, dur = m.end > start ? m.end - start : 0;
  let tick = null, started = false, ytPlayAt = 0;
  const fireStart = () => { if (!started) { started = true; if (onStarted) onStarted(); } };
  // shows what is going on in the audio card; returns false when the card is gone (the question changed)
  const ui = (state, elapsed, total) => {
    const eq = $('eq'), sub = $('audSub'), fill = $('audFill'), bar = $('audBar');
    if (!eq) return !!$('replay');
    eq.classList.toggle('off', state !== 'playing');
    sub.textContent = state === 'playing' ? tr('Playing…') + ' ' + fmtT(elapsed) + (total ? ' / ' + fmtT(total) : '') : tr(state === 'done' ? 'Clip finished — press “Play again” to hear it once more' : state === 'blocked' ? 'Press “Play again” to start the sound' : 'Starting…');
    bar.classList.toggle('indet', state === 'playing' && !total);
    fill.style.width = (state === 'done' ? 100 : total && state === 'playing' ? Math.min(100, elapsed / total * 100) : 0) + '%';
    return true;
  };
  const play = () => {
    clearInterval(tick); clearTimeout(box._t); ui('starting', 0, dur);
    if (yt) {
      const cb = box.querySelector('.clipBox'); cb.classList.remove('ended');
      const q = new URLSearchParams({ enablejsapi: 1, origin: location.origin, autoplay: 1, start, rel: 0, playsinline: 1, modestbranding: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, cc_load_policy: 0 });
      if (m.end) q.set('end', m.end);
      $('ytf').src = 'https://www.youtube-nocookie.com/embed/' + yt + '?' + q + '&_=' + Date.now();
      // ask the player to tell us when it really plays, so the answer clock can start at that moment
      if (!box._ytListen) {
        box._ytListen = true;
        const onMsg = ev => {
          if (!$('ytf')) { window.removeEventListener('message', onMsg); return; }
          try { if (!/youtube(-nocookie)?\.com$/.test(new URL(ev.origin).hostname)) return; } catch { return; }
          let d; try { d = JSON.parse(ev.data); } catch { return; }
          const st = d.event === 'onStateChange' ? d.info : (d.event === 'infoDelivery' && d.info ? d.info.playerState : undefined);
          if (st === 1) { if (!ytPlayAt) ytPlayAt = Date.now(); fireStart(); }
          // the video cannot be played here (removed, private, embedding not allowed): do not keep the player waiting
          if (d.event === 'onError') { clearInterval(tick); if (!box.querySelector('.clipErr')) box.insertAdjacentHTML('afterbegin', '<div class="listen clipErr">' + tr('The clip could not be loaded.') + '</div>'); fireStart(); }
        };
        window.addEventListener('message', onMsg);
      }
      ytPlayAt = 0;
      const hs = setInterval(() => { const f = $('ytf'); if (!f || started) return clearInterval(hs); try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch {} }, 400);
      setTimeout(() => clearInterval(hs), 8000);
      // when the excerpt is over, hide the player so nobody can see what comes next or the suggested videos
      if (dur) box._t = setTimeout(() => { cb.classList.add('ended'); const f = $('ytf'); if (f) f.src = 'about:blank'; }, dur * 1000 + 1500);
      const t0 = Date.now() + 1200; // the player needs a moment to start
      tick = setInterval(() => {
        const base = ytPlayAt || (started ? t0 : 0);
        if (!base) return;
        const e = (Date.now() - base) / 1000;
        if (e < 0) return;
        if (dur && e >= dur) { clearInterval(tick); ui('done', dur, dur); return; }
        if (!ui('playing', e, dur)) clearInterval(tick);
      }, 250);
      return;
    }
    const el = $('mel'); if (!el) return;
    if (!el.src) el.src = m.url;
    el.onerror = () => { clearInterval(tick); if (!box.querySelector('.clipErr')) box.insertAdjacentHTML('afterbegin', '<div class="listen clipErr">' + tr('The clip could not be loaded.') + '</div>'); fireStart(); };
    el.preload = 'auto';
    const seek = () => { if (start) el.currentTime = start; };
    if (el.readyState >= 1) seek(); else el.addEventListener('loadedmetadata', seek, { once: true });
    el.onended = () => { clearInterval(tick); ui('done', 0, 0); };
    // the clock starts when the sound really moves on, not when the browser merely says it plays (it may still be loading)
    const moved = () => { if (el.currentTime > start + 0.15) { el.removeEventListener('timeupdate', moved); fireStart(); } };
    el.addEventListener('timeupdate', moved);
    const run = () => {
      tick = setInterval(() => {
        const end = m.end || (isFinite(el.duration) ? el.duration : 0), total = end > start ? end - start : 0;
        if (m.end && el.currentTime >= m.end) { el.pause(); clearInterval(tick); ui('done', total, total); return; }
        if (!el.paused && !ui('playing', el.currentTime - start, total)) { clearInterval(tick); el.pause(); }
      }, 250);
    };
    const p = el.play();
    if (p && p.then) p.then(run).catch(() => ui('blocked', 0, dur)); else run();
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
