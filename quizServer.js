// Quiz module: quiz storage + REST API for the builder + live game on the /quiz Socket.IO namespace.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const FILE = path.join(DATA_DIR, 'quizzes.json');

const SAMPLE = [{
  id: 'new-year-sample',
  title: 'New Year Quiz (sample)',
  description: 'A short warm-up quiz. Edit it or create your own in the builder.',
  questions: [
    { type: 'choice', text: 'Какой салат считается главным на русском новогоднем столе?', image: '', options: ['Цезарь', 'Оливье', 'Греческий', 'Винегрет'], correct: 1, answers: [], time: 20 },
    { type: 'choice', text: 'В какой стране Новый год наступает первым (из крупных стран)?', image: '', options: ['Новая Зеландия', 'Япония', 'Австралия', 'Россия'], correct: 0, answers: [], time: 20 },
    { type: 'choice', text: 'Верно ли, что шампанское нужно открывать с громким хлопком?', image: '', options: ['True', 'False'], correct: 1, answers: [], time: 15 },
    { type: 'text', text: 'Как зовут внучку Деда Мороза?', image: '', options: [], correct: 0, answers: ['Снегурочка'], time: 25 },
    { type: 'choice', text: 'Сколько ударов делают куранты Спасской башни в полночь?', image: '', options: ['10', '12', '24', '7'], correct: 1, answers: [], time: 20 },
    { type: 'text', text: 'Какой фрукт традиционно ассоциируется с новогодним столом? (оранжевый, цитрус)', image: '', options: [], correct: 0, answers: ['мандарин', 'мандарины'], time: 25 }
  ]
}];

