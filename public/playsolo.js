const quizId = new URLSearchParams(location.search).get('quiz') || '';
const KEY = 'qaid:' + quizId;
let aid = null, timerId = null, cur = null, picked = null, busy = false;
const screen = () => $('screen');
const setScreen = h => { screen().innerHTML = h; };

async function jget(url) { const r = await fetch(url); const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'Error'), { status: r.status }); return d; }
async function jpost(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'Error'), { status: r.status }); return d;
}
const msg = (title, text) => setScreen(`<div class="pad center"><h2 class="bigTitle">${esc(title)}</h2><p class="waitMsg">${esc(text)}</p></div>`);

async function init() {
  if (!quizId) return msg('Quiz not found', 'This link is not complete. Ask the host for the correct link.');
  let info;
  try { info = await jget('/api/play/' + encodeURIComponent(quizId)); } catch (e) { return msg('Quiz not found', 'This quiz does not exist or was removed.'); }
  document.title = info.title + ' · Retenza';
  // continue an unfinished attempt after a page reload
  const saved = sessionStorage.getItem(KEY);
  if (saved) { aid = saved; Bgm.start(); try { return await loadQuestion(); } catch { sessionStorage.removeItem(KEY); aid = null; } }
  if (!info.active) return msg('This quiz is not active', 'It is closed right now. Ask the host to open it, then reload this page.');
  const bgm = await fetch('/api/settings').then(r => r.json()).then(x => x.bgm).catch(() => null);
  setScreen(`<div class="pad center">
    <div class="label">Retenza · Quiz</div><h2 class="bigTitle gradient-text">${esc(info.title)}</h2>
    ${info.description ? `<p class="waitMsg">${esc(info.description)}</p>` : ''}
    <p class="muted">${info.count} questions · faster correct answers earn more points</p>
    <div class="lobbyForm" style="margin-top:16px">
      <input id="sname" class="input" placeholder="Name Surname" maxlength="30" value="${esc(localStorage.getItem('sname') || '')}">
      <input id="stg" class="input" placeholder="Telegram (optional)" maxlength="40" value="${esc(localStorage.getItem('stg') || '')}">
      <div id="serr" class="qerr" hidden></div>
      <button id="sgo" class="btn-primary">Start quiz</button>
    </div>
    ${bgm ? '' : '<p class="creditLine">Music: &ldquo;Jingle Bells (Calm)&rdquo; by Kevin MacLeod (<a href="https://incompetech.com" target="_blank" rel="noopener">incompetech.com</a>)<br>Licensed under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">Creative Commons: By Attribution 3.0</a></p>'}</div>`);
  const go = async () => {
    const name = $('sname').value.trim(), tg = $('stg').value.trim();
    if (!name) { $('serr').textContent = 'Enter your name'; $('serr').hidden = false; return; }
    localStorage.setItem('sname', name); localStorage.setItem('stg', tg);
    try {
      const d = await jpost('/api/play/' + encodeURIComponent(quizId) + '/start', { name, telegram: tg });
      aid = d.aid; sessionStorage.setItem(KEY, aid); Bgm.start(); await loadQuestion();
    } catch (e) { $('serr').textContent = e.message; $('serr').hidden = false; }
  };
  $('sgo').onclick = go; $('sname').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

async function loadQuestion() {
  const q = await jget('/api/play/attempt/' + aid + '/question');
  if (q.done) return showEnd(q);
  cur = q; picked = null; busy = false;
  renderQuestion(q);
}

function renderQuestion(q) {
  Bgm.duck(!!q.media);
  setScreen(`<div class="pad qscreen">
    <div class="qtop"><span class="label">Question ${q.index} / ${q.total}</span><span></span><span id="tm" class="timer">${q.timeLeft}s</span></div>
    <div class="bar"><i id="bf" style="transition:none;width:${q.timeLeft / q.time * 100}%"></i></div>
    <div class="qmain">${fmtQuestion(q.text)}
    ${q.image ? `<img class="qimg" src="${q.image}" alt="">` : ''}
    ${mediaHtml(q.media)}
    ${q.type === 'choice'
      ? `<div class="opts${Math.max(...q.options.map(o => o.length)) > 44 ? ' one' : ''}">${q.options.map((o, i) => `<button class="opt c${i}" data-i="${i}"><span class="ltr">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>`
      : `<div class="textAns"><input id="ans" class="input" placeholder="Type your answer…" maxlength="60" autocomplete="off"><button id="sendAns" class="btn-primary">Send</button></div>`}
    </div>
    <div id="fb"></div></div>`);
  if (q.type === 'choice') screen().querySelectorAll('.opt').forEach(b => b.onclick = () => submit(+b.dataset.i));
  else { const send = () => { const v = $('ans').value.trim(); if (v) submit(v); }; $('sendAns').onclick = send; $('ans').addEventListener('keydown', e => { if (e.key === 'Enter') send(); }); $('ans').focus(); }
  startMedia(q.media);
  // countdown
  clearInterval(timerId);
  const end = Date.now() + q.timeLeft * 1000;
  timerId = setInterval(() => {
    const left = Math.max(0, (end - Date.now()) / 1000);
    const tm = $('tm'), bf = $('bf'); if (tm) tm.textContent = Math.ceil(left) + 's'; if (bf) bf.style.width = left / q.time * 100 + '%';
    if (left <= 0) { clearInterval(timerId); submit(null); }
  }, 200);
}

async function submit(value) {
  if (busy) return; busy = true; clearInterval(timerId); picked = value;
  screen().querySelectorAll('.opt').forEach(b => (b.disabled = true));
  const a = $('ans'), sb = $('sendAns'); if (a) a.disabled = true; if (sb) sb.disabled = true;
  let r;
  try { r = await jpost('/api/play/attempt/' + aid + '/answer', { value }); }
  catch (e) { busy = false; return msg('Connection problem', e.message + '. Reload the page to continue.'); }
  Bgm.duck(false);
  // no feedback: mark the choice and move straight on
  screen().querySelectorAll('.opt').forEach(o => { if (picked === +o.dataset.i) o.classList.add('picked'); });
  if (r.done) return showEnd(r);
  setTimeout(() => loadQuestion().catch(e => msg('Connection problem', e.message)), 250);
}

function showEnd() {
  clearInterval(timerId); Bgm.duck(true); // music stops at the end
  sessionStorage.removeItem(KEY);
  document.body.classList.add('done');
  document.body.insertAdjacentHTML('beforeend', '<div class="thanks"><h1 class="gradient-text">Thank you!</h1></div>');
}

init();
