// Quiz module: quiz storage, builder API, shareable link quizzes with results.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const store = require('./store');
const TreeGeo = require('./public/treegeo.js');

const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
function sanitize(q) {
  const questions = (Array.isArray(q.questions) ? q.questions : []).slice(0, 100).map(x => {
    const type = x.type === 'text' ? 'text' : 'choice';
    const out = {
      type, text: str(x.text, 500),
      image: typeof x.image === 'string' && x.image.startsWith('data:image/') && x.image.length < 700000 ? x.image : '',
      time: Math.min(120, Math.max(5, parseInt(x.time) || 20)),
      options: [], correct: 0, answers: []
    };
    const m = x.media;
    if (m && typeof m.url === 'string' && /^(\/media\/[\w.\-]+|https?:\/\/\S+)$/.test(m.url.trim()) && m.url.length < 400) {
      out.media = { url: m.url.trim(), start: Math.min(7200, Math.max(0, parseInt(m.start) || 0)), end: Math.min(7200, Math.max(0, parseInt(m.end) || 0)), audioOnly: !!m.audioOnly };
    }
    if (out.media && (x.kind === 'movie' || x.kind === 'melody')) out.kind = x.kind;
    if (type === 'choice') {
      out.options = (Array.isArray(x.options) ? x.options : []).map(o => str(o, 100)).filter(Boolean).slice(0, 6);
      out.correct = Math.min(Math.max(0, parseInt(x.correct) || 0), Math.max(0, out.options.length - 1));
    } else {
      out.answers = (Array.isArray(x.answers) ? x.answers : []).map(a => str(a, 60)).filter(Boolean).slice(0, 10);
    }
    return out;
  }).filter(x => x.text && (x.type === 'choice' ? x.options.length >= 2 : x.answers.length >= 1));
  return { title: str(q.title, 80) || 'Untitled quiz', description: str(q.description, 200), questions };
}

