const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

let pid = localStorage.getItem('qpid');
if (!pid) { pid = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)); localStorage.setItem('qpid', pid); }

const socket = io('/quiz');
let joined = null;      // {name, code, admin}
let me = null;          // {id,isAdmin,code}
let st = null;          // latest state
let curQ = null;        // current question payload
let rv = null;          // last reveal payload
let myAnswer = null;    // my answer for the current question
let answered = false;
let quizList = [];
let screenKey = '';

$('name').value = localStorage.getItem('qname') || '';
$('code').value = localStorage.getItem('qcode') || '';

function showErr(t) { $('err').textContent = t; $('err').hidden = !t; }

function doJoin() {
  const name = $('name').value.trim(), code = $('code').value.trim().toUpperCase(), admin = $('admin').value.trim();
  if (!name || !code) return showErr('Enter your name and room code');
  showErr('');
  localStorage.setItem('qname', name); localStorage.setItem('qcode', code);
  joined = { name, code, admin };
  socket.emit('join', { ...joined, pid });
}
$('joinBtn').onclick = doJoin;
['name', 'code', 'admin'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') doJoin(); }));

socket.on('joinError', t => { joined = null; sessionStorage.removeItem('qjoin'); showErr(t); });
socket.on('joined', info => {
  me = info;
  sessionStorage.setItem('qjoin', JSON.stringify(joined));
  $('login').hidden = true; $('game').hidden = false; Bgm.start();
  $('roomInfo').textContent = 'Room ' + info.code + (info.isAdmin ? ' · host' : '');
  screenKey = '';
});
socket.on('connect', () => { $('conn').hidden = true; const j = joined || JSON.parse(sessionStorage.getItem('qjoin') || 'null'); if (j) { joined = j; socket.emit('join', { ...j, pid }); } });
socket.on('disconnect', () => { if (me) $('conn').hidden = false; });
$('leaveBtn').onclick = () => { sessionStorage.removeItem('qjoin'); socket.disconnect(); location.href = '/'; };

socket.on('state', s => {
  const prev = st; st = s;
  renderPlayers();
  const key = s.phase + '|' + s.quizId + '|' + (me && me.isAdmin);
  if (key !== screenKey && s.phase !== 'question' && s.phase !== 'reveal') { screenKey = key; renderScreen(); }
  if (s.phase === 'question') { const el = $('ansCnt'); if (el) el.textContent = answeredText(); }
  if (s.phase === 'reveal' && prev && prev.phase !== 'reveal') { /* wait for the reveal event */ }
});
socket.on('question', q => {
  curQ = q; rv = null; answered = !!q.answered; myAnswer = null;
  screenKey = 'question' + q.index; renderScreen();
});
socket.on('answered', () => { answered = true; lockAnswer(); });
socket.on('tick', t => {
  const el = $('tm'); if (el) el.textContent = t + 's';
  const bf = $('bf'); if (bf) { const total = st && st.phase === 'reveal' ? 7 : (curQ ? curQ.time : 1); bf.style.width = Math.max(0, t / total * 100) + '%'; }
});
socket.on('reveal', r => { rv = r; screenKey = 'reveal'; renderScreen(); });

function sorted() { return [...st.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)); }
function answeredText() { const on = st.players.filter(p => p.online); return on.filter(p => p.answered).length + ' / ' + on.length + ' answered'; }

function renderPlayers() {
  const list = sorted();
  $('players').innerHTML = list.map(p => `<div class="qp${p.online ? '' : ' off'}${me && p.id === me.id ? ' me' : ''}">
    <span class="qpn"><i class="dot${p.answered && st.phase === 'question' ? ' on' : ''}"></i>${esc(p.name)}${p.isAdmin ? ' <em>host</em>' : ''}</span><b>${p.score}</b></div>`).join('');
}

function ranks(list) {
  let place = 0, last = null;
  return list.map((p, i) => { if (p.score !== last) { place = i + 1; last = p.score; } return { ...p, place }; });
}

function renderScreen() {
  const el = $('screen');
  if (!st) return;
  if (st.phase === 'lobby') return renderLobby(el);
  if (st.phase === 'question' && curQ) return renderQuestion(el);
  if (st.phase === 'reveal' && rv) return renderReveal(el);
  if (st.phase === 'end') return renderEnd(el);
}

async function renderLobby(el) {
  Bgm.duck(false);
  const admin = me.isAdmin;
  el.innerHTML = `<div class="pad center">
    <div class="label">Room code</div><div class="bigCode">${esc(st.code)}</div>
    ${admin ? `<div class="lobbyForm"><label class="label">Quiz</label><select id="qsel" class="input"><option value="">Choose a quiz…</option></select>
      <button id="startBtn" class="btn-primary" ${st.quizId ? '' : 'disabled'}>Start quiz</button>
      <a class="muted" href="quizzes.html" target="_blank">Open quiz builder</a></div>`
    : `<p class="waitMsg">${st.quizTitle ? 'Quiz: <b>' + esc(st.quizTitle) + '</b><br>' : ''}Waiting for the host to start…</p>`}
    <p class="muted">${st.players.filter(p => p.online).length} player(s) in the room</p></div>`;
  if (!admin) return;
  try { quizList = await (await fetch('/api/quizzes')).json(); } catch { quizList = []; }
  const sel = $('qsel'); if (!sel) return;
  sel.innerHTML = '<option value="">Choose a quiz…</option>' + quizList.map(q => `<option value="${q.id}">${esc(q.title)} (${q.count} questions)</option>`).join('');
  sel.value = st.quizId || '';
  sel.onchange = () => sel.value && socket.emit('selectQuiz', sel.value);
  $('startBtn').onclick = () => socket.emit('start');
}

