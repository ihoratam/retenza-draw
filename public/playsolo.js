const quizId = new URLSearchParams(location.search).get('quiz') || '';
const KEY = 'qaid:' + quizId;
// stays after the tab is closed, so reopening the link continues the same attempt
let pid = localStorage.getItem('qpid');
if (!pid) { pid = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('qpid', pid); }
let aid = null, timerId = null, cur = null, picked = null, busy = false;
const prefetched = new Set();
const screen = () => $('screen');
const setScreen = h => { screen().innerHTML = h; };

async function jget(url) { const r = await fetch(url); const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'Error'), { status: r.status }); return d; }
async function jpost(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || 'Error'), { status: r.status }); return d;
}
const msg = (title, text) => setScreen(`<div class="pad center"><h2 class="bigTitle">${esc(T(title))}</h2><p class="waitMsg">${esc(T(text))}</p>${langPicker()}</div>`);

async function init() {
  if (!quizId) return msg('Quiz not found', 'This link is not complete. Ask the host for the correct link.');
  let info;
  try { info = await jget('/api/play/' + encodeURIComponent(quizId) + '?lang=' + uiLang + '&pid=' + pid); } catch (e) { return msg('Quiz not found', 'This quiz does not exist or was removed.'); }
  document.title = info.title + ' · Retenza';
  // continue an unfinished attempt after a page reload
  const saved = localStorage.getItem(KEY);
  if (saved) { aid = saved; Bgm.start(); try { return await loadQuestion(); } catch { localStorage.removeItem(KEY); aid = null; } }
  if (info.taken) return msg('You have already taken this quiz', 'Thank you!');
  if (!info.active) return msg('This quiz is not active', 'It is closed right now. Ask the host to open it, then reload this page.');
  setScreen(`<div class="startScreen">
    <div class="startIcon">&#127876;</div>
    <div class="label">${T('Retenza · Quiz')}</div><h2 class="bigTitle gradient-text">${esc(info.title)}</h2>
    ${info.description ? `<p class="startDesc">${esc(info.description)}</p>` : ''}
    <div class="facts">
      <div><b>${info.count}</b><span>${T('questions')}</span></div>
    </div>
    <div class="lobbyForm">
      <input id="sname" class="input" placeholder="${T('Name Surname')}" maxlength="30" value="${esc(localStorage.getItem('sname') || '')}">
      ${langPicker()}
      <div id="serr" class="qerr" hidden></div>
      <button id="sgo" class="btn-primary">${T('Start quiz')}</button>
    </div>
</div>`);
  const go = async () => {
    const name = $('sname').value.trim();
    if (!/\S\s+\S/.test(name)) { $('serr').textContent = T('Enter your name and surname'); $('serr').hidden = false; return; }
    localStorage.setItem('sname', name);
    try {
      const d = await jpost('/api/play/' + encodeURIComponent(quizId) + '/start', { name, pid });
      aid = d.aid; localStorage.setItem(KEY, aid); Bgm.start(); await loadQuestion();
    } catch (e) { $('serr').textContent = T(e.message); $('serr').hidden = false; }
  };
  restoreTyped();
  $('sgo').onclick = go; $('sname').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}

async function loadQuestion() {
  const q = await jget('/api/play/attempt/' + aid + '/question?lang=' + uiLang);
  if (q.done) return showEnd(q);
  cur = q; picked = null; busy = false;
  renderQuestion(q);
  // load the next question's clip in the background, after this one has had a head start, so it plays at once
  if (q.next && !prefetched.has(q.next)) { const u = q.next; prefetched.add(u); setTimeout(() => fetch(u).then(r => r.blob()).catch(() => prefetched.delete(u)), 3000); }
}