const norm = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[.,!?;:"'«»()]/g, '').replace(/\s+/g, ' ').trim();

// Returns a promise that resolves when the stored data is loaded; start listening only after that.
// Ready translations of the quiz texts: { original: [Russian, English] }. A text that was edited or added later
// has no entry and is shown as the author wrote it. Answers are checked by option number, so scoring is the same.
const TRANSLATIONS = require('./translations.json');
const translator = lang => {
  const i = lang === 'ru' ? 0 : lang === 'en' ? 1 : -1;
  return s => (i >= 0 && s && Object.prototype.hasOwnProperty.call(TRANSLATIONS, s.trim()) ? TRANSLATIONS[s.trim()][i] : s);
};

module.exports = function attach(app, io, ADMIN_CODE) {
  let quizzes = [], results = [], settings = {};
  const attempts = new Map(); // quiz attempts; unfinished ones are stored, so a restart does not give a second try

  // writes go through one queue so they never overlap; callers can await the result
  let chain = Promise.resolve();
  const persist = (key, value) => {
    const snapshot = JSON.stringify(value);
    const p = chain.then(() => store.set(key, snapshot));
    chain = p.catch(() => {});
    return p;
  };
  const saveQuizzes = () => persist('quizzes', quizzes);
  const saveSettings = () => persist('settings', settings);
  const saveResults = () => persist('results', results.slice(-20000)).catch(e => console.error('[quiz] results save failed:', e.message));
  let attemptsPending = false;
  function saveAttempts() {
    if (attemptsPending) return;
    attemptsPending = true; // several changes close together become one write
    setTimeout(() => {
      attemptsPending = false;
      persist('attempts', [...attempts.values()].filter(a => !a.done).map(({ quiz, ...a }) => ({ ...a, quizId: quiz.id })))
        .catch(e => console.error('[quiz] attempts save failed:', e.message));
    }, 500);
  }
  // "Ivan Petrenko", "petrenko  ivan" and the same browser are the same person
  const nameKey = n => String(n).toLowerCase().replace(/ё/g, 'е').split(/\s+/).filter(Boolean).sort().join(' ');
  const samePerson = (x, pid, name) => (!!pid && x.pid === pid) || nameKey(x.name) === nameKey(name);
  const fail = (res, e) => { console.error('[quiz] storage error:', e.message); res.status(500).json({ error: 'Could not save to storage. Try again.' }); };

  // Quizzes bundled in the repo (seed/*.json) are added if missing, except ones the host deleted.
  async function addSeeds() {
    let changed = false;
    try {
      for (const f of fs.readdirSync(path.join(__dirname, 'seed')).filter(f => f.endsWith('.json'))) {
        const q = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed', f), 'utf8'));
        if (q.id && !quizzes.some(x => x.id === q.id) && !(settings.deleted || []).includes(q.id)) { quizzes.push({ id: q.id, active: q.active === true, ...sanitize(q) }); changed = true; }
      }
    } catch (e) { if (e.code !== 'ENOENT') console.error('[quiz] seed failed:', e.message); }
    if (changed) await saveQuizzes();
  }

  async function init() {
    await store.init();
    const q = await store.get('quizzes'), r = await store.get('results'), s = await store.get('settings');
    quizzes = Array.isArray(q) ? q : []; results = Array.isArray(r) ? r : []; settings = s && typeof s === 'object' ? s : {};
    await addSeeds();
    const t = await store.get('tree');
    if (t && typeof t === 'object') tree = { orn: t.orn || [], wish: t.wish || [], thanks: t.thanks || [], floor: t.floor || 0 };
    // the earlier draft added made-up example cards (marked by a tiny "at" value): the activity starts clean
    tree.wish = tree.wish.filter(x => x.at > 1e9); tree.thanks = tree.thanks.filter(x => x.at > 1e9);
    // ornaments from the single-picture tree had (x, y) in its 612 x 680 box, where the picture took the middle 82.3 % of the width
    for (const o of tree.orn) if (o.u == null) { o.u = Math.min(1, Math.max(0, ((o.x ?? 0.5) - 0.0886) / 0.8229)); o.v = o.y ?? 0.5; delete o.x; delete o.y; delete o.slotId; }
    const w = await store.get('wheel');
    if (w && Array.isArray(w.prizes)) wheel = { prizes: w.prizes, spins: Array.isArray(w.spins) ? w.spins : [], allowed: Array.isArray(w.allowed) ? w.allowed : [] };
    const v = await store.get('vote');
    if (v && typeof v === 'object') vote = { people: Array.isArray(v.people) ? v.people : [], votes: Array.isArray(v.votes) ? v.votes : [], seeded: v.seeded || 0, history: v.history && typeof v.history === 'object' ? v.history : {} };
    // once: the test accounts and the integrator are not candidates (the host can show them again in the dashboard)
    if (!vote.seeded) { vote.seeded = 1; for (const p of vote.people) if (['ihor test ihor test', 'rp test', 'ivan osotov'].includes(p.name.toLowerCase())) p.hidden = true; await persist('vote', vote); }
    TreeGeo.settle(tree.orn, tree.orn.length, tree.floor); // anything off the branches of the current picture or too close to another one moves a little
    await persist('tree', tree);
    for (const { quizId, ...x } of (await store.get('attempts')) || []) {
      const q = quizzes.find(z => z.id === quizId);
      if (q && x.qi < q.questions.length) attempts.set(x.aid, { ...x, quiz: JSON.parse(JSON.stringify(q)) });
    }
    // one-off: remove the entries of the load test (only those made before it finished)
    const kept = results.filter(x => !(x.at < 1796640115930 && /^LOADTEST \d\d$/.test(x.name)));
    if (kept.length !== results.length) { console.log(`[quiz] removed ${results.length - kept.length} load-test result(s)`); results = kept; await persist('results', results); }
    console.log(`[quiz] loaded ${quizzes.length} quiz(es), ${results.length} result(s)`);
  }

  const isAdmin = req => req.get('x-admin-code') === ADMIN_CODE;
  const guard = (req, res, next) => (isAdmin(req) ? next() : res.status(403).json({ error: 'Wrong admin code' }));
  const json = express.json({ limit: '5mb' });
  const raw = express.raw({ type: () => true, limit: '40mb' });

  // ---------- uploaded clips and background music ----------
  const EXT = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/webm': 'weba', 'audio/x-aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const mimeOf = req => String(req.get('content-type') || '').split(';')[0].toLowerCase();
  // Clips are kept in memory, so a player does not wait for the database. The host's clips are loaded in advance.
  const MEDIA_LIMIT = 200 * 1024 * 1024; // the free server has 512 MB
  const mediaCache = new Map(); // name -> { m, loading }, the least recently used first
  function loadMedia(name) {
    let e = mediaCache.get(name);
    if (e) { mediaCache.delete(name); mediaCache.set(name, e); return e.loading; } // players asking together share one read
    e = { m: null };
    e.loading = store.getMedia(name).then(m => {
      if (!m) { mediaCache.delete(name); return null; }
      e.m = m;
      let total = 0; mediaCache.forEach(x => { total += x.m ? x.m.data.length : 0; });
      for (const [k, x] of mediaCache) { if (total <= MEDIA_LIMIT) break; if (x !== e && x.m) { total -= x.m.data.length; mediaCache.delete(k); } }
      return m;
    }, err => { mediaCache.delete(name); throw err; });
    mediaCache.set(name, e);
    return e.loading;
  }
  let warming = Promise.resolve();
  function warmMedia() {
    if (!process.env.DATABASE_URL) return;
    warming = warming.then(async () => {
      let total = 0;
      for (const q of quizzes.filter(z => z.active)) for (const x of q.questions) {
        const u = x.media && x.media.url;
        if (!u || !u.startsWith('/media/') || total > MEDIA_LIMIT) continue;
        const m = await loadMedia(u.slice(7));
        if (m) total += m.data.length;
      }
      if (total) console.log(`[media] ${Math.round(total / 1e6)} MB of clips ready in memory`);
    }).catch(e => console.error('[media] preload failed:', e.message));
  }
  if (!process.env.DATABASE_URL) app.use('/media', express.static(store.MEDIA_DIR));
  else {
    // media stored in the database, served with Range support so audio/video can start at a given second
    app.get('/media/:name', async (req, res) => {
      const name = req.params.name;
      if (!/^[\w.\-]+$/.test(name)) return res.sendStatus(404);
      try {
        const m = await loadMedia(name);
        if (!m) return res.sendStatus(404);
        const buf = m.data, size = buf.length;
        res.set({ 'Content-Type': m.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' });
        const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (rg) {
          let start = rg[1] === '' ? Math.max(0, size - parseInt(rg[2] || '0')) : parseInt(rg[1]);
          let end = rg[1] === '' || rg[2] === '' ? size - 1 : Math.min(parseInt(rg[2]), size - 1);
          if (start > end || start >= size) return res.status(416).set('Content-Range', `bytes */${size}`).end();
          return res.status(206).set({ 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 }).end(buf.subarray(start, end + 1));
        }
        res.set('Content-Length', size).end(buf);
      } catch (e) { console.error('[media]', e.message); res.sendStatus(500); }
    });
  }
  app.post('/api/media', guard, raw, async (req, res) => {
    const mime = mimeOf(req), ext = EXT[mime];
    if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Unsupported file. Use mp3, m4a, wav, ogg, mp4 or webm (max 40 MB).' });
    try {
      const name = crypto.randomBytes(8).toString('hex') + '.' + ext;
      await store.putMedia(name, mime, req.body);
      res.json({ url: '/media/' + name });
    } catch (e) { fail(res, e); }
  });

  // tells the builder whether a clip link will play: a YouTube video that allows embedding, or a direct audio/video file
  async function checkDirect(u) {
    let url; try { url = new URL(u); } catch { return { ok: false, reason: 'This is not a valid link.' }; }
    const h = url.hostname.toLowerCase();
    if (!/^https?:$/.test(url.protocol) || /^(localhost|.*\.local|.*\.internal)$/.test(h) || /^(\[|127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)) return { ok: false, reason: 'This address cannot be used.' };
    try {
      const r = await fetch(u, { headers: { Range: 'bytes=0-1' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
      const ct = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      try { if (r.body) await r.body.cancel(); } catch {}
      if (!r.ok && r.status !== 206) return { ok: false, reason: 'The site answered with an error (' + r.status + ').' };
      if (/^(audio|video)\//.test(ct) || (ct === 'application/octet-stream' && /\.(mp3|m4a|wav|ogg|mp4|webm|mov)(\?|#|$)/i.test(u))) return { ok: true, kind: 'file', title: ct };
      if (ct === 'text/html') return { ok: false, reason: 'This link is a web page, not an audio/video file. Use a YouTube link, a direct link to an .mp3 / .mp4 file, or upload the file.' };
      return { ok: false, reason: 'This link is not an audio/video file (' + (ct || 'unknown type') + ').' };
    } catch { return { ok: null, reason: 'Could not reach this link.' }; }
  }
  const linkCheck = async (req, res) => {
    const u = String(req.query.url || '').trim();
    if (!u || u.startsWith('/media/')) return res.json({ ok: null, reason: '' });
    if (typeof fetch !== 'function') return res.json({ ok: null, reason: 'Could not check this link' });
    if (!/^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//i.test(u)) return res.json(await checkDirect(u));
    try {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(u), { signal: AbortSignal.timeout(8000) });
      if (r.ok) { const d = await r.json().catch(() => ({})); return res.json({ ok: true, kind: 'youtube', title: d.title || '' }); }
      if (r.status === 401 || r.status === 403) return res.json({ ok: false, reason: 'The owner has disabled embedding for this video. It will not play in the quiz. Pick another video or upload a file.' });
      if (r.status === 404) return res.json({ ok: false, reason: 'Video not found, or it is private.' });
      res.json({ ok: null, reason: 'Could not check this link' });
    } catch { res.json({ ok: null, reason: 'Could not check this link' }); }
  };
  app.get('/api/link-check', guard, linkCheck);
  app.get('/api/yt-check', guard, linkCheck);

  // ---------- quizzes ----------
  app.get('/api/admin-check', guard, (req, res) => res.json({ ok: true, storage: store.usingDb() ? 'database' : 'files' }));
  app.get('/api/quizzes', (req, res) => res.json(quizzes.map(q => ({ id: q.id, title: q.title, description: q.description, count: q.questions.length, active: !!q.active }))));
  app.get('/api/quizzes/:id', guard, (req, res) => {
    const q = quizzes.find(x => x.id === req.params.id);
    q ? res.json(q) : res.status(404).json({ error: 'Not found' });
  });
  app.post('/api/quizzes', guard, json, async (req, res) => {
    const q = { id: crypto.randomUUID(), active: false, ...sanitize(req.body || {}) };
    if (!q.questions.length) return res.status(400).json({ error: 'Add at least one complete question' });
    quizzes.push(q);
    try { await saveQuizzes(); warmMedia(); res.json(q); } catch (e) { quizzes = quizzes.filter(x => x !== q); fail(res, e); }
  });
  app.put('/api/quizzes/:id', guard, json, async (req, res) => {
    const i = quizzes.findIndex(x => x.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: 'Not found' });
    const q = { id: quizzes[i].id, active: !!quizzes[i].active, ...sanitize(req.body || {}) };
    if (!q.questions.length) return res.status(400).json({ error: 'Add at least one complete question' });
    const prev = quizzes[i]; quizzes[i] = q;
    try { await saveQuizzes(); warmMedia(); res.json(q); } catch (e) { quizzes[i] = prev; fail(res, e); }
  });
  app.delete('/api/quizzes/:id', guard, async (req, res) => {
    const id = req.params.id; quizzes = quizzes.filter(x => x.id !== id);
    settings.deleted = [...new Set([...(settings.deleted || []), id])].slice(-200); // so a bundled quiz does not come back
    try { await saveQuizzes(); await saveSettings(); res.json({ ok: true }); } catch (e) { fail(res, e); }
  });
  app.post('/api/quizzes/:id/active', guard, json, async (req, res) => {
    const q = quizzes.find(x => x.id === req.params.id);
    if (!q) return res.status(404).json({ error: 'Not found' });
    const prev = q.active; q.active = !!(req.body && req.body.active);
    try { await saveQuizzes(); warmMedia(); res.json({ id: q.id, active: q.active }); } catch (e) { q.active = prev; fail(res, e); }
  });

  // ---------- background music (uploaded in the dashboard) ----------
  app.get('/api/settings', (req, res) => res.json({ bgm: settings.bgm || null }));
  app.post('/api/settings/bgm', guard, raw, async (req, res) => {
    const mime = mimeOf(req), ext = EXT[mime];
    if (!ext || !mime.startsWith('audio/') || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Upload an audio file (mp3, m4a, wav or ogg, max 40 MB).' });
    try {
      const name = 'bgm-' + crypto.randomBytes(6).toString('hex') + '.' + ext;
      await store.putMedia(name, mime, req.body);
      settings.bgm = '/media/' + name; await saveSettings(); res.json({ bgm: settings.bgm });
    } catch (e) { fail(res, e); }
  });
  app.delete('/api/settings/bgm', guard, async (req, res) => { settings.bgm = null; try { await saveSettings(); res.json({ ok: true }); } catch (e) { fail(res, e); } });

  // ---------- results ----------
  const board = quizId => {
    const best = new Map();
    results.filter(x => x.quizId === quizId).forEach(x => {
      const k = x.name.toLowerCase(), b = best.get(k);
      if (!b || x.score > b.score || (x.score === b.score && (x.ms || 1e9) < (b.ms || 1e9))) best.set(k, x);
    });
    return [...best.values()].sort((a, b) => b.score - a.score || (a.ms || 1e9) - (b.ms || 1e9));
  };
  app.get('/api/quizzes/:id/results', guard, (req, res) => {
    res.json(results.filter(x => x.quizId === req.params.id).sort((a, b) => b.score - a.score || (a.ms || 1e9) - (b.ms || 1e9)));
  });
  app.delete('/api/quizzes/:id/results', guard, async (req, res) => {
    results = results.filter(x => x.quizId !== req.params.id);
    attempts.forEach((a, k) => { if (a.quiz.id === req.params.id) attempts.delete(k); }); saveAttempts(); // everybody may start again
    try { await persist('results', results.slice(-20000)); res.json({ ok: true }); } catch (e) { fail(res, e); }
  });

  // delete one result: that person may take the quiz again
  app.delete('/api/quizzes/:id/results/:rid', guard, async (req, res) => {
    const row = results.find(x => x.quizId === req.params.id && x.id === req.params.rid);
    if (!row) return res.status(404).json({ error: 'Not found' });
    results = results.filter(x => x !== row);
    attempts.forEach((a, k) => { if (a.quiz.id === row.quizId && samePerson(a, row.pid, row.name)) attempts.delete(k); }); saveAttempts();
    try { await persist('results', results.slice(-20000)); res.json({ ok: true }); } catch (e) { fail(res, e); }
  });

  // ---------- solo play through a shared link: the server keeps the answers, the browser only gets the questions ----------
  setInterval(() => { const old = Date.now() - 3 * 3600 * 1000; attempts.forEach((a, k) => { if (a.done && a.at < old) attempts.delete(k); }); }, 10 * 60 * 1000).unref();
  const summary = a => {
    const b = board(a.quiz.id), rank = b.findIndex(x => x.name.toLowerCase() === a.name.toLowerCase()) + 1;
    return { score: a.score, correct: a.correct, total: a.quiz.questions.length, rank, participants: b.length, leaderboard: b.slice(0, 10).map(x => ({ name: x.name, score: x.score, correct: x.correct, total: x.total })) };
  };
  function isCorrect(q, value) {
    if (q.type === 'choice') return Number.isInteger(value) && value === q.correct;
    return typeof value === 'string' && q.answers.some(a => norm(a) === norm(value));
  }
  // with a clip, the answer clock starts when the sound really starts (the browser tells us); if it never does, after 40 s anyway
  // (a slow connection may need a while to load a video; the browser starts the clock at once if the clip fails)
  const CLIP_WAIT = 40000;
  const clockOf = (a, q) => { if (q.media && !a.t0 && a.shownAt && Date.now() - a.shownAt > CLIP_WAIT) a.t0 = a.shownAt + CLIP_WAIT; };
  app.get('/api/play/attempt/:aid/question', (req, res) => {
    const a = attempts.get(req.params.aid);
    if (!a) return res.status(404).json({ error: 'Session expired' });
    if (a.done) return res.json({ done: true, ...summary(a) });
    const q = a.quiz.questions[a.qi];
    if (!a.shownAt) { a.shownAt = Date.now(); a.t0 = q.media ? 0 : a.shownAt; saveAttempts(); }
    clockOf(a, q);
    const tr = translator(req.query.lang);
    res.json({ index: a.qi + 1, total: a.quiz.questions.length, type: q.type, text: tr(q.text), image: q.image, options: q.options && q.options.map(tr), time: q.time, media: q.media || null, kind: q.kind || '',
      timeLeft: a.t0 ? Math.max(0, Math.ceil(q.time - (Date.now() - a.t0) / 1000)) : q.time, clockStarted: !!a.t0,
      // the next question's uploaded clip, so the browser can load it while this question is on screen (the file name says nothing)
      next: (() => { const n = a.quiz.questions[a.qi + 1], u = n && n.media && n.media.url; return u && u.startsWith('/media/') ? u : null; })() });
  });
  app.post('/api/play/attempt/:aid/started', (req, res) => {
    const a = attempts.get(req.params.aid);
    if (!a || a.done || !a.shownAt) return res.status(404).json({ error: 'Session expired' });
    const q = a.quiz.questions[a.qi]; clockOf(a, q);
    if (!a.t0) { a.t0 = Date.now(); saveAttempts(); }
    res.json({ timeLeft: Math.max(0, Math.ceil(q.time - (Date.now() - a.t0) / 1000)) });
  });
  app.post('/api/play/attempt/:aid/answer', json, (req, res) => {
    const a = attempts.get(req.params.aid);
    if (!a || a.done) return res.status(404).json({ error: 'Session expired' });
    if (!a.shownAt) return res.status(400).json({ error: 'Question not shown yet' });
    const q = a.quiz.questions[a.qi], now = Date.now();
    clockOf(a, q); if (!a.t0) a.t0 = now; // answered before the sound started: the clock starts now
    const ms = now - a.t0;
    let value = req.body ? req.body.value : null, answered = false, ok = false, gain = 0;
    if (ms <= q.time * 1000 + 1500 && value != null && value !== '') {
      if (q.type === 'choice') { value = parseInt(value); answered = value >= 0 && value < q.options.length; }
      else { value = str(value, 60); answered = value !== ''; }
      if (answered && isCorrect(q, value)) { ok = true; gain = 500 + Math.round(500 * Math.max(0, 1 - ms / (q.time * 1000))); }
    }
    a.score += gain; if (ok) a.correct++; a.totalMs += Math.min(ms, q.time * 1000);
    const out = { answered }; // right/wrong and points are not revealed during the quiz
    a.qi++; a.shownAt = 0; a.t0 = 0;
    if (a.qi >= a.quiz.questions.length) {
      a.done = true;
      results.push({ id: crypto.randomUUID(), quizId: a.quiz.id, pid: a.pid, name: a.name, telegram: a.telegram, score: a.score, correct: a.correct, total: a.quiz.questions.length, ms: a.totalMs, mode: 'solo', at: Date.now() });
      saveResults(); out.done = true; Object.assign(out, summary(a));
    }
    saveAttempts();
    res.json(out);
  });
  app.get('/api/play/:id', (req, res) => {
    const q = quizzes.find(x => x.id === req.params.id);
    if (!q) return res.status(404).json({ error: 'Quiz not found' });
    const tr = translator(req.query.lang);
    const pid = str(req.query.pid, 40);
    res.json({ taken: !!pid && results.some(x => x.quizId === q.id && x.pid === pid), id: q.id, title: tr(q.title), description: tr(q.description), count: q.questions.length, active: !!q.active, leaderboard: board(q.id).slice(0, 3).map(x => ({ name: x.name, score: x.score })) });
  });
  app.post('/api/play/:id/start', json, (req, res) => {
    const q = quizzes.find(x => x.id === req.params.id);
    if (!q) return res.status(404).json({ error: 'Quiz not found' });
    if (!q.active) return res.status(403).json({ error: 'This quiz is not active right now' });
    const name = str(req.body && req.body.name, 30);
    if (!/\S\s+\S/.test(name)) return res.status(400).json({ error: 'Enter your name and surname' });
    // one attempt per person: recognised by the browser and by the name and surname
    const pid = str(req.body.pid, 40);
    if (results.some(x => x.quizId === q.id && samePerson(x, pid, name))) return res.status(403).json({ error: 'You have already taken this quiz' });
    const open = [...attempts.values()].find(a => !a.done && a.quiz.id === q.id && samePerson(a, pid, name));
    if (open) return res.json({ aid: open.aid, total: open.quiz.questions.length }); // continue where it stopped
    const aid = crypto.randomBytes(12).toString('hex');
    attempts.set(aid, { pid, aid, quiz: JSON.parse(JSON.stringify(q)), name, telegram: str(req.body.telegram, 40), score: 0, correct: 0, totalMs: 0, qi: 0, shownAt: 0, t0: 0, done: false, at: Date.now() });
    saveAttempts();
    console.log(`[quiz solo] ${name} started "${q.title}"`);
    res.json({ aid, total: q.questions.length });
  });

  // ---------- mini games: open/close, one best result per player ----------
  const runs = new Map();
  setInterval(() => { const old = Date.now() - 3600 * 1000; runs.forEach((v, k) => { if (v.at < old) runs.delete(k); }); }, 10 * 60 * 1000).unref();
  function miniGame(key, GAME, flag, limit) {
    // the public leaderboard: names and best results only (no Telegram)
    const gameTop = () => results.filter(x => x.quizId === GAME).sort((a, b) => b.score - a.score || a.at - b.at).slice(0, 10).map(x => ({ name: x.name, score: x.score }));
    app.get(`/api/game/${key}`, (req, res) => res.json({ active: !!settings[flag], top: gameTop() }));
    app.post(`/api/game/${key}/active`, guard, json, async (req, res) => {
      const prev = settings[flag]; settings[flag] = !!(req.body && req.body.active);
      try { await saveSettings(); res.json({ active: settings[flag] }); } catch (e) { settings[flag] = prev; fail(res, e); }
    });
    app.post(`/api/game/${key}/start`, json, (req, res) => {
      if (!settings[flag]) return res.status(403).json({ error: 'The game is closed right now' });
      const name = str(req.body && req.body.name, 30);
      if (!/\S\s+\S/.test(name)) return res.status(400).json({ error: 'Enter your name and surname' });
      const token = crypto.randomBytes(12).toString('hex');
      runs.set(token, { key, name, telegram: str(req.body.telegram, 40), at: Date.now() });
      res.json({ token });
    });
    app.post(`/api/game/${key}/finish`, json, (req, res) => {
      const run = runs.get(String(req.body && req.body.token));
      if (!run || run.key !== key) return res.status(404).json({ error: 'Session expired' });
      runs.delete(String(req.body.token)); // one result per run
      const score = parseInt(req.body.score);
      if (!(score >= 0) || score > limit((Date.now() - run.at) / 1000)) return res.status(400).json({ error: 'Impossible score' });
      let row = results.find(x => x.quizId === GAME && x.name.toLowerCase() === run.name.toLowerCase());
      if (!row) { row = { id: crypto.randomUUID(), quizId: GAME, name: run.name, telegram: run.telegram, score, correct: 0, total: 0, attempts: 0, ms: 0, mode: 'game', at: Date.now() }; results.push(row); }
      row.attempts++;
      if (run.telegram) row.telegram = run.telegram;
      if (score > row.score) { row.score = score; row.at = Date.now(); }
      saveResults();
      res.json({ best: row.score, top: gameTop() });
    });
  }
  // sanity limits: one obstacle takes about a second; presents never give more than a few points per second
  // Draw & Guess has no results here, only the switch that shows or hides it (shown unless the host hid it)
  app.locals.drawOpen = () => settings.drawActive !== false;
  app.get('/api/game/draw', (req, res) => res.json({ active: app.locals.drawOpen() }));
  app.post('/api/game/draw/active', guard, json, async (req, res) => {
    const prev = settings.drawActive; settings.drawActive = !!(req.body && req.body.active);
    try { await saveSettings(); res.json({ active: settings.drawActive }); } catch (e) { settings.drawActive = prev; fail(res, e); }
  });
  miniGame('santa', 'santa-flight', 'santaActive', sec => sec / 0.9 + 1);
  miniGame('gifts', 'gift-catcher', 'giftsActive', sec => sec * 7 + 30);

  // ---------- Christmas tree: ornaments on the branches, garlands of wishes, board of thanks ----------
  // Ornament positions (u, v) are fractions (0..1) of the current tree picture, so they travel with the tree as it grows.
  // The lists below must match public/treeconfig.js.
  // Every item keeps an internal `owner` (a random id of the browser that created it). It is never sent to other people:
  // the author gets `can: true` for their own items, and the host (admin code) can change everything.
  const ORN = ['rp-gold', 'star', 'navy', 'bow', 'snow', 'green', 'red', 'navy-stripe', 'gift', 'retenza', 'rp-purple'];
  const CARD_COLORS = ['cream', 'champagne', 'yellow', 'sage', 'green', 'red', 'blue', 'peach'];
  const MAGNETS = ['star', 'tree', 'bow', 'snow', 'candy', 'bell', 'bauble', 'ginger'];
  // The tree grows through five pictures with the number of ornaments; public/treegeo.js knows their branches and
  // decides where an ornament may hang (the page uses the same file to show where it will land).
  let tree = { orn: [], wish: [], thanks: [], floor: 0 }; // floor: the picture the tree reached early because it was full
  const saveTree = () => persist('tree', tree);
  const newId = () => crypto.randomBytes(6).toString('hex');
  const ownerOf = req => str(req.get('x-owner'), 40);
  const canEdit = (req, it) => isAdmin(req) || (!!it.owner && it.owner === ownerOf(req));
  const pub = (req, it) => { const { owner, ...rest } = it; return { ...rest, can: canEdit(req, it) }; };
  const num = v => (typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1 ? v : null);
  const hits = new Map(); // simple limit: 40 changes a minute from one address
  const slow = req => { const k = String(req.get('x-forwarded-for') || req.ip).split(',')[0].trim(), n = (hits.get(k) || []).filter(t => Date.now() - t < 60000); n.push(Date.now()); hits.set(k, n); return n.length > 40; };
  const treeState = req => ({ active: !!settings.treeActive, admin: isAdmin(req), stage: TreeGeo.stageOf(tree.orn.length, tree.floor), orn: tree.orn.map(o => pub(req, o)), wish: tree.wish.map(w => pub(req, w)), thanks: tree.thanks.map(t => pub(req, t)) });
  const closed = (req, res) => { if (isAdmin(req)) return false; // the host may tidy up even while the page is closed
    if (!settings.treeActive) { res.status(403).json({ error: 'This page is closed right now' }); return true; } if (slow(req)) { res.status(429).json({ error: 'Too fast. Wait a little' }); return true; } return false; };
  const find = (req, res, kind) => {
    const list = tree[kind], i = list ? list.findIndex(x => x.id === req.params.id) : -1;
    if (i < 0) { res.status(404).json({ error: 'Not found' }); return null; }
    if (!canEdit(req, list[i])) { res.status(403).json({ error: 'Not allowed' }); return null; }
    return i;
  };
  app.get('/api/tree', (req, res) => res.json(treeState(req)));
  app.post('/api/tree/active', guard, json, async (req, res) => {
    const prev = settings.treeActive; settings.treeActive = !!(req.body && req.body.active);
    try { await saveSettings(); res.json({ active: settings.treeActive }); } catch (e) { settings.treeActive = prev; fail(res, e); }
  });
  // run a change; if saving fails the old state comes back
  async function change(req, res, fn) {
    const backup = JSON.stringify(tree);
    try { fn(); await saveTree(); res.json(treeState(req)); } catch (e) { tree = JSON.parse(backup); fail(res, e); }
  }
  // hang an ornament: the server picks the free spot on the branches nearest to where it was dropped
  // (or the next spot of the spiral), so two people can never take the same place
  app.post('/api/tree/orn', json, async (req, res) => {
    if (closed(req, res)) return;
    const b = req.body || {};
    if (!ORN.includes(b.type)) return res.status(400).json({ error: 'Something went wrong' });
    if (tree.orn.length >= 600) return res.status(400).json({ error: 'No more room here' });
    const n = tree.orn.length + 1, u = num(b.u), v = num(b.v);
    // the tree may just have grown: older ornaments keep their places first. When people's own choices left no free spot
    // on this picture before its count, the tree grows to the next picture right away instead of refusing the ornament.
    let next = null, p = null, floor = tree.floor || 0;
    for (;;) {
      next = JSON.parse(JSON.stringify(tree.orn));
      TreeGeo.settle(next, n, floor);
      const s = TreeGeo.stageOf(n, floor), last = s >= TreeGeo.CFG.STAGES.length - 1;
      p = TreeGeo.place(next, b.type, u == null || v == null ? null : u, v, n, floor, !last); // ornaments are never squeezed while the tree can still grow
      if (p || s >= TreeGeo.CFG.STAGES.length - 1) break;
      floor = s + 1;
    }
    if (!p) return res.status(409).json({ error: 'No more room here', ...treeState(req) });
    await change(req, res, () => { tree.floor = floor; tree.orn = next; tree.orn.push({ id: newId(), type: b.type, u: p.u, v: p.v, owner: ownerOf(req), at: Date.now() }); });
  });
  // move one ornament: nothing grows
  app.post('/api/tree/orn/:id/move', json, async (req, res) => {
    if (closed(req, res)) return;
    const i = find(req, res, 'orn'); if (i == null) return;
    const u = num(req.body && req.body.u), v = num(req.body && req.body.v);
    if (u == null || v == null) return res.status(400).json({ error: 'Something went wrong' });
    const o = tree.orn[i], n = tree.orn.length, s = TreeGeo.stageOf(n, tree.floor);
    const p = TreeGeo.snap(s, tree.orn, u, v, o.type, n, o.id);
    if (!p) return res.status(409).json({ error: 'This spot was just taken', ...treeState(req) });
    await change(req, res, () => { o.u = p.u; o.v = p.v; });
  });
  // remove: the tree may get smaller again, so the rest are checked
  app.delete('/api/tree/orn/:id', async (req, res) => {
    if (closed(req, res)) return;
    const i = find(req, res, 'orn'); if (i == null) return;
    await change(req, res, () => { tree.orn.splice(i, 1); TreeGeo.settle(tree.orn, tree.orn.length, tree.floor); });
  });
  const color = v => (CARD_COLORS.includes(v) ? v : 'cream');
  const MAKE = {
    wish: b => (str(b.text, 120) ? { text: str(b.text, 120), name: str(b.name, 30), color: color(b.color) } : null),
    thanks: b => (str(b.text, 200) && str(b.to, 40) ? { to: str(b.to, 40), text: str(b.text, 200), name: str(b.name, 30), color: color(b.color), magnet: MAGNETS.includes(b.magnet) ? b.magnet : 'star' } : null)
  };
  for (const kind of ['wish', 'thanks']) {
    app.post(`/api/tree/${kind}`, json, async (req, res) => {
      if (closed(req, res)) return;
      const item = MAKE[kind](req.body || {});
      if (!item) return res.status(400).json({ error: 'Fill in the text' });
      if (tree[kind].length >= 2000) return res.status(400).json({ error: 'No more room here' });
      const full = { ...item, id: newId(), owner: ownerOf(req), at: Date.now() };
      await change(req, res, () => tree[kind].push(full));
    });
    app.put(`/api/tree/${kind}/:id`, json, async (req, res) => {
      if (closed(req, res)) return;
      const i = find(req, res, kind); if (i == null) return;
      const item = MAKE[kind](req.body || {}); if (!item) return res.status(400).json({ error: 'Fill in the text' });
      await change(req, res, () => { tree[kind][i] = { ...tree[kind][i], ...item }; });
    });
    app.delete(`/api/tree/${kind}/:id`, async (req, res) => {
      if (closed(req, res)) return;
      const i = find(req, res, kind); if (i == null) return;
      await change(req, res, () => tree[kind].splice(i, 1));
    });
  }
  // host only: start the tree again (wishes and thanks stay) or the whole activity
  app.post('/api/tree/reset-tree', guard, async (req, res) => change(req, res, () => { tree.orn = []; tree.floor = 0; }));
  app.post('/api/tree/reset-all', guard, async (req, res) => change(req, res, () => { tree = { orn: [], wish: [], thanks: [], floor: 0 }; }));

  // ---------- "Співробітник місяця / року": our own list of people, no outside service ----------
  // people: [{ id, name, dept, photo }], votes: [{ id, period, voter, cand, pid, at }]
  // A period is 'YYYY-MM' (month) or 'YYYY' (year); the host sets it in the dashboard, so nothing depends on the server clock.
  let vote = { people: [], votes: [] };
  const saveVote = () => persist('vote', vote);
  // ----- Wheel of fortune: every colleague (signed in with Zoho) spins once; the server picks the prize, so a prize that is gone
  // is gone for everybody. prizes: [{ id, name, desc, qty, choice }], spins: [{ id, pid, name, prizeId, prize, at, pending }]
  const WHEEL_DEFAULT = [
    ['Early Finish', 'Двічі завершити робочий день або зміну на годину раніше'],
    ['Slow Start', 'Двічі розпочати робочий день або зміну на годину пізніше'],
    ['Mentor of Your Choice', 'Індивідуальна зустріч із керівником компанії на вибір'],
    ['Coffee & Dessert', 'Кава та десерт за рахунок компанії ($5)'],
    ['Pizza Day', 'Піца за рахунок компанії ($7)'],
    ['Christmas Drink', 'Пляшка рому або її грошовий еквівалент ($15)'],
    ['Cinema for Two', 'Два квитки в кіно або їхній грошовий еквівалент ($11)'],
    ['Shopping Voucher', 'Подарунковий сертифікат магазину на вибір переможця ($11)'],
    ['Netflix Pass', 'Місяць підписки на Netflix за рахунок компанії ($11)'],
    ['Retenza Backpack', 'Фірмовий рюкзак із логотипом компанії'],
    ['Your Choice', 'Можливість самостійно обрати будь-який із доступних призів колеса фортуни', true]];
  let wheel = { prizes: WHEEL_DEFAULT.map(([name, desc, choice], i) => ({ id: 'p' + (i + 1), name, desc, qty: 1, choice: !!choice })), spins: [] };
  const saveWheel = () => persist('wheel', wheel);
  const wLeft = pr => pr.qty - wheel.spins.filter(x => x.prizeId === pr.id).length;
  // "Your Choice" only makes sense while there is something else to choose
  // and whoever won it but has not chosen yet keeps one prize in reserve
  const wOpen = () => {
    const free = wheel.prizes.filter(o => !o.choice).reduce((a, o) => a + Math.max(0, wLeft(o)), 0) - wheel.spins.filter(x => x.pending).length;
    return free <= 0 ? [] : wheel.prizes.filter(pr => wLeft(pr) > 0);
  };
  const wPub = pr => ({ id: pr.id, name: pr.name, desc: pr.desc, left: wLeft(pr), choice: !!pr.choice,
    winners: wheel.spins.filter(x => x.prizeId === pr.id && !x.pending).map(x => x.name) });
  // equal chance for everyone: a spin wins with (prizes left) / (people who have not spun yet), so the order does not matter
  // the host can pick who takes part; with nobody picked every colleague on the list can spin
  const wAllowed = id => !(wheel.allowed || []).length || wheel.allowed.includes(id);
  const wPeople = () => (wheel.allowed || []).length ? wheel.allowed.filter(id => person(id)).length : vote.people.filter(p => !p.hidden).length;
  const wSpun = () => new Set(wheel.spins.filter(x => !x.via).map(x => x.pid)).size;
  const wFree = () => wheel.prizes.filter(o => !o.choice).reduce((a, o) => a + Math.max(0, wLeft(o)), 0) - wheel.spins.filter(x => x.pending).length;
  const kyivMonth = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Kyiv' }).slice(0, 7);
  const voteCfg = () => {
    const mode = settings.voteMode === 'year' ? 'year' : 'month';
    let period = String(settings.votePeriod || '');
    if (!(mode === 'year' ? /^\d{4}$/ : /^\d{4}-\d{2}$/).test(period)) period = mode === 'year' ? kyivMonth().slice(0, 4) : kyivMonth();
    const max = Math.min(10, Math.max(1, parseInt(settings.voteMax) || 5));
    return { active: !!settings.voteActive, mode, period, max };
  };
  const person = id => vote.people.find(p => p.id === id);
  const normName = s => String(s || '').toLowerCase().replace(/['’`ʼ]/g, '').replace(/\s+/g, ' ').trim();
  const pubPerson = p => ({ id: p.id, name: p.name, dept: p.dept || '', group: p.group || p.dept || '', title: p.title || '', photo: p.photo || '', photoBig: p.photoBig || p.photo || '' });
  const adminPerson = p => ({ ...pubPerson(p), email: p.email || '', zoho: !!p.zid, hidden: !!p.hidden });
  const normEmail = e => String(e || '').trim().toLowerCase();

  // ----- sign-in with the company Zoho account (Zoho Accounts OAuth). Turned on by ZOHO_CLIENT_ID + ZOHO_CLIENT_SECRET in Render.
  // The person is found on our list by the e-mail Zoho gives back; a signed cookie keeps them signed in for 30 days.
  const Z_ID = process.env.ZOHO_CLIENT_ID || '', Z_SECRET = process.env.ZOHO_CLIENT_SECRET || '';
  const Z_ACCOUNTS = 'https://accounts.' + (process.env.ZOHO_DOMAIN || 'zoho.com');
  const zohoOn = () => !!(Z_ID && Z_SECRET);
  const SIGN = crypto.createHash('sha256').update('vote-session:' + (process.env.VOTE_SECRET || Z_SECRET || ADMIN_CODE)).digest();
  const sign = v => v + '.' + crypto.createHmac('sha256', SIGN).update(v).digest('base64url');
  const unsign = t => { const i = String(t || '').lastIndexOf('.'); if (i < 1) return null; const v = t.slice(0, i), a = Buffer.from(sign(v)), b = Buffer.from(t); return a.length === b.length && crypto.timingSafeEqual(a, b) ? v : null; };
  const cookie = (req, name) => { const m = String(req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith(name + '=')); return m ? decodeURIComponent(m.slice(name.length + 1)) : ''; };
  const baseUrl = req => process.env.PUBLIC_URL || (String(req.get('x-forwarded-proto') || req.protocol).split(',')[0] + '://' + req.get('host'));
  const sessionPerson = req => {
    const v = unsign(cookie(req, 'vs')); if (!v) return null;
    const [id, exp] = v.split(':'); if (!(+exp > Date.now())) return null;
    return person(id) || null;
  };
  const setSession = (res, id) => res.append('Set-Cookie', `vs=${encodeURIComponent(sign(id + ':' + (Date.now() + 30 * 864e5)))}; Path=/; Max-Age=${30 * 86400}; HttpOnly; Secure; SameSite=Lax`);
  app.get('/api/vote/zoho/login', (req, res) => {
    if (!zohoOn()) return res.redirect('/vote.html?err=' + encodeURIComponent('Вхід через Zoho ще не налаштований'));
    const state = (req.query.next === 'wheel' ? 'w' : '') + crypto.randomBytes(12).toString('hex');
    res.append('Set-Cookie', `vstate=${state}; Path=/api/vote/zoho; Max-Age=600; HttpOnly; Secure; SameSite=Lax`);
    const q = new URLSearchParams({ response_type: 'code', client_id: Z_ID, scope: 'AaaServer.profile.READ', redirect_uri: baseUrl(req) + '/api/vote/zoho/callback', state, access_type: 'online' });
    res.redirect(Z_ACCOUNTS + '/oauth/v2/auth?' + q);
  });
  // ----- the list of people comes from Zoho People: the host connects it once (their Zoho account, read-only access to the
  // employee forms); the server keeps the refresh token and reads the active employees every day and on "Sync now".
  const Z_PEOPLE = 'https://people.' + (process.env.ZOHO_DOMAIN || 'zoho.com');
  const goodAcc = a => (/^https:\/\/accounts\.zoho\.(com|eu|in|com\.au|jp|com\.cn|ca|sa|uk)$/.test(a) ? a : Z_ACCOUNTS);
  let zSync = null; // the last sync: { at, total, added, updated, removed, photos, error }
  app.post('/api/vote/zoho/connect', guard, (req, res) => {
    if (!zohoOn()) return res.status(400).json({ error: 'Add ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET in Render first' });
    const state = 'p' + crypto.randomBytes(12).toString('hex');
    res.append('Set-Cookie', `vstate=${state}; Path=/api/vote/zoho; Max-Age=600; HttpOnly; Secure; SameSite=Lax`);
    const q = new URLSearchParams({ response_type: 'code', client_id: Z_ID, scope: 'ZOHOPEOPLE.forms.READ,AaaServer.profile.READ', redirect_uri: baseUrl(req) + '/api/vote/zoho/callback', state, access_type: 'offline', prompt: 'consent' });
    res.json({ url: Z_ACCOUNTS + '/oauth/v2/auth?' + q });
  });
  async function zohoAccess() {
    const z = settings.zohoPeople; if (!z || !z.refresh) throw new Error('Zoho People is not connected');
    const t = await fetch(goodAcc(z.acc) + '/oauth/v2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', client_id: Z_ID, client_secret: Z_SECRET, refresh_token: z.refresh }), signal: AbortSignal.timeout(10000) }).then(r => r.json());
    if (!t.access_token) throw new Error('Zoho refused the connection (' + (t.error || 'no token') + '). Connect Zoho People again.');
    return t.access_token;
  }
  async function syncPeople() {
    const tok = await zohoAccess(), H = { Authorization: 'Zoho-oauthtoken ' + tok };
    const rows = [];
    for (let i = 1; i < 5000; i += 200) {
      const d = await fetch(`${Z_PEOPLE}/people/api/forms/employee/getRecords?sIndex=${i}&limit=200`, { headers: H, signal: AbortSignal.timeout(20000) }).then(r => r.json());
      const r = d && d.response;
      if (!r || r.status !== 0) { if (r && r.errors && /no records/i.test(JSON.stringify(r.errors))) break; throw new Error('Zoho People: ' + JSON.stringify((r && (r.errors || r.message)) || d).slice(0, 200)); }
      const page = (r.result || []).map(o => { const id = Object.keys(o)[0]; return { zid: id, ...(o[id] && o[id][0]) }; });
      rows.push(...page);
      if (page.length < 200) break;
    }
    const pick = (o, ...k) => { for (const x of k) if (o[x] != null && String(o[x]).trim()) return String(o[x]).trim(); return ''; };
    // the department tree: a team belongs to the department at the top of its branch (as in Zoho People > Department Tree)
    const deps = new Map(), depById = new Map();
    try {
      for (let i = 1; i < 2000; i += 200) {
        const d = await fetch(`${Z_PEOPLE}/people/api/forms/department/getRecords?sIndex=${i}&limit=200`, { headers: H, signal: AbortSignal.timeout(20000) }).then(r => r.json());
        const r = d && d.response; if (!r || r.status !== 0) break;
        const page = (r.result || []).map(o => { const id = Object.keys(o)[0]; return { zid: id, ...(o[id] && o[id][0]) }; });
        for (const o of page) { const name = pick(o, 'Department', 'Department_Name'); if (!name) continue; const x = { name, parent: pick(o, 'Parent_Department', 'Parent_Department.Department'), parentId: pick(o, 'Parent_Department.ID', 'Parent_Department.id') }; deps.set(name, x); depById.set(o.zid, x); }
        if (page.length < 200) break;
      }
    } catch (e) { /* without the tree every team is shown on its own */ }
    const chain = name => { const out = []; let x = deps.get(name); while (x && out.length < 12 && !out.includes(x.name)) { out.unshift(x.name); x = deps.get(x.parent) || depById.get(x.parentId); } return out.length ? out : (name ? [name] : []); };
    const roots = new Set([...deps.keys()].map(n => chain(n)[0]));
    const topOf = name => { const c = chain(name); return roots.size === 1 && c.length > 1 ? c[1] : c[0] || ''; }; // one company node on top: use the level under it
    // only the people who work now: status Active (when Zoho gives one) and a department, as in Zoho's department tree;
    // former employees stay in Zoho without a department and are not on the voting list
    const active = rows.filter(o => { const st = pick(o, 'Employeestatus', 'Employee_status'); return (!st || /^active$/i.test(st)) && pick(o, 'Department', 'Department.ID'); });
    const backup = JSON.stringify(vote.people), seen = new Set();
    let added = 0, updated = 0, photos = 0;
    for (const o of active) {
      const name = [pick(o, 'FirstName', 'First_Name'), pick(o, 'LastName', 'Last_Name')].filter(Boolean).join(' ');
      if (!/\S\s+\S/.test(name)) continue;
      const email = normEmail(pick(o, 'EmailID', 'Email', 'Email_ID'));
      let p = vote.people.find(x => x.zid === o.zid) || (email && vote.people.find(x => normEmail(x.email) === email)) || vote.people.find(x => !x.zid && normName(x.name) === normName(name));
      if (!p) { p = { id: newId(), photo: '' }; vote.people.push(p); added++; } else updated++;
      const dept = pick(o, 'Department', 'Department.Department') || ((depById.get(pick(o, 'Department.ID')) || {}).name || '');
      Object.assign(p, { zid: o.zid, name, email, dept, group: topOf(dept), title: pick(o, 'Designation', 'Designation.Designation', 'Title') });
      seen.add(p.id);
      // the photo is copied to our storage once (and again when Zoho has a new one), so the page never asks Zoho
      const src = pick(o, 'Photo_downloadUrl', 'Photo');
      if (src && /^https:\/\//.test(src) && (src !== p.photoSrc || !p.photoHash || p.photoV !== 3)) {
        try {
          const r = await fetch(src, { headers: H, signal: AbortSignal.timeout(15000) });
          const buf = r.ok ? Buffer.from(await r.arrayBuffer()) : Buffer.alloc(0);
          const mime = buf[0] === 0xff && buf[1] === 0xd8 ? 'image/jpeg' : buf[0] === 0x89 && buf[1] === 0x50 ? 'image/png' : buf.slice(0, 4).toString() === 'RIFF' ? 'image/webp' : buf.slice(0, 3).toString() === 'GIF' ? 'image/gif' : '';
          if (mime) {
            if (buf.length > 200 && buf.length < 8e6) {
              // Zoho sends the full-size original (often 1-4 MB): it is kept as a small square avatar (~10 KB)
              // and a bigger copy (640 px) for the winners picture, so faces stay sharp there
              let out = buf, big = null, type = mime;
              try { const sh = require('sharp'); out = await sh(buf).rotate().resize(256, 256, { fit: 'cover', position: 'attention' }).webp({ quality: 80 }).toBuffer();
                big = await sh(buf).rotate().resize(640, 640, { fit: 'cover', position: 'attention', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer(); type = 'image/webp'; } catch (e) { /* keep the original */ }
              const stamp = Date.now().toString(36), ext = type === 'image/webp' ? 'webp' : EXT[type] || 'jpg', name2 = 'zp-' + p.id + '-' + stamp + '.' + ext;
              await store.putMedia(name2, type, out); p.photo = '/media/' + name2; p.photoSrc = src; p.photoV = 3;
              if (big) { const nb = 'zp-' + p.id + '-' + stamp + '-big.webp'; await store.putMedia(nb, 'image/webp', big); p.photoBig = '/media/' + nb; } else p.photoBig = p.photo; p.photoHash = crypto.createHash('sha1').update(buf).digest('hex'); photos++;
            }
          }
        } catch (e) { /* a photo that does not come keeps the initials */ }
      } else if (!src && p.zid && p.photoSrc) { p.photo = ''; p.photoBig = ''; p.photoSrc = ''; }
    }
    // Zoho gives everyone without a photo the same grey silhouette: a picture shared by several people is that, not a photo
    const same = new Map(); for (const p of vote.people) if (p.photoHash) same.set(p.photoHash, (same.get(p.photoHash) || 0) + 1);
    for (const p of vote.people) if (p.photoHash && same.get(p.photoHash) >= 3) { p.photo = ''; p.photoBig = ''; }
    photos = vote.people.filter(p => p.photo).length;
    // people who left (or are no longer in Zoho) leave the list; their votes stay in the results
    const before = vote.people.length;
    vote.people = vote.people.filter(p => !p.zid || seen.has(p.id));
    const removed = before - vote.people.length;
    vote.people.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
    try { await saveVote(); } catch (e) { vote.people = JSON.parse(backup); throw e; }
    // photos no longer used by anyone (replaced, cleared, or of people who left) are removed from storage
    try { const used = new Set(vote.people.flatMap(p => [p.photo, p.photoBig]).map(u => (u || '').replace('/media/', ''))); const old = (await store.listMedia('zp-')).filter(n => !used.has(n)); await store.delMedia(old); old.forEach(n => mediaCache.delete(n)); } catch (e) { console.error('[vote] photo cleanup:', e.message); }
    zSync = { at: Date.now(), total: vote.people.length, added, updated, removed, photos };
    console.log('[vote] Zoho People sync:', JSON.stringify(zSync));
    return zSync;
  }
  const syncSafe = () => syncPeople().catch(e => { zSync = { at: Date.now(), error: e.message }; console.error('[vote] sync:', e.message); return zSync; });
  setInterval(() => { if (settings.zohoPeople && settings.zohoPeople.refresh) syncSafe(); }, 24 * 3600 * 1000).unref();
  setTimeout(() => { if (settings.zohoPeople && settings.zohoPeople.refresh) syncSafe(); }, 15000).unref();
  app.post('/api/vote/sync', guard, async (req, res) => { const r = await syncSafe(); res.status(r.error ? 502 : 200).json(r.error ? { error: r.error } : r); });
  app.post('/api/vote/zoho/disconnect', guard, async (req, res) => { delete settings.zohoPeople; try { await saveSettings(); res.json({ ok: true }); } catch (e) { fail(res, e); } });

  app.get('/api/vote/zoho/callback', async (req, res) => {
    const back = msg => res.redirect((String(req.query.state || '').startsWith('w') ? '/wheel.html' : '/vote.html') + (msg ? '?err=' + encodeURIComponent(msg) : ''));
    if (!zohoOn()) return back('Вхід через Zoho ще не налаштований');
    if (!req.query.code || !req.query.state || req.query.state !== cookie(req, 'vstate')) return back('Вхід не завершено. Спробуйте ще раз.');
    // Zoho tells which data centre the account lives in; only its own domains are trusted
    const acc = goodAcc(String(req.query['accounts-server'] || Z_ACCOUNTS));
    if (String(req.query.state).startsWith('p')) { // the host connecting Zoho People
      const dash = m => res.redirect('/quizzes.html?zoho=' + encodeURIComponent(m));
      try {
        const t = await fetch(acc + '/oauth/v2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'authorization_code', client_id: Z_ID, client_secret: Z_SECRET, redirect_uri: baseUrl(req) + '/api/vote/zoho/callback', code: String(req.query.code) }), signal: AbortSignal.timeout(10000) }).then(r => r.json());
        if (!t.refresh_token) return dash('Zoho did not give access (' + (t.error || 'no refresh token') + ')');
        const u = await fetch(acc + '/oauth/user/info', { headers: { Authorization: 'Zoho-oauthtoken ' + t.access_token }, signal: AbortSignal.timeout(10000) }).then(r => r.json()).catch(() => ({}));
        settings.zohoPeople = { refresh: t.refresh_token, acc, by: normEmail(u.Email), at: Date.now() };
        await saveSettings();
        res.append('Set-Cookie', 'vstate=; Path=/api/vote/zoho; Max-Age=0');
        const r = await syncSafe();
        return dash(r.error ? 'Connected, but the first sync failed: ' + r.error : `Connected. ${r.total} people, ${r.photos} photos`);
      } catch (e) { console.error('[vote] zoho connect:', e.message); return dash('Could not reach Zoho: ' + e.message); }
    }
    try {
      const t = await fetch(acc + '/oauth/v2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: Z_ID, client_secret: Z_SECRET, redirect_uri: baseUrl(req) + '/api/vote/zoho/callback', code: String(req.query.code) }), signal: AbortSignal.timeout(10000) }).then(r => r.json());
      if (!t.access_token) { console.error('[vote] zoho token:', t.error || 'no token'); return back('Zoho не підтвердив вхід. Спробуйте ще раз.'); }
      const u = await fetch(acc + '/oauth/user/info', { headers: { Authorization: 'Zoho-oauthtoken ' + t.access_token }, signal: AbortSignal.timeout(10000) }).then(r => r.json());
      const email = normEmail(u.Email);
      if (!email) return back('Zoho не передав пошту. Напишіть організатору.');
      let p = vote.people.find(x => normEmail(x.email) === email);
      // a person on the list without an e-mail yet is matched once by name, then the e-mail is remembered
      if (!p) { const full = normName((u.First_Name || '') + ' ' + (u.Last_Name || '')), rev = normName((u.Last_Name || '') + ' ' + (u.First_Name || ''));
        const c = vote.people.filter(x => !x.email && (normName(x.name) === full || normName(x.name) === rev));
        if (c.length === 1) { p = c[0]; p.email = email; await saveVote(); } }
      if (!p) { console.log('[vote] not on the list:', email); return back(`Пошти ${email} немає у списку співробітників. Напишіть організатору.`); }
      setSession(res, p.id);
      res.append('Set-Cookie', 'vstate=; Path=/api/vote/zoho; Max-Age=0');
      back('');
    } catch (e) { console.error('[vote] zoho:', e.message); back('Не вдалося зв’язатися із Zoho. Спробуйте ще раз.'); }
  });
  app.post('/api/vote/logout', (req, res) => { res.append('Set-Cookie', 'vs=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax'); res.json({ ok: true }); });

  // ----- wheel API
  app.get('/api/wheel', (req, res) => {
    const me = zohoOn() ? sessionPerson(req) : null, mine = me && wheel.spins.find(x => x.pid === me.id);
    res.json({ active: !!settings.wheelActive, auth: zohoOn(), me: me ? pubPerson(me) : null, prizes: wOpen().map(wPub),
      fair: false, allowed: !me || wAllowed(me.id), odds: { prizes: Math.max(0, wFree()), people: Math.max(0, wPeople() - wSpun()) },
      all: wheel.prizes.filter(pr => !pr.choice).map(wPub), mine: mine ? { prizeId: mine.prizeId, prize: mine.chosen || mine.prize, none: mine.prizeId === 'none', choice: !!mine.chosen || !!mine.pending, pending: !!mine.pending, at: mine.at } : null,
      recent: wheel.spins.filter(x => !x.pending && !x.via && x.prizeId !== 'none').slice(-8).reverse().map(x => ({ name: x.name, prize: x.chosen || x.prize, at: x.at })) });
  });
  app.post('/api/wheel/spin', async (req, res) => {
    if (!settings.wheelActive) return res.status(403).json({ error: 'Колесо зараз закрите' });
    const me = zohoOn() ? sessionPerson(req) : null;
    if (!me) return res.status(401).json({ error: 'Увійдіть через Zoho' });
    if (!wAllowed(me.id)) return res.status(403).json({ error: 'Колесо лише для учасників розіграшу' });
    if (wheel.spins.some(x => x.pid === me.id)) return res.status(409).json({ error: 'Ви вже крутили колесо' });
    const open = wOpen(); if (!open.length) return res.status(410).json({ error: 'Усі призи вже розіграно' });
    // every spin wins. The prize is drawn by the pieces left (3 coffees weigh three times one backpack), which is the same as
    // shuffling all the pieces once: whoever spins first or last has the same chance of each prize
    const weight = pr => Math.max(0, wLeft(pr));
    let k = crypto.randomInt(Math.max(1, open.reduce((a, o) => a + weight(o), 0))), pr = open[0];
    for (const o of open) { if (k < weight(o)) { pr = o; break; } k -= weight(o); }
    const sp = pr ? { id: newId(), pid: me.id, name: me.name, prizeId: pr.id, prize: pr.name, at: Date.now(), pending: !!pr.choice }
      : { id: newId(), pid: me.id, name: me.name, prizeId: 'none', prize: '', at: Date.now() };
    wheel.spins.push(sp);
    try { await saveWheel(); } catch (e) { wheel.spins = wheel.spins.filter(x => x !== sp); return fail(res, e); }
    res.json({ prizeId: sp.prizeId, prize: sp.prize, pending: !!sp.pending, none: !pr, prizes: open.map(wPub) });
  });
  // "Your Choice": the winner picks one of the prizes still left; it then counts as given
  app.post('/api/wheel/choose', json, async (req, res) => {
    const me = zohoOn() ? sessionPerson(req) : null;
    const sp = me && wheel.spins.find(x => x.pid === me.id && x.pending);
    if (!sp) return res.status(400).json({ error: 'Немає вибору' });
    const pr = wheel.prizes.find(x => x.id === str(req.body && req.body.prizeId, 20) && !x.choice);
    if (!pr || wLeft(pr) <= 0) return res.status(409).json({ error: 'Цей приз уже забрали, оберіть інший' });
    const ch = { id: newId(), pid: me.id + ':choice', name: me.name, prizeId: pr.id, prize: pr.name, at: Date.now(), via: sp.id };
    sp.pending = false; sp.chosen = pr.name; wheel.spins.push(ch);
    try { await saveWheel(); } catch (e) { sp.pending = true; wheel.spins = wheel.spins.filter(x => x !== ch); return fail(res, e); }
    res.json({ prize: pr.name });
  });
  app.get('/api/wheel/admin', guard, (req, res) => {
    res.json({ active: !!settings.wheelActive, auth: zohoOn(), prizes: wheel.prizes.map(pr => ({ ...wPub(pr), qty: pr.qty })),
      spins: wheel.spins.filter(x => !x.via).map(x => { const c = wheel.spins.find(y => y.via === x.id);
        return { id: x.id, name: x.name, none: x.prizeId === 'none', prize: x.prizeId === 'none' ? '— no prize' : x.pending ? x.prize + ' (ще обирає)' : c ? `${x.prize} → ${c.prize}` : x.prize, at: x.at }; }).reverse(),
      people: wPeople(), spun: wSpun(), free: Math.max(0, wFree()), allowed: wheel.allowed || [],
      everyone: vote.people.filter(p => !p.hidden).map(p => ({ id: p.id, name: p.name, dept: p.dept || '' })).sort((a, b) => a.name.localeCompare(b.name)) });
  });
  app.post('/api/wheel/settings', guard, json, async (req, res) => {
    const b = req.body || {};
    if ('active' in b) settings.wheelActive = !!b.active;
    if (Array.isArray(b.allowed)) wheel.allowed = [...new Set(b.allowed.map(x => str(x, 40)).filter(id => person(id)))].slice(0, 2000);
    if (Array.isArray(b.qty)) for (const q of b.qty) { const pr = wheel.prizes.find(x => x.id === q.id); if (pr) pr.qty = Math.max(0, Math.min(1000, Math.round(Number(q.qty)) || 0)); }
    try { await saveSettings(); await saveWheel(); res.json({ ok: true }); } catch (e) { fail(res, e); }
  });
  // a spin taken back: the prize goes back on the wheel and the person can spin again
  app.delete('/api/wheel/spins/:id', guard, async (req, res) => {
    const id = req.params.id; wheel.spins = wheel.spins.filter(x => x.id !== id && x.via !== id);
    try { await saveWheel(); res.json({ ok: true }); } catch (e) { fail(res, e); }
  });
  app.post('/api/wheel/reset', guard, async (req, res) => { wheel.spins = []; try { await saveWheel(); res.json({ ok: true }); } catch (e) { fail(res, e); } });

  app.get('/api/vote', (req, res) => {
    const c = voteCfg(), me = zohoOn() ? sessionPerson(req) : null;
    res.json({ ...c, auth: zohoOn() ? 'zoho' : 'name', me: me ? pubPerson(me) : null, people: c.active ? vote.people.filter(p => !p.hidden).map(pubPerson) : [] });
  });
  // who votes: with Zoho sign-in it is the signed-in person; without it, the name picked from the list
  const voterOf = (req, given) => zohoOn() ? (sessionPerson(req) || {}).id || '' : given;
  // what this browser already gave in the current period (a name used on another device shows as taken)
  app.get('/api/vote/mine', (req, res) => {
    const c = voteCfg(), voter = voterOf(req, str(req.query.voter, 40)), pid = ownerOf(req);
    if (!voter) return res.status(401).json({ error: 'Увійдіть через Zoho' });
    const mine = vote.votes.filter(x => x.period === c.period && x.voter === voter);
    const other = !zohoOn() && mine.some(x => x.pid !== pid);
    res.json({ used: other ? [] : mine.map(x => x.cand), count: mine.length, taken: other });
  });
  app.post('/api/vote', json, async (req, res) => {
    const c = voteCfg();
    if (!c.active) return res.status(403).json({ error: 'Голосування зараз закрите' });
    if (slow(req)) return res.status(429).json({ error: 'Too fast. Wait a little' });
    const voter = voterOf(req, str(req.body && req.body.voter, 40)), cand = str(req.body && req.body.cand, 40), pid = ownerOf(req) || (zohoOn() ? 'zoho' : '');
    if (zohoOn() && !voter) return res.status(401).json({ error: 'Увійдіть через Zoho' });
    if (!pid) return res.status(400).json({ error: 'Оновіть сторінку і спробуйте ще раз' });
    if (!person(voter)) return res.status(400).json({ error: 'Оберіть себе зі списку' });
    if (!person(cand) || person(cand).hidden) return res.status(400).json({ error: 'Цього колеги немає у списку' });
    if (voter === cand) return res.status(400).json({ error: 'За себе голосувати не можна' });
    const mine = vote.votes.filter(x => x.period === c.period && x.voter === voter);
    if (!zohoOn() && mine.some(x => x.pid !== pid)) return res.status(409).json({ error: 'Цим ім’ям уже голосували з іншого пристрою. Якщо це не ви, напишіть організатору.' });
    if (mine.some(x => x.cand === cand)) return res.status(409).json({ error: 'Ви вже голосували за цього колегу' });
    if (mine.length >= c.max) return res.status(409).json({ error: 'Ви використали всі голоси' });
    vote.votes.push({ id: newId(), period: c.period, voter, cand, candName: person(cand).name, candDept: person(cand).dept || '', pid, at: Date.now() });
    try { await saveVote(); } catch (e) { vote.votes.pop(); return fail(res, e); }
    res.json({ used: mine.map(x => x.cand).concat(cand) });
  });
  // taking back one's own vote (a click on the wrong colleague) while the voting is open; the vote can be given again
  app.post('/api/vote/undo', json, async (req, res) => {
    const c = voteCfg();
    if (!c.active) return res.status(403).json({ error: 'Голосування зараз закрите' });
    if (slow(req)) return res.status(429).json({ error: 'Too fast. Wait a little' });
    const voter = voterOf(req, str(req.body && req.body.voter, 40)), cand = str(req.body && req.body.cand, 40), pid = ownerOf(req) || (zohoOn() ? 'zoho' : '');
    if (zohoOn() && !voter) return res.status(401).json({ error: 'Увійдіть через Zoho' });
    const i = vote.votes.findIndex(x => x.period === c.period && x.voter === voter && x.cand === cand && (zohoOn() || x.pid === pid));
    if (i < 0) return res.status(404).json({ error: 'Цього голосу немає' });
    const [gone] = vote.votes.splice(i, 1);
    try { await saveVote(); } catch (e) { vote.votes.splice(i, 0, gone); return fail(res, e); }
    res.json({ used: vote.votes.filter(x => x.period === c.period && x.voter === voter).map(x => x.cand) });
  });
  // the host: settings, the list of people, results of any period, removing a vote
  app.get('/api/vote/admin', guard, (req, res) => {
    const c = voteCfg(), period = str(req.query.period, 7) || c.period;
    const list = vote.votes.filter(x => x.period === period);
    const by = new Map();
    for (const x of list) { if (!by.has(x.cand)) by.set(x.cand, []); by.get(x.cand).push(x); }
    const nm = id => (person(id) || { name: '(видалено)' }).name;
    // equal votes: the one who reached that number first is higher
    const results = [...by].map(([cand, xs]) => ({ ...pubPerson(person(cand) || { id: cand, name: (xs.find(x => x.candName) || {}).candName || '(не в списку)', dept: (xs.find(x => x.candDept) || {}).candDept || '' }), gone: !person(cand), votes: xs.length, reached: Math.max(...xs.map(x => x.at)),
      voters: xs.sort((a, b) => a.at - b.at).map(x => ({ id: x.id, name: nm(x.voter), at: x.at })) })).sort((a, b) => b.votes - a.votes || a.reached - b.reached || a.name.localeCompare(b.name));
    // months from the old voting (imported totals, no voters): the person is found on our list by name for the photo
    const hist = (vote.history || {})[period];
    if (!list.length && Array.isArray(hist)) for (const h of hist) {
      const p = vote.people.find(x => normName(x.name) === normName(h.name));
      results.push({ ...pubPerson(p || { id: 'h-' + h.name, name: h.name, dept: h.dept }), dept: h.dept || (p && p.dept) || '', gone: !p || !!p.hidden, votes: h.votes, reached: Math.max(0, ...(h.voters || []).map(x => x.at)), voters: (h.voters || []).slice().sort((a, b) => a.at - b.at), old: true });
    }
    results.sort((a, b) => (a.gone && !a.old) - (b.gone && !b.old) || b.votes - a.votes || a.reached - b.reached || a.name.localeCompare(b.name)); // people no longer on the list go last
    const periods = [...new Set(vote.votes.map(x => x.period).concat(c.period, Object.keys(vote.history || {})))].sort().reverse();
    const zp = settings.zohoPeople;
    res.json({ ...c, old: !list.length && Array.isArray(hist), auth: zohoOn() ? 'zoho' : 'name', zohoPeople: zp && zp.refresh ? { by: zp.by, at: zp.at, last: zSync } : null, zohoReady: zohoOn(), viewing: period, periods, voters: new Set(list.map(x => x.voter)).size, total: list.length, results, people: vote.people.map(adminPerson) });
  });
  // results of past months from the old voting, loaded once from a CSV in the dashboard:
  // { rows: [{ period, name, dept, votes }] } (totals) or [{ period, name, dept, voter, at }] (one row per vote)
  app.post('/api/vote/history', guard, json, async (req, res) => {
    const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows.slice(0, 20000) : [];
    const add = {};
    for (const r of rows) {
      const period = str(r.period, 7), name = str(r.name, 80), voter = str(r.voter, 80), votes = voter ? 1 : Math.round(Number(r.votes));
      if (!/^\d{4}(-\d{2})?$/.test(period) || !name || !(votes > 0)) continue;
      const list = add[period] = add[period] || [];
      let x = list.find(y => y.name === name);
      if (!x) list.push(x = { name, dept: str(r.dept, 80), votes: 0, voters: [] });
      x.votes += Math.min(votes, 100000);
      if (voter) { const at = Date.parse(str(r.at, 40)); x.voters.push({ name: voter, at: isFinite(at) ? at : 0 }); }
    }
    if (!Object.keys(add).length) return res.status(400).json({ error: 'No rows with month, name and votes' });
    const backup = JSON.stringify(vote.history || {});
    vote.history = { ...(vote.history || {}), ...add };
    try { await saveVote(); res.json({ periods: Object.keys(add).sort(), rows: rows.length, people: Object.values(add).reduce((a, x) => a + x.length, 0) }); } catch (e) { vote.history = JSON.parse(backup); fail(res, e); }
  });
  app.post('/api/vote/settings', guard, json, async (req, res) => {
    const b = req.body || {}, prev = { ...settings };
    if ('active' in b) settings.voteActive = !!b.active;
    if ('mode' in b) { settings.voteMode = b.mode === 'year' ? 'year' : 'month'; if (!('period' in b)) settings.votePeriod = ''; }
    if ('period' in b) settings.votePeriod = str(b.period, 7);
    if ('max' in b) settings.voteMax = Math.min(10, Math.max(1, parseInt(b.max) || 5));
    try { await saveSettings(); res.json(voteCfg()); } catch (e) { Object.assign(settings, prev); fail(res, e); }
  });
  // a list pasted or loaded from a file: people already on the list keep their photo and their votes
  app.post('/api/vote/people', guard, json, async (req, res) => {
    const rows = Array.isArray(req.body && req.body.people) ? req.body.people : [];
    const backup = JSON.stringify(vote.people);
    let added = 0;
    for (const r of rows.slice(0, 2000)) {
      const name = str(r && r.name, 80), dept = str(r && r.dept, 80), email = /^[^@\s]+@[^@\s]+\.\w+$/.test(normEmail(r && r.email)) ? normEmail(r.email) : '';
      if (!/\S\s+\S/.test(name)) continue;
      const old = vote.people.find(p => (email && normEmail(p.email) === email) || normName(p.name) === normName(name));
      if (old && old.zid) continue; // people from Zoho People are kept as Zoho has them
      if (old) { if (dept) old.dept = dept; if (email) old.email = email; } else { vote.people.push({ id: newId(), name, dept, email, photo: '' }); added++; }
    }
    vote.people.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
    try { await saveVote(); res.json({ added, people: vote.people.map(adminPerson) }); } catch (e) { vote.people = JSON.parse(backup); fail(res, e); }
  });
  app.put('/api/vote/people/:id', guard, json, async (req, res) => {
    const p = person(req.params.id); if (!p) return res.status(404).json({ error: 'Not found' });
    const backup = { ...p }, b = req.body || {};
    if ('name' in b) { const n = str(b.name, 80); if (!/\S\s+\S/.test(n)) return res.status(400).json({ error: 'Enter name and surname' }); p.name = n; }
    if ('dept' in b) p.dept = str(b.dept, 80);
    if ('hidden' in b) p.hidden = !!b.hidden;
    if ('email' in b) { const e = normEmail(b.email); if (e && !/^[^@\s]+@[^@\s]+\.\w+$/.test(e)) return res.status(400).json({ error: 'Not an e-mail' }); p.email = e; }
    if ('photo' in b) { const u = str(b.photo, 200); p.photo = /^\/media\/[\w.\-]+$/.test(u) ? u : ''; }
    try { await saveVote(); res.json(adminPerson(p)); } catch (e) { Object.assign(p, backup); fail(res, e); }
  });
  app.delete('/api/vote/people/:id', guard, async (req, res) => {
    const i = vote.people.findIndex(p => p.id === req.params.id); if (i < 0) return res.status(404).json({ error: 'Not found' });
    const [gone] = vote.people.splice(i, 1);
    try { await saveVote(); res.json({ ok: true }); } catch (e) { vote.people.splice(i, 0, gone); fail(res, e); }
  });
  // all votes of one month or year at once (back to zero)
  app.delete('/api/vote/period/:period', guard, async (req, res) => {
    const period = str(req.params.period, 7), keep = vote.votes;
    vote.votes = vote.votes.filter(x => x.period !== period);
    const n = keep.length - vote.votes.length;
    try { await saveVote(); res.json({ ok: true, removed: n }); } catch (e) { vote.votes = keep; fail(res, e); }
  });
  app.delete('/api/vote/votes/:id', guard, async (req, res) => {
    const i = vote.votes.findIndex(x => x.id === req.params.id); if (i < 0) return res.status(404).json({ error: 'Not found' });
    const [gone] = vote.votes.splice(i, 1);
    try { await saveVote(); res.json({ ok: true }); } catch (e) { vote.votes.splice(i, 0, gone); fail(res, e); }
  });

  return init().then(warmMedia); // loading goes on in the background, the site opens at once
};