function renderQuestion(el) {
  const q = curQ;
  el.innerHTML = `<div class="pad">
    <div class="qtop"><span class="label">Question ${q.index} / ${q.total}</span><span id="ansCnt" class="label">${st ? answeredText() : ''}</span><span id="tm" class="timer">${q.timeLeft}s</span></div>
    <div class="bar"><i id="bf" style="width:${q.timeLeft / q.time * 100}%"></i></div>
    <h2 class="qtext">${esc(q.text)}</h2>
    ${q.image ? `<img class="qimg" src="${q.image}" alt="">` : ''}
    ${mediaHtml(q.media)}
    ${q.type === 'choice'
      ? `<div class="opts">${q.options.map((o, i) => `<button class="opt c${i}" data-i="${i}"><span class="ltr">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>`
      : `<div class="textAns"><input id="ans" class="input" placeholder="Type your answer…" maxlength="60" autocomplete="off"><button id="sendAns" class="btn-primary">Send</button></div>`}
    <div id="lockMsg" class="lockMsg" hidden>Answer locked. Waiting for the others…</div>
    ${me.isAdmin ? '<div class="hostRow"><button id="skipBtn" class="btn-ghost">End question now</button><button id="stopBtn" class="btn-ghost">Stop quiz</button></div>' : ''}
  </div>`;
  if (q.type === 'choice') el.querySelectorAll('.opt').forEach(b => b.onclick = () => { if (answered) return; myAnswer = +b.dataset.i; socket.emit('answer', myAnswer); });
  else {
    const send = () => { const v = $('ans').value.trim(); if (!v || answered) return; myAnswer = v; socket.emit('answer', v); };
    $('sendAns').onclick = send; $('ans').addEventListener('keydown', e => { if (e.key === 'Enter') send(); }); $('ans').focus();
  }
  if (me.isAdmin) { $('skipBtn').onclick = () => socket.emit('skip'); $('stopBtn').onclick = () => confirm('Stop the quiz now?') && socket.emit('stopGame'); }
  if (answered) lockAnswer();
  Bgm.duck(!!q.media); startMedia(q.media);
}
function lockAnswer() {
  const el = $('screen');
  el.querySelectorAll('.opt').forEach(b => { b.disabled = true; if (myAnswer !== null && +b.dataset.i === myAnswer) b.classList.add('picked'); });
  const a = $('ans'), s = $('sendAns'); if (a) { a.disabled = true; } if (s) s.disabled = true;
  const m = $('lockMsg'); if (m) m.hidden = false;
}

function renderReveal(el) {
  Bgm.duck(false);
  const q = curQ, g = rv.gains[me.id] || { gain: 0, answered: false };
  const top = ranks(sorted()).slice(0, 5);
  const verdict = g.gain > 0 ? `<div class="verdict ok">Correct! +${g.gain} points</div>` : g.answered ? '<div class="verdict bad">Not this time</div>' : '<div class="verdict bad">Time is up — no answer</div>';
  el.innerHTML = `<div class="pad">
    <div class="qtop"><span class="label">Question ${q.index} / ${q.total}</span><span></span><span id="tm" class="timer">${st.phase === 'reveal' ? 7 : ''}s</span></div>
    <div class="bar"><i id="bf" style="width:100%"></i></div>
    <h2 class="qtext">${esc(q.text)}</h2>
    ${verdict}
    ${q.type === 'choice'
      ? `<div class="opts">${q.options.map((o, i) => `<div class="opt c${i} ${i === rv.correct ? 'right' : 'dim'}${myAnswer === i ? ' picked' : ''}"><span class="ltr">${LETTERS[i]}</span><span>${esc(o)}</span><b class="cnt">${rv.counts[i]}</b></div>`).join('')}</div>`
      : `<div class="textRes">Accepted answer${rv.answers.length > 1 ? 's' : ''}: <b>${rv.answers.map(esc).join(', ')}</b></div>`}
    <div class="label" style="margin:16px 0 8px">Top 5</div>
    <div class="miniBoard">${top.map(p => `<div class="mb${p.id === me.id ? ' me' : ''}"><span class="pl">${p.place}</span><span class="nm">${esc(p.name)}</span><b>${p.score}</b></div>`).join('')}</div>
    ${me.isAdmin ? `<div class="hostRow"><button id="nextBtn" class="btn-primary">${rv.last ? 'Show results' : 'Next question'}</button></div>` : ''}
  </div>`;
  if (me.isAdmin) $('nextBtn').onclick = () => socket.emit('next');
}

function renderEnd(el) {
  Bgm.duck(false);
  const list = ranks(sorted());
  const podium = list.filter(p => p.place <= 3);
  el.innerHTML = `<div class="pad center">
    <div class="label">Quiz finished</div><h2 class="gradient-text bigTitle">Results</h2>
    <div class="podium">${podium.map(p => `<div class="pod p${p.place}${me && p.id === me.id ? ' me' : ''}"><div class="place">${p.place}</div><div class="pn">${esc(p.name)}</div><div class="ps">${p.score} pts · ${p.correct} correct</div></div>`).join('')}</div>
    <div class="fullBoard">${list.filter(p => p.place > 3).map(p => `<div class="mb${p.id === me.id ? ' me' : ''}"><span class="pl">${p.place}</span><span class="nm">${esc(p.name)}</span><span class="muted">${p.correct} correct</span><b>${p.score}</b></div>`).join('')}</div>
    ${me.isAdmin ? '<div class="hostRow"><button id="againBtn" class="btn-primary">Play again</button><button id="lobbyBtn" class="btn-ghost">Back to lobby</button></div>' : '<p class="muted">Waiting for the host…</p>'}
  </div>`;
  if (me.isAdmin) { $('againBtn').onclick = () => socket.emit('start'); $('lobbyBtn').onclick = () => socket.emit('backToLobby'); }
}

// ---------- clips (YouTube link or audio/video file) ----------
function ytId(u) { const m = String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/); return m ? m[1] : null; }
function mediaHtml(m) {
  if (!m) return '';
  const id = ytId(m.url);
  const hide = m.audioOnly ? ' hideVid' : '';
  if (id) return `<div class="clip${hide}" data-yt="${id}"><div class="clipBox"><iframe id="ytf" allow="autoplay; encrypted-media" allowfullscreen referrerpolicy="origin"></iframe></div>${m.audioOnly ? '<div class="listen">Listen to the clip…</div>' : ''}<button id="replay" class="btn-ghost small">&#8635; Replay</button></div>`;
  const video = /\.(mp4|webm|mov)(\?|#|$)/i.test(m.url);
  return `<div class="clip${hide}">${video ? '<video id="mel" playsinline></video>' : ''}${!video || m.audioOnly ? '' : ''}${video ? '' : '<audio id="mel"></audio><div class="listen">Listen to the clip…</div>'}<button id="replay" class="btn-ghost small">&#8635; Replay</button></div>`;
}
function startMedia(m) {
  if (!m) return;
  const box = document.querySelector('.clip'); if (!box) return;
  const play = () => {
    const yt = box.dataset.yt;
    if (yt) {
      const f = $('ytf'); const q = new URLSearchParams({ autoplay: 1, start: m.start || 0, rel: 0, playsinline: 1, modestbranding: 1 });
      if (m.end) q.set('end', m.end);
      f.src = 'https://www.youtube-nocookie.com/embed/' + yt + '?' + q + '&_=' + Date.now();
      return;
    }
    const el = $('mel'); if (!el) return;
    if (!el.src) el.src = m.url;
    el.currentTime = m.start || 0;
    el.ontimeupdate = () => { if (m.end && el.currentTime >= m.end) { el.pause(); } };
    const p = el.play(); if (p && p.catch) p.catch(() => {});
  };
  $('replay').onclick = play;
  play();
}

// ---------- background music (optional: put a file named quiz-music.mp3 into public/) ----------
const Bgm = (() => {
  const a = new Audio('quiz-music.mp3'); a.loop = true; a.preload = 'none';
  let ok = false, ducked = false, muted = localStorage.getItem('qmuted') === '1';
  let vol = parseFloat(localStorage.getItem('qvol')); if (!(vol >= 0 && vol <= 1)) vol = 0.3;
  const sync = () => { a.volume = vol; a.muted = muted; const want = ok && !ducked && !muted; if (want && a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); } else if (!want && !a.paused) a.pause(); };
  const ui = () => { const b = $('bgmBtn'), r = $('bgmVol'); if (!b) return; b.hidden = r.hidden = !ok; b.textContent = muted ? '\u{1F507}' : '\u{1F50A}'; r.value = Math.round(vol * 100); };
  fetch('quiz-music.mp3', { method: 'HEAD' }).then(r => { ok = r.ok && /audio|mpeg|octet/.test(r.headers.get('content-type') || 'audio'); ui(); sync(); }).catch(() => {});
  document.addEventListener('click', () => sync(), { once: false });
  return {
    start() { ui(); sync(); },
    duck(v) { ducked = v; sync(); },
    toggle() { muted = !muted; localStorage.setItem('qmuted', muted ? '1' : '0'); ui(); sync(); },
    setVol(v) { vol = v / 100; localStorage.setItem('qvol', vol); if (muted && v > 0) { muted = false; localStorage.setItem('qmuted', '0'); } ui(); sync(); }
  };
})();
window.addEventListener('DOMContentLoaded', () => {
  $('bgmBtn').onclick = () => Bgm.toggle();
  $('bgmVol').oninput = e => Bgm.setVol(+e.target.value);
});