let quizzes = [];
function load() {
  try { quizzes = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (!Array.isArray(quizzes)) throw 0; }
  catch { quizzes = SAMPLE; save(); }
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
  function recordLive(r) {
    if (!r.quiz) return;
    r.players.forEach(p => results.push({ id: crypto.randomUUID(), quizId: r.quizId, name: p.name, telegram: '', score: p.score, correct: p.correct, total: r.quiz.questions.length, ms: 0, mode: 'live', at: Date.now() }));
    saveResults();
  }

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

  // ---------- live game ----------
  const nsp = io.of('/quiz');
  const rooms = new Map();
  const REVEAL_TIME = 7;

  const publicState = r => ({
    code: r.code, phase: r.phase, quizId: r.quizId, quizTitle: r.quiz ? r.quiz.title : null,
    qIndex: r.qi + 1, qTotal: r.quiz ? r.quiz.questions.length : 0,
    players: [...r.players.values()].map(p => ({ id: p.id, name: p.name, score: p.score, correct: p.correct, online: p.online, isAdmin: p.isAdmin, answered: r.answers.has(p.pid) }))
  });
  const emitState = r => nsp.to(r.code).emit('state', publicState(r));
  const stop = r => { clearInterval(r.timer); r.timer = null; };
  const questionPayload = r => {
    const q = r.quiz.questions[r.qi];
    return { index: r.qi + 1, total: r.quiz.questions.length, type: q.type, text: q.text, image: q.image, options: q.options, time: q.time, timeLeft: r.timeLeft, media: q.media || null };
  };

  function startGame(r) {
    r.players.forEach(p => { p.score = 0; p.correct = 0; });
    r.qi = -1;
    nextQuestion(r);
  }
  function nextQuestion(r) {
    stop(r);
    if (++r.qi >= r.quiz.questions.length) return endGame(r);
    const q = r.quiz.questions[r.qi];
    r.phase = 'question'; r.answers = new Map(); r.timeLeft = q.time; r.startedAt = Date.now();
    emitState(r);
    nsp.to(r.code).emit('question', questionPayload(r));
    r.timer = setInterval(() => {
      r.timeLeft--;
      nsp.to(r.code).emit('tick', r.timeLeft);
      if (r.timeLeft <= 0) endQuestion(r);
    }, 1000);
  }
  function isCorrect(q, value) {
    if (q.type === 'choice') return Number.isInteger(value) && value === q.correct;
    return typeof value === 'string' && q.answers.some(a => norm(a) === norm(value));
  }
  function endQuestion(r) {
    if (r.phase !== 'question') return;
    stop(r);
    const q = r.quiz.questions[r.qi];
    const counts = q.options.map(() => 0);
    const gains = {};
    r.players.forEach(p => {
      const a = r.answers.get(p.pid);
      let gain = 0;
      if (a) {
        if (q.type === 'choice' && Number.isInteger(a.value) && counts[a.value] !== undefined) counts[a.value]++;
        if (isCorrect(q, a.value)) {
          const frac = Math.max(0, 1 - a.ms / (q.time * 1000));
          gain = 500 + Math.round(500 * frac); p.score += gain; p.correct++;
        }
      }
      gains[p.id] = { gain, answered: !!a, correct: !!a && gain > 0, value: a ? a.value : null };
    });
    r.phase = 'reveal'; r.timeLeft = REVEAL_TIME;
    emitState(r);
    nsp.to(r.code).emit('reveal', { correct: q.type === 'choice' ? q.correct : null, answers: q.answers, counts, gains, last: r.qi + 1 >= r.quiz.questions.length });
    r.timer = setInterval(() => {
      r.timeLeft--;
      nsp.to(r.code).emit('tick', r.timeLeft);
      if (r.timeLeft <= 0) nextQuestion(r);
    }, 1000);
  }
  function endGame(r) {
    stop(r); r.phase = 'end'; emitState(r); recordLive(r);
  }

  function room(code) {
    if (!rooms.has(code)) rooms.set(code, { code, players: new Map(), phase: 'lobby', quizId: null, quiz: null, qi: -1, answers: new Map(), timeLeft: 0, timer: null, idle: null });
    return rooms.get(code);
  }

  nsp.on('connection', socket => {
    let r = null, me = null;
    const mustBeAdmin = () => r && me && me.isAdmin;

    socket.on('join', ({ name, code, admin, pid } = {}) => {
      name = str(name, 20); code = str(code, 12).toUpperCase(); pid = str(pid, 40);
      if (!name || !code || !pid) return socket.emit('joinError', 'Enter your name and room code');
      r = room(code); clearTimeout(r.idle);
      const wantAdmin = admin && admin === ADMIN_CODE;
      if (admin && !wantAdmin) { r = null; return socket.emit('joinError', 'Wrong admin code'); }
      me = r.players.get(pid);
      if (me) { // reconnect: take over
        if (me.socketId && me.socketId !== socket.id) nsp.sockets.get(me.socketId)?.disconnect(true);
        me.socketId = socket.id; me.online = true; me.name = name;
      } else {
        let n = name, k = 2;
        while ([...r.players.values()].some(p => p.name.toLowerCase() === n.toLowerCase())) n = `${name} (${k++})`;
        me = { pid, id: crypto.randomBytes(4).toString('hex'), name: n, score: 0, correct: 0, online: true, isAdmin: false, socketId: socket.id };
        r.players.set(pid, me);
      }
      if (wantAdmin) me.isAdmin = true;
      socket.join(r.code);
      socket.emit('joined', { id: me.id, isAdmin: me.isAdmin, code: r.code });
      emitState(r);
      if (r.phase === 'question') socket.emit('question', { ...questionPayload(r), answered: r.answers.has(pid) });
      console.log(`[quiz join] ${me.name} -> ${r.code}${me.isAdmin ? ' (admin)' : ''}`);
    });

    socket.on('selectQuiz', id => {
      if (!mustBeAdmin() || !['lobby', 'end'].includes(r.phase)) return;
      const q = quizzes.find(x => x.id === id);
      if (!q) return;
      r.quizId = q.id; r.quiz = q; r.phase = 'lobby'; emitState(r);
    });
    socket.on('start', () => {
      if (!mustBeAdmin() || !['lobby', 'end'].includes(r.phase) || !r.quiz) return;
      // use the freshest copy of the quiz (it may have been edited since it was selected)
      r.quiz = quizzes.find(x => x.id === r.quizId) || r.quiz;
      startGame(r);
    });
    socket.on('next', () => { if (mustBeAdmin() && r.phase === 'reveal') nextQuestion(r); });
    socket.on('skip', () => { if (mustBeAdmin() && r.phase === 'question') endQuestion(r); });
    socket.on('backToLobby', () => { if (mustBeAdmin() && r.phase === 'end') { r.phase = 'lobby'; r.players.forEach(p => { p.score = 0; p.correct = 0; }); emitState(r); } });
    socket.on('stopGame', () => { if (mustBeAdmin() && ['question', 'reveal'].includes(r.phase)) endGame(r); });

    socket.on('answer', value => {
      if (!r || !me || r.phase !== 'question' || r.answers.has(me.pid)) return;
      const q = r.quiz.questions[r.qi];
      if (q.type === 'choice') { value = parseInt(value); if (!(value >= 0 && value < q.options.length)) return; }
      else value = str(value, 60);
      if (value === '') return;
      r.answers.set(me.pid, { value, ms: Date.now() - r.startedAt });
      socket.emit('answered');
      emitState(r);
      if ([...r.players.values()].filter(p => p.online).every(p => r.answers.has(p.pid))) endQuestion(r);
    });

    socket.on('disconnect', () => {
      if (!r || !me || me.socketId !== socket.id) return;
      me.online = false;
      const cur = r, who = me;
      console.log(`[quiz leave] ${who.name} <- ${cur.code}`);
      // in the lobby, forget players who don't come back quickly; during a game keep their score
      setTimeout(() => {
        if (!who.online && cur.phase === 'lobby' && cur.players.get(who.pid) === who) { cur.players.delete(who.pid); emitState(cur); }
      }, 15000);
      emitState(cur);
      if (cur.phase === 'question' && [...cur.players.values()].some(p => p.online) &&
          [...cur.players.values()].filter(p => p.online).every(p => cur.answers.has(p.pid))) endQuestion(cur);
      if (![...cur.players.values()].some(p => p.online)) {
        cur.idle = setTimeout(() => { stop(cur); rooms.delete(cur.code); }, 10 * 60 * 1000);
      }
    });
  });
};
