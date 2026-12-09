// Quiz module: quiz storage, builder API, shareable link quizzes with results.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const store = require('./store');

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
    if (t && typeof t === 'object') tree = { orn: t.orn || [], slots: t.slots || [], wish: t.wish || [], thanks: t.thanks || [], seeded: !!t.seeded };
    // old test data without the new fields: keep it, but do not add examples on top of it
    if (tree.wish.length || tree.thanks.length || tree.orn.length) tree.seeded = true;
    seedTree(); ensureSlots(); await persist('tree', tree);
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
  const EXT = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/webm': 'weba', 'audio/x-aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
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
  // with a clip, the answer clock starts when the sound really starts (the browser tells us); if it never does, after 12 s anyway
  const clockOf = (a, q) => { if (q.media && !a.t0 && a.shownAt && Date.now() - a.shownAt > 12000) a.t0 = a.shownAt + 12000; };
  app.get('/api/play/attempt/:aid/question', (req, res) => {
    const a = attempts.get(req.params.aid);
    if (!a) return res.status(404).json({ error: 'Session expired' });
    if (a.done) return res.json({ done: true, ...summary(a) });
    const q = a.quiz.questions[a.qi];
    if (!a.shownAt) { a.shownAt = Date.now(); a.t0 = q.media ? 0 : a.shownAt; saveAttempts(); }
    clockOf(a, q);
    const tr = translator(req.query.lang);
    res.json({ index: a.qi + 1, total: a.quiz.questions.length, type: q.type, text: tr(q.text), image: q.image, options: q.options && q.options.map(tr), time: q.time, media: q.media || null, kind: q.kind || '',
      timeLeft: a.t0 ? Math.max(0, Math.ceil(q.time - (Date.now() - a.t0) / 1000)) : q.time, clockStarted: !!a.t0 });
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
  miniGame('santa', 'santa-flight', 'santaActive', sec => sec / 0.9 + 1);
  miniGame('gifts', 'gift-catcher', 'giftsActive', sec => sec * 7 + 30);

  // ---------- Christmas tree: ornaments on slots, garlands of wishes, board of thanks ----------
  // Positions are fractions (0..1) of the tree picture, so they stay correct when the tree is drawn at any size.
  // Lists below must match public/treeconfig.js.
  const ORN = ['rp-gold', 'star', 'navy', 'bow', 'snow', 'green', 'red', 'navy-stripe', 'gift', 'rp-navy', 'bell', 'candy'];
  const CARD_COLORS = ['cream', 'champagne', 'yellow', 'sage', 'green', 'red', 'blue', 'peach'];
  const MAGNETS = ['star', 'tree', 'bow', 'snow', 'candy', 'bell', 'bauble', 'ginger'];
  const EXAMPLE_WISHES = [['Щасливого Різдва!', 'cream'], ['Миру, тепла та затишку!', 'champagne'], ['Натхнення у новому році!', 'sage'], ['May all your wishes come true!', 'peach'], ['Wishing you a wonderful holiday season!', 'blue']];
  const EXAMPLE_THANKS = [['HR Юля', 'Дякую за твою підтримку!', 'yellow', 'star'], ['HRD Ігор', 'I appreciate your positive energy!', 'sage', 'tree'], ['QA Team Lead', 'Дякую, що завжди знаходиш час допомогти.', 'blue', 'bell']];
  const BAKED = [[.458, .293], [.607, .34], [.371, .421], [.503, .479], [.708, .476], [.383, .586], [.649, .61], [.503, .704], [.319, .714], [.743, .724], [.627, .836]]; // ornaments already on the picture
  const START_SLOTS = [[.6, .465], [.43, .66]];
  const ornSize = n => Math.max(0.026, 0.095 - 0.0005 * n); // ornaments get smaller as the tree fills up
  const onBranches = (x, y) => y >= 0.2 && y <= 0.8 && Math.abs(x - 0.52) <= 0.05 + (y - 0.12) / 0.76 * 0.36 - 0.045;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let tree = { orn: [], slots: [], wish: [], thanks: [], seeded: false };
  const saveTree = () => persist('tree', tree);
  const newId = () => crypto.randomBytes(6).toString('hex');
  // a new free spot in the emptiest place on the branches
  function addSlot() {
    const used = [...tree.orn.filter(o => o.x != null).map(o => [o.x, o.y]), ...tree.slots.map(s => [s.x, s.y])];
    let best = null, bestD = -1;
    for (let k = 0; k < 400; k++) {
      const p = [0.1 + Math.random() * 0.8, 0.2 + Math.random() * 0.6];
      if (!onBranches(p[0], p[1])) continue;
      let d = Math.min(...BAKED.map(b => dist(p, b) * 1.15), ...used.map(u => dist(p, u)), 1);
      if (d > bestD) { bestD = d; best = p; }
    }
    if (!best) best = [0.52, 0.5];
    tree.slots.push({ id: newId(), x: +best[0].toFixed(4), y: +best[1].toFixed(4) });
  }
  function ensureSlots() {
    if (!tree.orn.length && !tree.slots.length) START_SLOTS.forEach(p => tree.slots.push({ id: newId(), x: p[0], y: p[1] }));
    while (tree.slots.length < 2) addSlot();
  }
  function seedTree() {
    if (tree.seeded) return;
    tree.seeded = true;
    if (!tree.wish.length) EXAMPLE_WISHES.forEach(([text, color], i) => tree.wish.push({ id: newId(), text, name: '', color, at: i }));
    if (!tree.thanks.length) EXAMPLE_THANKS.forEach(([to, text, color, magnet], i) => tree.thanks.push({ id: newId(), to, text, name: '', color, magnet, at: i }));
  }
  const hits = new Map(); // simple limit: 30 additions a minute from one address
  const slow = req => { const k = String(req.get('x-forwarded-for') || req.ip).split(',')[0].trim(), n = (hits.get(k) || []).filter(t => Date.now() - t < 60000); n.push(Date.now()); hits.set(k, n); return n.length > 30; };
  const treeState = () => ({ active: !!settings.treeActive, orn: tree.orn, slots: tree.slots, wish: tree.wish, thanks: tree.thanks });
  app.get('/api/tree', (req, res) => res.json(treeState()));
  app.post('/api/tree/active', guard, json, async (req, res) => {
    const prev = settings.treeActive; settings.treeActive = !!(req.body && req.body.active);
    try { await saveSettings(); res.json({ active: settings.treeActive }); } catch (e) { settings.treeActive = prev; fail(res, e); }
  });
  const closed = (req, res) => { if (!settings.treeActive) { res.status(403).json({ error: 'This page is closed right now' }); return true; } if (slow(req)) { res.status(429).json({ error: 'Too fast. Wait a little' }); return true; } return false; };
  // hang an ornament on a free slot (the server decides, so two people can never take the same spot)
  app.post('/api/tree/orn', json, async (req, res) => {
    if (closed(req, res)) return;
    const b = req.body || {};
    if (!ORN.includes(b.type)) return res.status(400).json({ error: 'Something went wrong' });
    const i = tree.slots.findIndex(s => s.id === String(b.slotId));
    if (i < 0) return res.status(409).json({ error: 'This spot was just taken', ...treeState() });
    if (tree.orn.length >= 600) return res.status(400).json({ error: 'No more room here' });
    const backup = JSON.stringify(tree);
    const [slot] = tree.slots.splice(i, 1);
    const orn = { id: newId(), type: b.type, slotId: slot.id, x: slot.x, y: slot.y, at: Date.now() };
    tree.orn.push(orn); ensureSlots();
    try { await saveTree(); res.json({ ...treeState(), placed: orn }); } catch (e) { tree = JSON.parse(backup); fail(res, e); }
  });
  function treeAdd(kind, cap, make) {
    app.post(`/api/tree/${kind}`, json, async (req, res) => {
      if (closed(req, res)) return;
      const item = make(req.body || {});
      if (!item) return res.status(400).json({ error: 'Fill in the text' });
      if (tree[kind].length >= cap) return res.status(400).json({ error: 'No more room here' });
      item.id = newId(); item.at = Date.now();
      tree[kind].push(item);
      try { await saveTree(); res.json(item); } catch (e) { tree[kind].pop(); fail(res, e); }
    });
  }
  const color = v => (CARD_COLORS.includes(v) ? v : 'cream');
  treeAdd('wish', 2000, b => str(b.text, 120) ? { text: str(b.text, 120), name: str(b.name, 30), color: color(b.color) } : null);
  treeAdd('thanks', 2000, b => str(b.text, 200) && str(b.to, 40) ? { to: str(b.to, 40), text: str(b.text, 200), name: str(b.name, 30), color: color(b.color), magnet: MAGNETS.includes(b.magnet) ? b.magnet : 'star' } : null);
  // the host removes an inappropriate item: DELETE /api/tree/<orn|wish|thanks>/<id> with the admin code
  app.delete('/api/tree/:kind/:id', guard, async (req, res) => {
    const list = ['orn', 'wish', 'thanks'].includes(req.params.kind) ? tree[req.params.kind] : null; if (!list) return res.status(404).json({ error: 'Not found' });
    const i = list.findIndex(x => x.id === req.params.id); if (i < 0) return res.status(404).json({ error: 'Not found' });
    const [gone] = list.splice(i, 1);
    try { await saveTree(); res.json({ ok: true }); } catch (e) { list.splice(i, 0, gone); fail(res, e); }
  });

  return init().then(warmMedia); // loading goes on in the background, the site opens at once
};
