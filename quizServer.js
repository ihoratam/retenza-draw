// Quiz module: quiz storage, builder API, shareable link quizzes with results.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA_DIR, 'quizzes.json');


let quizzes = [];
function load() {
  try { quizzes = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (!Array.isArray(quizzes)) throw 0; }
  catch { quizzes = []; save(); }
}
// Quizzes bundled in the repo (seed/*.json) are added on start-up if missing, so they survive redeploys on hosts with a temporary disk.
function addSeeds() {
  let changed = false;
  try {
    for (const f of fs.readdirSync(path.join(__dirname, 'seed')).filter(f => f.endsWith('.json'))) {
      const q = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed', f), 'utf8'));
      if (q.id && !quizzes.some(x => x.id === q.id)) { quizzes.push({ id: q.id, active: q.active === true, ...sanitize(q) }); changed = true; }
    }
  } catch (e) { if (e.code !== 'ENOENT') console.error('[quiz] seed failed:', e.message); }
  if (changed) save();
}
function save() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(quizzes));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) { console.error('[quiz] save failed:', e.message); }
}

const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
function sanitize(q) {
  const questions = (Array.isArray(q.questions) ? q.questions : []).slice(0, 100).map(x => {
    const type = x.type === 'text' ? 'text' : 'choice';
    const out = {
      type, text: str(x.text, 300),
      image: typeof x.image === 'string' && x.image.startsWith('data:image/') && x.image.length < 700000 ? x.image : '',
      time: Math.min(120, Math.max(5, parseInt(x.time) || 20)),
      options: [], correct: 0, answers: []
    };
    const m = x.media;
    if (m && typeof m.url === 'string' && /^(\/media\/[\w.\-]+|https?:\/\/\S+)$/.test(m.url.trim()) && m.url.length < 400) {
      out.media = { url: m.url.trim(), start: Math.min(7200, Math.max(0, parseInt(m.start) || 0)), end: Math.min(7200, Math.max(0, parseInt(m.end) || 0)), audioOnly: !!m.audioOnly };
    }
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

module.exports = function attach(app, io, ADMIN_CODE) {
  load(); addSeeds();
  const isAdmin = req => req.get('x-admin-code') === ADMIN_CODE;
  const guard = (req, res, next) => (isAdmin(req) ? next() : res.status(403).json({ error: 'Wrong admin code' }));
  const json = express.json({ limit: '5mb' });

  // clips uploaded from the builder (audio/video). Note: on hosts with a temporary disk they are lost on redeploy.
  const MEDIA_DIR = path.join(DATA_DIR, 'media');
  const EXT = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
  app.use('/media', express.static(MEDIA_DIR));
  app.post('/api/media', guard, express.raw({ type: () => true, limit: '40mb' }), (req, res) => {
    const ext = EXT[String(req.get('content-type') || '').split(';')[0].toLowerCase()];
    if (!ext || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Unsupported file. Use mp3, m4a, wav, ogg, mp4 or webm (max 40 MB).' });
    try {
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
      const name = crypto.randomBytes(8).toString('hex') + '.' + ext;
      fs.writeFileSync(path.join(MEDIA_DIR, name), req.body);
      res.json({ url: '/media/' + name });
    } catch (e) { res.status(500).json({ error: 'Could not save the file' }); }
  });
  // tells the builder whether a YouTube video can be embedded (many official videos block it)
  app.get('/api/yt-check', guard, async (req, res) => {
    const u = String(req.query.url || '');
    if (!/^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//i.test(u)) return res.json({ ok: null, reason: '' });
    if (typeof fetch !== 'function') return res.json({ ok: null, reason: 'Could not check this link' });
    try {
      const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(u), { signal: AbortSignal.timeout(8000) });
      if (r.ok) { const d = await r.json().catch(() => ({})); return res.json({ ok: true, title: d.title || '' }); }
      if (r.status === 401 || r.status === 403) return res.json({ ok: false, reason: 'The owner has disabled embedding for this video. It will not play in the quiz. Pick another video or upload a file.' });
      if (r.status === 404) return res.json({ ok: false, reason: 'Video not found, or it is private.' });
      res.json({ ok: null, reason: 'Could not check this link' });
    } catch { res.json({ ok: null, reason: 'Could not check this link' }); }
  });
  app.get('/api/admin-check', guard, (req, res) => res.json({ ok: true }));
  app.get('/api/quizzes', (req, res) => res.json(quizzes.map(q => ({ id: q.id, title: q.title, description: q.description, count: q.questions.length, active: !!q.active }))));
  app.get('/api/quizzes/:id', guard, (req, res) => {
    const q = quizzes.find(x => x.id === req.params.id);
    q ? res.json(q) : res.status(404).json({ error: 'Not found' });
  });
  app.post('/api/quizzes', guard, json, (req, res) => {
    const q = { id: crypto.randomUUID(), active: false, ...sanitize(req.body || {}) };
    if (!q.questions.length) return res.status(400).json({ error: 'Add at least one complete question' });
    quizzes.push(q); save(); res.json(q);
  });
  app.put('/api/quizzes/:id', guard, json, (req, res) => {
    const i = quizzes.findIndex(x => x.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: 'Not found' });
    const q = { id: quizzes[i].id, active: !!quizzes[i].active, ...sanitize(req.body || {}) };
    if (!q.questions.length) return res.status(400).json({ error: 'Add at least one complete question' });
    quizzes[i] = q; save(); res.json(q);
  });
  app.delete('/api/quizzes/:id', guard, (req, res) => {
    quizzes = quizzes.filter(x => x.id !== req.params.id); save(); res.json({ ok: true });
  });

  // background music for the quiz, uploaded from the dashboard (stored next to the clips)
  const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
  let settings = {};
  try { settings = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) || {}; } catch { settings = {}; }
  const saveSettings = () => { try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings)); } catch (e) { console.error('[quiz] settings save failed:', e.message); } };
  app.get('/api/settings', (req, res) => res.json({ bgm: settings.bgm || null }));
  app.post('/api/settings/bgm', guard, express.raw({ type: () => true, limit: '40mb' }), (req, res) => {
    const type = String(req.get('content-type') || '').split(';')[0].toLowerCase(), ext = EXT[type];
    if (!ext || !type.startsWith('audio/') || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Upload an audio file (mp3, m4a, wav or ogg, max 40 MB).' });
    try {
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
      const name = 'bgm-' + crypto.randomBytes(6).toString('hex') + '.' + ext;
      fs.writeFileSync(path.join(MEDIA_DIR, name), req.body);
      settings.bgm = '/media/' + name; saveSettings(); res.json({ bgm: settings.bgm });
    } catch { res.status(500).json({ error: 'Could not save the file' }); }
  });
  app.delete('/api/settings/bgm', guard, (req, res) => { settings.bgm = null; saveSettings(); res.json({ ok: true }); });

  // ---------- activate / deactivate, results, shareable solo play ----------
  const RESULTS_FILE = path.join(DATA_DIR, 'results.json');
  let results = [];
  try { results = JSON.parse(fs.readFileSync(RESULTS_FILE, 'utf8')); if (!Array.isArray(results)) results = []; } catch { results = []; }
  const saveResults = () => { try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(RESULTS_FILE, JSON.stringify(results.slice(-5000))); } catch (e) { console.error('[quiz] results save failed:', e.message); } };
  const board = quizId => {
    const best = new Map();
    results.filter(x => x.quizId === quizId).forEach(x => {
      const k = x.name.toLowerCase(), b = best.get(k);
      if (!b || x.score > b.score || (x.score === b.score && (x.ms || 1e9) < (b.ms || 1e9))) best.set(k, x);
    });
    return [...best.values()].sort((a, b) => b.score - a.score || (a.ms || 1e9) - (b.ms || 1e9));
  };

  app.post('/api/quizzes/:id/active', guard, json, (req, res) => {
    const q = quizzes.find(x => x.id === req.params.id);
    if (!q) return res.status(404).json({ error: 'Not found' });
    q.active = !!(req.body && req.body.active); save(); res.json({ id: q.id, active: q.active });
  });
  app.get('/api/quizzes/:id/results', guard, (req, res) => {
    res.json(results.filter(x => x.quizId === req.params.id).sort((a, b) => b.score - a.score || (a.ms || 1e9) - (b.ms || 1e9)));
  });
  app.delete('/api/quizzes/:id/results', guard, (req, res) => {
    results = results.filter(x => x.quizId !== req.params.id); saveResults(); res.json({ ok: true });
  });

  // solo play through a shared link: the server keeps the answers, the browser only gets the questions
  const attempts = new Map();
  setInterval(() => { const old = Date.now() - 3 * 3600 * 1000; attempts.forEach((a, k) => { if (a.at < old) attempts.delete(k); }); }, 10 * 60 * 1000).unref();
  const summary = a => {
    const b = board(a.quiz.id), rank = b.findIndex(x => x.name.toLowerCase() === a.name.toLowerCase()) + 1;
    return { score: a.score, correct: a.correct, total: a.quiz.questions.length, rank, participants: b.length, leaderboard: b.slice(0, 10).map(x => ({ name: x.name, score: x.score, correct: x.correct, total: x.total })) };
  };
  app.get('/api/play/attempt/:aid/question', (req, res) => {
    const a = attempts.get(req.params.aid);
    if (!a) return res.status(404).json({ error: 'Session expired' });
    if (a.done) return res.json({ done: true, ...summary(a) });
    const q = a.quiz.questions[a.qi];
    if (!a.shownAt) a.shownAt = Date.now();
    res.json({ index: a.qi + 1, total: a.quiz.questions.length, type: q.type, text: q.text, image: q.image, options: q.options, time: q.time, media: q.media || null,
      timeLeft: Math.max(0, Math.ceil(q.time - (Date.now() - a.shownAt) / 1000)) });
  });
  app.post('/api/play/attempt/:aid/answer', json, (req, res) => {
    const a = attempts.get(req.params.aid);
    if (!a || a.done) return res.status(404).json({ error: 'Session expired' });
    if (!a.shownAt) return res.status(400).json({ error: 'Question not shown yet' });
    const q = a.quiz.questions[a.qi], ms = Date.now() - a.shownAt;
    let value = req.body ? req.body.value : null, answered = false, ok = false, gain = 0;
    if (ms <= q.time * 1000 + 1500 && value != null && value !== '') {
      if (q.type === 'choice') { value = parseInt(value); answered = value >= 0 && value < q.options.length; }
      else { value = str(value, 60); answered = value !== ''; }
      if (answered && isCorrect(q, value)) { ok = true; gain = 500 + Math.round(500 * Math.max(0, 1 - ms / (q.time * 1000))); }
    }
    a.score += gain; if (ok) a.correct++; a.totalMs += Math.min(ms, q.time * 1000);
    const out = { answered }; // right/wrong and points are not revealed during the quiz
    a.qi++; a.shownAt = 0;
    if (a.qi >= a.quiz.questions.length) {
      a.done = true;
      results.push({ id: crypto.randomUUID(), quizId: a.quiz.id, name: a.name, telegram: a.telegram, score: a.score, correct: a.correct, total: a.quiz.questions.length, ms: a.totalMs, mode: 'solo', at: Date.now() });
      saveResults(); out.done = true; Object.assign(out, summary(a));
    }
    res.json(out);
  });
  app.get('/api/play/:id', (req, res) => {
    const q = quizzes.find(x => x.id === req.params.id);
    if (!q) return res.status(404).json({ error: 'Quiz not found' });
    res.json({ id: q.id, title: q.title, description: q.description, count: q.questions.length, active: !!q.active, leaderboard: board(q.id).slice(0, 3).map(x => ({ name: x.name, score: x.score })) });
  });
  app.post('/api/play/:id/start', json, (req, res) => {
    const q = quizzes.find(x => x.id === req.params.id);
    if (!q) return res.status(404).json({ error: 'Quiz not found' });
    if (!q.active) return res.status(403).json({ error: 'This quiz is not active right now' });
    const name = str(req.body && req.body.name, 30);
    if (!name) return res.status(400).json({ error: 'Enter your name' });
    const aid = crypto.randomBytes(12).toString('hex');
    attempts.set(aid, { aid, quiz: JSON.parse(JSON.stringify(q)), name, telegram: str(req.body.telegram, 40), score: 0, correct: 0, totalMs: 0, qi: 0, shownAt: 0, done: false, at: Date.now() });
    console.log(`[quiz solo] ${name} started "${q.title}"`);
    res.json({ aid, total: q.questions.length });
  });

  // answer check shared by the link quizzes
  function isCorrect(q, value) {
    if (q.type === 'choice') return Number.isInteger(value) && value === q.correct;
    return typeof value === 'string' && q.answers.some(a => norm(a) === norm(value));
  }
};