function renderQuestion(q) {
  document.body.classList.remove('hurry'); document.body.style.removeProperty('--glow');
  Bgm.duck(!!q.media);
  setScreen(`<div class="pad qscreen">
    <div class="qtop"><span class="label">${T('Question {n} / {total}', { n: q.index, total: q.total })}</span></div>
    <div class="qmain">${q.kind ? '<div class="kindTag">' + T(q.kind === 'melody' ? 'Guess the melody' : 'Guess the movie') + '</div>' : ''}${fmtQuestion(q.text)}
    ${q.image ? `<img class="qimg" src="${q.image}" alt="">` : ''}
    ${mediaHtml(q.media, q.kind)}
    <div class="clockBox"><div class="clockRow"><span id="clockNote" class="label">${T(q.media && !q.clockStarted ? 'Timer starts with the sound' : 'Time left')}</span><span id="tm" class="timer">${q.timeLeft}s</span></div>
    <div class="bar"><i id="bf" style="transition:none;width:${q.timeLeft / q.time * 100}%"></i></div></div>
    ${q.type === 'choice'
      ? `<div class="opts">${q.options.map((o, i) => `<button class="opt c${i}" data-i="${i}"><span class="ltr">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>`
      : `<div class="textAns"><input id="ans" class="input" placeholder="${T('Type your answer…')}" maxlength="60" autocomplete="off"><button id="sendAns" class="btn-primary">${T('Send')}</button></div>`}
    </div>
    <div id="fb"></div></div>`);
  if (q.type === 'choice') screen().querySelectorAll('.opt').forEach(b => b.onclick = () => submit(+b.dataset.i));
  else { const send = () => { const v = $('ans').value.trim(); if (v) submit(v); }; $('sendAns').onclick = send; $('ans').addEventListener('keydown', e => { if (e.key === 'Enter') send(); }); $('ans').focus(); }
  // the countdown starts when the clip really starts to play, not while it is still loading
  clearInterval(timerId);
  let clockOn = false, safety = null;
  const runClock = left => {
    if (clockOn) return; clockOn = true; clearTimeout(safety);
    const note = $('clockNote'); if (note) note.textContent = T('Time left');
    const end = Date.now() + left * 1000;
    timerId = setInterval(() => {
      const rest = Math.max(0, (end - Date.now()) / 1000);
      const tm = $('tm'), bf = $('bf'); if (tm) tm.textContent = Math.ceil(rest) + 's'; if (bf) bf.style.width = rest / q.time * 100 + '%';
      // from the 10th second the red edge slowly gets stronger; the last 5 seconds also blink
      document.body.style.setProperty('--glow', rest > 0 && rest <= 10 ? (1 - rest / 10).toFixed(3) : 0);
      document.body.classList.toggle('hurry', rest > 0 && rest <= 5);
      if (rest <= 0) { clearInterval(timerId); submit(null); }
    }, 200);
  };
  if (q.media && !q.clockStarted) {
    const go = () => {
      if (clockOn || cur !== q) return;
      fetch('/api/play/attempt/' + aid + '/started', { method: 'POST' }).then(r => r.json()).then(d => runClock(d.timeLeft != null ? d.timeLeft : q.time)).catch(() => runClock(q.time));
    };
    safety = setTimeout(go, 40000); // if the sound never starts (very slow connection), the clock starts anyway; a broken clip starts it at once
    startMedia(q.media, go);
  } else { startMedia(q.media); runClock(q.timeLeft); }
}

async function submit(value) {
  if (busy) return; busy = true; clearInterval(timerId); picked = value;
  document.body.classList.remove('hurry'); document.body.style.removeProperty('--glow');
  screen().querySelectorAll('.opt').forEach(b => (b.disabled = true));
  const a = $('ans'), sb = $('sendAns'); if (a) a.disabled = true; if (sb) sb.disabled = true;
  let r;
  try { r = await jpost('/api/play/attempt/' + aid + '/answer', { value }); }
  catch (e) { busy = false; return msg('Connection problem', T('{e}. Reload the page to continue.', { e: T(e.message) })); }
  Bgm.duck(false);
  // no feedback: mark the choice and move straight on
  screen().querySelectorAll('.opt').forEach(o => { if (picked === +o.dataset.i) o.classList.add('picked'); });
  if (r.done) return showEnd(r);
  setTimeout(() => loadQuestion().catch(e => msg('Connection problem', e.message)), 250);
}

function showEnd() {
  clearInterval(timerId); Bgm.duck(true); // music stops at the end
  localStorage.removeItem(KEY);
  document.body.classList.add('done');
  document.body.insertAdjacentHTML('beforeend', '<div class="thanks"><h1 class="gradient-text">' + T('Thank you!') + '</h1></div>');
}

init();
