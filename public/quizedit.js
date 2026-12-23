const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
let code = sessionStorage.getItem('qadmin') || '';
let quiz = null; // quiz being edited
let storageMode = 'database';

const api = async (method, url, body) => {
  const r = await fetch(url, { method, headers: { 'x-admin-code': code, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
};
function toast(t, bad) {
  const el = $('toast'); el.textContent = t; el.className = bad ? 'bad' : ''; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2800);
}

async function enter() {
  code = $('adminCode').value.trim() || code;
  try { const r = await api('GET', '/api/admin-check'); storageMode = r.storage; } catch { $('gateErr').textContent = 'Wrong admin code'; $('gateErr').hidden = false; return; }
  sessionStorage.setItem('qadmin', code);
  $('gate').hidden = true; $('app').hidden = false; showList();
}
$('gateBtn').onclick = enter;
$('adminCode').addEventListener('keydown', e => { if (e.key === 'Enter') enter(); });
if (code) enter();

const linkFor = id => location.origin + '/play.html?quiz=' + id;
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
}
const MIME_BY_EXT = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/opus', flac: 'audio/flac', weba: 'audio/webm', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const mimeFor = file => { const ext = (file.name.split('.').pop() || '').toLowerCase(); return (file.type && /^(audio|video)\//.test(file.type) && file.type !== 'audio/x-m4a' && file.type !== 'audio/mp3') ? file.type : (MIME_BY_EXT[ext] || file.type || 'application/octet-stream'); };
const upload = async (url, file) => {
  const r = await fetch(url, { method: 'POST', headers: { 'x-admin-code': code, 'Content-Type': mimeFor(file) }, body: file });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Upload failed'); return d;
};

// ===================== quiz list =====================
async function showList() {
  quiz = null;
  const [list, st, santa, gifts, tree, draw, vote, wheel] = await Promise.all([fetch('/api/quizzes').then(r => r.json()), fetch('/api/settings').then(r => r.json()).catch(() => ({})), fetch('/api/game/santa').then(r => r.json()).catch(() => ({})), fetch('/api/game/gifts').then(r => r.json()).catch(() => ({})), fetch('/api/tree').then(r => r.json()).catch(() => ({})), fetch('/api/game/draw').then(r => r.json()).catch(() => ({ active: true })), api('GET', '/api/vote/admin').catch(() => null), api('GET', '/api/wheel/admin').catch(() => null)]);
  $('app').innerHTML = `
    ${storageMode === 'files' && !/^(localhost|127\.)/.test(location.hostname) ? '<div class="warnBox"><b>Temporary storage.</b> Quizzes, results and uploaded files are kept on the server&rsquo;s temporary disk and will be lost when the service restarts or is updated. Connect a database (the DATABASE_URL setting) to keep them for good. Until then, download results (CSV) and use Export.</div>' : ''}
    <div class="pageHead"><div><h1>Your quizzes</h1>
      <p class="muted">Share a quiz link with the team. <b>Active</b> quizzes can be opened by link, <b>Inactive</b> ones are closed.</p></div>
      <div class="headBtns"><button id="impBtn" class="btn-ghost">Import JSON</button><button id="newBtn" class="btn-primary">+ New quiz</button></div></div>
    ${list.length ? list.map(q => `<div class="qrow2 card">
      <div class="qtitle">${esc(q.title)}<span class="badge ${q.active ? 'on' : 'off'}">${q.active ? 'Active' : 'Inactive'}</span></div>
      <div class="qmeta">${q.count} question${q.count === 1 ? '' : 's'}${q.description ? ' &middot; ' + esc(q.description) : ''}</div>
      <div class="qbar">
        <label class="switch" title="${q.active ? 'Click to close this quiz' : 'Click to open this quiz'}"><input type="checkbox" data-act="toggle" data-id="${q.id}" ${q.active ? 'checked' : ''}><span class="sl"></span></label>
        <button class="btn-primary small" data-act="link" data-id="${q.id}">Copy link</button>
        <span class="grow"></span>
        <button class="btn-ghost small" data-act="res" data-id="${q.id}" data-t="${esc(q.title)}">Results</button>
        <button class="btn-ghost small" data-act="edit" data-id="${q.id}">Edit</button>
        <button class="btn-ghost small" data-act="dup" data-id="${q.id}">Duplicate</button>
        <button class="btn-ghost small" data-act="exp" data-id="${q.id}">Export</button>
        <button class="btn-ghost small danger" data-act="del" data-id="${q.id}">Delete</button></div></div>`).join('')
      : '<p class="muted">No quizzes yet. Create the first one.</p>'}
    <div class="qrow2 card" style="margin-top:24px">
      <div class="qtitle">Draw &amp; Guess<span class="badge ${draw.active ? 'on' : 'off'}">${draw.active ? 'Active' : 'Hidden'}</span></div>
      <div class="qmeta">Team game with a room code &middot; when hidden, it disappears from the list of activities and nobody new can join (the host with the admin code still can)</div>
      <div class="qbar">
        <label class="switch"><input type="checkbox" id="dToggle" ${draw.active ? 'checked' : ''}><span class="sl"></span></label>
        <button id="dLink" class="btn-primary small">Copy link</button></div></div>
    <div class="qrow2 card" style="margin-top:12px">
      <div class="qtitle">Santa Flight<span class="badge ${santa.active ? 'on' : 'off'}">${santa.active ? 'Active' : 'Inactive'}</span></div>
      <div class="qmeta">Mini game &middot; fly between the obstacles &middot; unlimited attempts, the best result counts</div>
      <div class="qbar">
        <label class="switch"><input type="checkbox" id="gToggle" ${santa.active ? 'checked' : ''}><span class="sl"></span></label>
        <button id="gLink" class="btn-primary small">Copy link</button>
        <span class="grow"></span>
        <button id="gRes" class="btn-ghost small">Results</button></div></div>
    <div class="qrow2 card" style="margin-top:12px">
      <div class="qtitle">Gift Catcher<span class="badge ${gifts.active ? 'on' : 'off'}">${gifts.active ? 'Active' : 'Inactive'}</span></div>
      <div class="qmeta">Mini game &middot; catch the presents with the arrow keys &middot; unlimited attempts, the best result counts</div>
      <div class="qbar">
        <label class="switch"><input type="checkbox" id="cToggle" ${gifts.active ? 'checked' : ''}><span class="sl"></span></label>
        <button id="cLink" class="btn-primary small">Copy link</button>
        <span class="grow"></span>
        <button id="cRes" class="btn-ghost small">Results</button></div></div>
    <div class="qrow2 card" style="margin-top:12px">
      <div class="qtitle">Christmas Tree<span class="badge ${tree.active ? 'on' : 'off'}">${tree.active ? 'Active' : 'Inactive'}</span></div>
      <div class="qmeta">Shared page &middot; ornaments on the tree, garland of wishes, board of thanks</div>
      <div class="qbar">
        <label class="switch"><input type="checkbox" id="tToggle" ${tree.active ? 'checked' : ''}><span class="sl"></span></label>
        <button id="tLink" class="btn-primary small">Copy link</button>
        <span class="muted" style="margin-left:auto">${(tree.orn || []).length} ornaments &middot; ${(tree.wish || []).length} wishes &middot; ${(tree.thanks || []).length} thanks</span>
        <button id="tClear" class="btn-ghost small">Clear the tree</button>
        <button id="tManage" class="btn-ghost small">Manage wishes &amp; thanks</button>
        <button id="tReset" class="btn-ghost small danger">Reset everything</button></div>
      <div id="tList" class="tList" hidden></div></div>
    ${vote ? voteCardHtml(vote) : ''}
    ${wheel ? wheelCardHtml(wheel) : ''}
    <div class="panel card" style="margin-top:24px"><div class="sectT">Background music</div>
      <div class="bgmRow">${st.bgm ? `<audio controls preload="none" src="${st.bgm}"></audio><button id="bgmDel" class="btn-ghost small danger">Remove</button>` : '<span class="muted">No background music. Upload a track if you want one.</span>'}
        <label class="btn-primary small upl">${st.bgm ? 'Replace track' : 'Upload track'}<input id="bgmFile" type="file" accept="audio/*" hidden></label></div>
      <div class="hint">Optional. If you upload a track, it starts by itself when a player presses Start, plays quietly and pauses while a clip is playing. Players can mute it. Without an uploaded track there is no background music. Uploaded files are kept permanently only when a database is connected.</div></div>
    ${storageMode === 'files'
      ? '<p class="hint" style="margin-top:16px">Tip: use Export to keep a backup of a quiz. While the storage is temporary, quizzes created here can be reset when the service restarts; Import restores them.</p>'
      : '<p class="hint" style="margin-top:16px">Storage: database. Quizzes, images, clips, uploaded files and results are saved permanently.</p>'}`;

  if (vote) wireVoteCard(vote, showList);
  if (wheel) wireWheelCard(wheel, showList);
  $('dToggle').onchange = async e => { try { await api('POST', '/api/game/draw/active', { active: e.target.checked }); toast(e.target.checked ? 'The game is now shown' : 'The game is now hidden'); } catch (err) { toast(err.message, true); } showList(); };
  $('dLink').onclick = async () => { const l = location.origin + '/draw.html'; await copyText(l); toast('Link copied: ' + l); };
  $('gToggle').onchange = async e => { try { await api('POST', '/api/game/santa/active', { active: e.target.checked }); toast(e.target.checked ? 'The game is now open' : 'The game is now closed'); } catch (err) { toast(err.message, true); } showList(); };
  $('gLink').onclick = async () => { const l = location.origin + '/santa.html'; await copyText(l); toast('Link copied: ' + l); };
  $('gRes').onclick = () => showResults('santa-flight', 'Santa Flight');
  $('cToggle').onchange = async e => { try { await api('POST', '/api/game/gifts/active', { active: e.target.checked }); toast(e.target.checked ? 'The game is now open' : 'The game is now closed'); } catch (err) { toast(err.message, true); } showList(); };
  $('cLink').onclick = async () => { const l = location.origin + '/gifts.html'; await copyText(l); toast('Link copied: ' + l); };
  $('cRes').onclick = () => showResults('gift-catcher', 'Gift Catcher');
  $('tToggle').onchange = async e => { try { await api('POST', '/api/tree/active', { active: e.target.checked }); toast(e.target.checked ? 'The page is now open' : 'The page is now closed'); } catch (err) { toast(err.message, true); } showList(); };
  // the host removes single wishes or thanks (the page itself lets each author change only their own)
  const paintTreeList = () => {
    const row = (kind, it) => `<div class="tItem"><div class="tTxt">${kind === 'thanks' ? `<b>To ${esc(it.to)}:</b> ` : ''}${esc(it.text)}${it.name ? ` <span class="muted">&mdash; ${esc(it.name)}</span>` : ''}</div>
      <button class="btn-ghost small danger" data-del="${kind}" data-id="${esc(it.id)}">Delete</button></div>`;
    const sect = (title, kind, list) => `<div class="tSect"><div class="sectT">${title} (${list.length})</div>${list.length ? list.slice().reverse().map(it => row(kind, it)).join('') : '<div class="muted">Nothing yet</div>'}</div>`;
    $('tList').innerHTML = sect('Wishes', 'wish', tree.wish || []) + sect('Thanks', 'thanks', tree.thanks || []);
    $('tList').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const kind = b.dataset.del, it = (tree[kind] || []).find(x => x.id === b.dataset.id);
      if (!it || !confirm(`Delete this ${kind === 'wish' ? 'wish' : 'thank-you'}?\n\n"${it.text}"`)) return;
      try { await api('DELETE', `/api/tree/${kind}/${encodeURIComponent(it.id)}`); tree[kind] = tree[kind].filter(x => x.id !== it.id); paintTreeList(); toast('Deleted'); } catch (err) { toast(err.message, true); }
    });
  };
  $('tManage').onclick = () => { const l = $('tList'); l.hidden = !l.hidden; if (!l.hidden) paintTreeList(); };
  $('tClear').onclick = async () => { if (!confirm('Remove all ornaments from the tree? Wishes and thanks stay.')) return; try { await api('POST', '/api/tree/reset-tree'); toast('The tree is clear'); } catch (err) { toast(err.message, true); } showList(); };
  $('tReset').onclick = async () => { if (!confirm('Erase everything on the Christmas Tree page: ornaments, wishes and thanks? This cannot be undone.')) return; try { await api('POST', '/api/tree/reset-all'); toast('The Christmas Tree page is reset'); } catch (err) { toast(err.message, true); } showList(); };
  $('tLink').onclick = async () => { const l = location.origin + '/tree.html'; await copyText(l); toast('Link copied: ' + l); };
  $('newBtn').onclick = () => { quiz = { title: '', description: '', questions: [{ ...blankQ('choice'), _open: true }] }; showEditor(); };
  $('impBtn').onclick = () => $('importFile').click();
  $('bgmFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    toast('Uploading…');
    try { await upload('/api/settings/bgm', f); toast('Music uploaded'); showList(); } catch (err) { toast(err.message, true); }
  };
  if ($('bgmDel')) $('bgmDel').onclick = async () => { try { await api('DELETE', '/api/settings/bgm'); toast('Music removed'); showList(); } catch (err) { toast(err.message, true); } };

  $('app').querySelectorAll('[data-act]').forEach(b => {
    const handler = async () => {
      const id = b.dataset.id, act = b.dataset.act;
      try {
        if (act === 'link') { await copyText(linkFor(id)); toast('Link copied: ' + linkFor(id)); }
        if (act === 'toggle') { await api('POST', `/api/quizzes/${id}/active`, { active: b.checked }); toast(b.checked ? 'Quiz is now active' : 'Quiz is now inactive'); showList(); }
        if (act === 'edit') { quiz = await api('GET', '/api/quizzes/' + id); showEditor(); window.scrollTo(0, 0); }
        if (act === 'res') showResults(id, b.dataset.t);
        if (act === 'dup') { const q = await api('GET', '/api/quizzes/' + id); delete q.id; q.title += ' (copy)'; await api('POST', '/api/quizzes', q); toast('Duplicated (inactive)'); showList(); }
        if (act === 'exp') {
          const q = await api('GET', '/api/quizzes/' + id);
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(q, null, 2)], { type: 'application/json' }));
          a.download = (q.title || 'quiz').replace(/[^\w\-]+/g, '_') + '.json'; a.click();
        }
        if (act === 'del' && confirm('Delete this quiz?')) { await api('DELETE', '/api/quizzes/' + id); toast('Deleted'); showList(); }
      } catch (e) { toast(e.message, true); if (act === 'toggle') showList(); }
    };
    if (b.type === 'checkbox') b.onchange = handler; else b.onclick = handler;
  });
}

async function showResults(id, title) {
  const isGame = id === 'santa-flight' || id === 'gift-catcher';
  let rows = [];
  try { rows = await api('GET', `/api/quizzes/${id}/results`); } catch (e) { return toast(e.message, true); }
  const fmt = t => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  $('app').innerHTML = `<div class="pageHead"><div><h1>Results</h1><p class="muted">${esc(title)} &middot; ${rows.length} attempt(s)</p></div>
    <div class="headBtns"><button id="rBack" class="btn-ghost">&larr; Back</button>${rows.length ? '<button id="rCsv" class="btn-ghost">Download CSV</button><button id="rClr" class="btn-ghost danger">Clear</button>' : ''}</div></div>
    ${rows.length ? `<div class="card" style="overflow:auto"><table class="rtab"><thead><tr><th>#</th><th>Name</th><th>Telegram</th><th>${isGame ? 'Best score' : 'Score'}</th><th>${isGame ? 'Attempts' : 'Correct'}</th><th>Mode</th><th>Date</th><th></th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.telegram || '')}</td><td><b>${r.score}</b></td><td>${isGame ? r.attempts : r.correct + '/' + r.total}</td><td>${r.mode}</td><td>${fmt(r.at)}</td><td><button class="btn-ghost small danger" data-del="${r.id}" data-who="${esc(r.name)}">Delete</button></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">Nobody has played this quiz yet.</p>'}`;
  $('rBack').onclick = showList;
  $('app').querySelectorAll('[data-del]').forEach(b => (b.onclick = async () => {
    if (!confirm('Delete the result of ' + b.dataset.who + '? They will be able to take it again.')) return;
    try { await api('DELETE', `/api/quizzes/${id}/results/${b.dataset.del}`); showResults(id, title); } catch (e) { toast(e.message, true); }
  }));
  if (rows.length) {
    $('rClr').onclick = async () => { if (confirm('Delete all results of this quiz?')) { await api('DELETE', `/api/quizzes/${id}/results`); showResults(id, title); } };
    $('rCsv').onclick = () => {
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const csv = ['Place,Name,Telegram,Score,Correct,Total,Mode,Date'].concat(rows.map((r, i) => [i + 1, r.name, r.telegram, r.score, r.correct, r.total, r.mode, new Date(r.at).toISOString()].map(q).join(','))).join('\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'results.csv'; a.click();
    };
  }
}

$('importFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const q = JSON.parse(await f.text()); delete q.id; await api('POST', '/api/quizzes', q); toast('Imported'); showList(); }
  catch (err) { toast('Import failed: ' + err.message, true); }
};

// ===================== editor =====================
function blankQ(type) {
  if (type === 'text') return { type: 'text', text: '', image: '', time: 25, options: [], correct: 0, answers: [''] };
  if (type === 'tf') return { type: 'tf', text: '', image: '', time: 15, options: ['True', 'False'], correct: 0, answers: [] };
  return { type: 'choice', text: '', image: '', time: 20, options: ['', '', '', ''], correct: 0, answers: [] };
}
const ytCache = {};
async function checkYt(url) {
  if (url in ytCache) return ytCache[url];
  try { ytCache[url] = await api('GET', '/api/link-check?url=' + encodeURIComponent(url)); } catch { ytCache[url] = { ok: null, reason: '' }; }
  return ytCache[url];
}
async function showYt(card, url) {
  const el = card.querySelector('[data-yt]'); if (!el) return;
  if (url && url.startsWith('/media/')) { el.textContent = '\u2713 Uploaded file \u2014 it will play'; el.className = 'hint ytStatus good'; return; }
  if (!url || !/^https?:\/\//i.test(url)) { el.textContent = ''; el.className = 'hint ytStatus'; return; }
  el.textContent = 'Checking the video…'; el.className = 'hint ytStatus';
  const r = await checkYt(url);
  if (card.querySelector('[data-f=murl]').value.trim() !== url) return; // the field changed meanwhile
  el.className = 'hint ytStatus ' + (r.ok === true ? 'good' : r.ok === false ? 'bad' : '');
  el.textContent = r.ok === true ? (r.kind === 'file' ? '\u2713 Direct audio/video file \u2014 it will play' : '\u2713 Can be embedded' + (r.title ? ': ' + r.title : '')) : r.ok === false ? '\u2717 ' + r.reason : (r.reason || '');
}
const TYPE_NAME = { choice: 'Multiple choice', tf: 'True / False', text: 'Text answer', movie: 'Guess the movie clip', melody: 'Guess the melody' };

function moveQ(from, to) {
  if (from === to || from < 0 || to < 0 || to >= quiz.questions.length) return;
  const [q] = quiz.questions.splice(from, 1);
  quiz.questions.splice(to, 0, q);
  showEditor(to);
}

function showEditor(focusIdx) {
  const y = window.scrollY;
  // a stored quiz with True/False options is edited as a True/False question
  quiz.questions.forEach(q => { if (q.type === 'choice' && q.options.length === 2 && q.options[0] === 'True' && q.options[1] === 'False') q.type = 'tf'; });
  const N = quiz.questions.length;

  const cardsHtml = quiz.questions.map((q, i) => {
    let answers;
    if (q.type === 'choice') {
      answers = `<div class="optGrid">${q.options.map((o, k) => `<div class="opt2 c${k}${q.correct === k ? ' ok' : ''}"><span class="ltr">${LETTERS[k]}</span>
        <input class="input" data-f="opt" data-k="${k}" maxlength="100" placeholder="Option ${LETTERS[k]}" value="${esc(o)}">
        <label class="pick" title="Mark as the correct answer"><input type="radio" name="c${i}" data-f="correct" data-k="${k}"${q.correct === k ? ' checked' : ''}><span>&#10003;</span></label>
        ${q.options.length > 2 ? `<button class="x" data-a="rmopt" data-k="${k}" title="Remove option">&times;</button>` : ''}</div>`).join('')}</div>
        ${q.options.length < 6 ? '<button class="btn-ghost small" style="margin-top:10px" data-a="addopt">+ Add option</button>' : ''}
        <div class="hint">Tick the circle next to the correct answer.</div>`;
    } else if (q.type === 'tf') {
      answers = `<div class="optGrid">${['True', 'False'].map((t, k) => `<div class="opt2 c${k}${q.correct === k ? ' ok' : ''}"><span class="ltr">${LETTERS[k]}</span><span class="tfLabel">${t}</span>
        <label class="pick"><input type="radio" name="c${i}" data-f="tfc" data-k="${k}"${q.correct === k ? ' checked' : ''}><span>&#10003;</span></label></div>`).join('')}</div>
        <div class="hint">Tick the circle next to the correct answer.</div>`;
    } else {
      answers = `<textarea class="input" data-f="answers" rows="3" placeholder="One accepted answer per line">${esc(q.answers.join('\n'))}</textarea>
        <div class="hint">Case and punctuation are ignored. Add several spellings, one per line.</div>`;
    }
    const m = q.media || null;
    const imgBox = q.image
      ? `<img class="imgPrev" src="${q.image}" alt=""><button class="btn-ghost small danger" data-a="rmimg">Remove image</button>`
      : `<label class="btn-ghost small upl">+ Upload image<input type="file" accept="image/*" data-f="img" hidden></label><div class="hint">Shown above the answers.</div>`;
    return `<div class="qc card${q._open ? ' open' : ''}" data-i="${i}">
      <div class="qhead"><span class="grip" title="Drag to reorder">&#8942;&#8942;</span><span class="qnum">${i + 1}</span>
        <span class="qsum">${q.text.trim() ? esc(q.text) : '<em>New question</em>'}</span>
        <span class="chips"><span class="chip">${TYPE_NAME[q.kind || q.type]}</span><span class="chip chipT">${q.time}s</span>${q.image ? '<span class="chip">Image</span>' : ''}${m && m.url ? '<span class="chip">Clip</span>' : ''}</span>
        <span class="caret">&#9656;</span></div>
      <div class="qbody">
        <div class="sect"><div class="sectT">Question</div><textarea class="input" data-f="text" maxlength="500" rows="4" placeholder="Type the question">${esc(q.text)}</textarea>
          <div class="hint">Long text is split automatically: the background becomes a paragraph and the sentence with &ldquo;?&rdquo; becomes the big question. To set it yourself, press Enter for a new paragraph &mdash; the last line is the big question.</div></div>
        <div class="sect"><div class="sectT">Answers</div>${q.kind ? `<div class="mini" style="margin-bottom:14px;max-width:240px"><span class="label">Players answer by</span><select class="input" data-f="akind"><option value="choice"${q.type === 'choice' ? ' selected' : ''}>Choosing an option</option><option value="text"${q.type === 'text' ? ' selected' : ''}>Typing the answer</option></select></div>` : ''}${answers}</div>
        <div class="sect two">
          <div class="box"><div class="sectT">Image</div>${imgBox}</div>
          <div class="box"><div class="sectT">Clip &mdash; film or song excerpt</div>
            <input class="input" data-f="murl" placeholder="YouTube link, direct .mp3/.mp4 link, or upload a file" value="${esc(m ? m.url : '')}"><div class="hint ytStatus" data-yt></div>
            <div class="clipRow">
              <label class="btn-ghost small upl">${q.kind === 'melody' ? 'Upload audio' : 'Upload audio / video'}<input type="file" accept="audio/*,video/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.mp4,.webm,.mov" data-f="mfile" hidden></label>
              <div class="mini"><span class="label">From (sec)</span><input class="input" type="number" min="0" data-f="mstart" value="${m ? m.start || 0 : 0}"></div>
              <div class="mini"><span class="label">To (sec)</span><input class="input" type="number" min="0" data-f="mend" value="${m ? m.end || 0 : 0}"></div>
            </div>
            <label class="check"><input type="checkbox" data-f="maudio" ${m && m.audioOnly ? 'checked' : ''}> Sound only (hide the picture)</label>
            <div class="hint">Audio: mp3, m4a, wav, ogg, flac &middot; Video: mp4, webm &middot; up to 40 MB. &ldquo;To&rdquo; = 0 plays until the end.</div></div>
        </div>
        <div class="setRow">
          <div class="mini"><span class="label">Type</span><select class="input" data-f="type">${(() => { const cur = q.kind || q.type; return [['choice','Multiple choice'],['tf','True / False'],['text','Text answer'],['movie','Guess the movie clip'],['melody','Guess the melody']].map(([v, n]) => `<option value="${v}"${cur === v ? ' selected' : ''}>${n}</option>`).join(''); })()}</select></div>
          <div class="mini"><span class="label">Time (sec)</span><input class="input" type="number" min="5" max="120" value="${q.time}" data-f="time" style="width:90px"></div>
          <div class="mini"><span class="label">Position</span><select class="input" data-f="pos">${quiz.questions.map((_, k) => `<option value="${k}"${k === i ? ' selected' : ''}>${k + 1}</option>`).join('')}</select></div>
          <span class="grow"></span>
          <button class="btn-ghost small" data-a="up" title="Move up">&uarr;</button><button class="btn-ghost small" data-a="down" title="Move down">&darr;</button>
          <button class="btn-ghost small" data-a="dup">Duplicate</button><button class="btn-ghost small danger" data-a="del">Delete</button>
        </div>
      </div></div>`;
  }).join('');

  $('app').innerHTML = `
    <div class="edbar"><button id="backBtn" class="btn-ghost">&larr; Back</button><h1>${quiz.id ? 'Edit quiz' : 'New quiz'}</h1><span class="muted">${N} question${N === 1 ? '' : 's'}</span><button id="saveBtn" class="btn-primary">Save quiz</button></div>
    <div class="panel card">
      <div class="field"><label class="label">Title</label><input id="qTitle" class="input" maxlength="80" placeholder="e.g. New Year Quiz" value="${esc(quiz.title)}"></div>
      <div class="field"><label class="label">Description (optional)</label><input id="qDesc" class="input" maxlength="200" value="${esc(quiz.description)}"></div>
    </div>
    <div class="listTools"><div class="sectT" style="margin:0">Questions</div><div><button id="expAll" class="btn-ghost small">Expand all</button> <button id="colAll" class="btn-ghost small">Collapse all</button></div></div>
    <div class="hint" style="margin:-6px 0 12px">Drag the &#8942;&#8942; handle to reorder, or open a question and choose its Position.</div>
    ${cardsHtml}
    <div class="addRow"><button class="btn-ghost" data-add="choice">+ Multiple choice</button><button class="btn-ghost" data-add="tf">+ True / False</button><button class="btn-ghost" data-add="text">+ Text answer</button></div>
    <div class="addRow"><button id="saveBtn2" class="btn-primary">Save quiz</button></div>`;

  $('qTitle').oninput = e => (quiz.title = e.target.value);
  $('qDesc').oninput = e => (quiz.description = e.target.value);
  $('backBtn').onclick = () => { if (confirm('Leave without saving?')) showList(); };
  $('saveBtn').onclick = $('saveBtn2').onclick = save;
  const cards = [...$('app').querySelectorAll('.qc')];
  $('expAll').onclick = () => cards.forEach((c, i) => { quiz.questions[i]._open = true; c.classList.add('open'); });
  $('colAll').onclick = () => cards.forEach((c, i) => { quiz.questions[i]._open = false; c.classList.remove('open'); });
  $('app').querySelectorAll('[data-add]').forEach(b => b.onclick = () => { quiz.questions.push({ ...blankQ(b.dataset.add), _open: true }); showEditor(quiz.questions.length - 1); });

  cards.forEach(card => {
    const i = +card.dataset.i, q = quiz.questions[i];
    card.querySelector('.qhead').onclick = e => { if (e.target.closest('.grip')) return; q._open = !q._open; card.classList.toggle('open', q._open); };
    // drag & drop reordering (grab the handle)
    const grip = card.querySelector('.grip');
    grip.onmousedown = () => (card.draggable = true);
    card.ondragstart = e => { if (!card.draggable) return; e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move'; card.classList.add('dragging'); };
    card.ondragend = () => { card.draggable = false; card.classList.remove('dragging'); cards.forEach(c => c.classList.remove('over')); };
    card.ondragover = e => { e.preventDefault(); card.classList.add('over'); };
    card.ondragleave = () => card.classList.remove('over');
    card.ondrop = e => { e.preventDefault(); const from = parseInt(e.dataTransfer.getData('text/plain')); if (!isNaN(from)) moveQ(from, i); };

    card.querySelectorAll('[data-f]').forEach(el => {
      const f = el.dataset.f, k = +el.dataset.k;
      const mark = idx => card.querySelectorAll('.opt2').forEach((o, n) => o.classList.toggle('ok', n === idx));
      if (f === 'type') el.onchange = () => {
        const v = el.value, kind = (v === 'movie' || v === 'melody') ? v : '';
        const nq = blankQ(kind ? (q.type === 'text' ? 'text' : 'choice') : v);
        nq.kind = kind; nq.text = q.text; nq.image = q.image; nq._open = true; nq.time = kind && !q.kind ? Math.max(q.time, 30) : q.time;
        if (q.media) nq.media = q.media;
        if (kind) {
          if (!nq.media) nq.media = { url: '', start: 0, end: 0, audioOnly: kind === 'melody' }; else nq.media.audioOnly = kind === 'melody';
          if (!nq.text.trim()) nq.text = kind === 'movie' ? 'Which movie is this clip from?' : 'Name this melody';
        }
        quiz.questions[i] = nq; showEditor();
      };
      else if (f === 'akind') el.onchange = () => { q.type = el.value; if (el.value === 'text') { if (!q.answers.length) q.answers = ['']; } else if (q.options.length < 2) { q.options = ['', '', '', '']; q.correct = 0; } showEditor(); };
      else if (f === 'time') el.oninput = () => { q.time = +el.value; card.querySelector('.chipT').textContent = (q.time || 0) + 's'; };
      else if (f === 'text') el.oninput = () => { q.text = el.value; card.querySelector('.qsum').innerHTML = el.value.trim() ? esc(el.value) : '<em>New question</em>'; };
      else if (f === 'pos') el.onchange = () => moveQ(i, +el.value);
      else if (f === 'opt') el.oninput = () => (q.options[k] = el.value);
      else if (f === 'correct' || f === 'tfc') el.onchange = () => { q.correct = k; mark(k); };
      else if (f === 'answers') el.oninput = () => (q.answers = el.value.split('\n'));
      else if (f === 'murl') el.oninput = () => { const v = el.value.trim(); if (!v) delete q.media; else q.media = { ...(q.media || { start: 0, end: 0, audioOnly: q.kind === 'melody' }), url: v }; clearTimeout(el._t); el._t = setTimeout(() => showYt(card, v), 600); };
      else if (f === 'mstart') el.oninput = () => { if (q.media) q.media.start = +el.value || 0; };
      else if (f === 'mend') el.oninput = () => { if (q.media) q.media.end = +el.value || 0; };
      else if (f === 'maudio') el.onchange = () => { if (q.media) q.media.audioOnly = el.checked; };
      else if (f === 'mfile') el.onchange = async () => {
        const file = el.files[0]; if (!file) return;
        if (file.size > 40 * 1024 * 1024) return toast('File is larger than 40 MB', true);
        toast('Uploading…');
        try { const d = await upload('/api/media', file); q.media = { ...(q.media || { start: 0, end: 0, audioOnly: q.kind === 'melody' }), url: d.url }; toast('Uploaded'); showEditor(); }
        catch (err) { toast(err.message, true); }
      };
      else if (f === 'img') el.onchange = async () => { const file = el.files[0]; if (!file) return; try { q.image = await shrink(file); showEditor(); } catch { toast('Could not read the image', true); } };
    });
    if (q.media && q.media.url) showYt(card, q.media.url);
    card.querySelectorAll('[data-a]').forEach(b => b.onclick = e => {
      e.preventDefault();
      const a = b.dataset.a, k = +b.dataset.k;
      if (a === 'del') { if (confirm('Delete question ' + (i + 1) + '?')) { quiz.questions.splice(i, 1); if (!quiz.questions.length) quiz.questions.push({ ...blankQ('choice'), _open: true }); } else return; }
      if (a === 'dup') { quiz.questions.splice(i + 1, 0, JSON.parse(JSON.stringify(q))); return showEditor(i + 1); }
      if (a === 'up') return moveQ(i, i - 1);
      if (a === 'down') return moveQ(i, i + 1);
      if (a === 'addopt') q.options.push('');
      if (a === 'rmopt') { q.options.splice(k, 1); if (q.correct >= q.options.length) q.correct = 0; else if (q.correct > k) q.correct--; }
      if (a === 'rmimg') q.image = '';
      showEditor();
    });
  });
  if (focusIdx != null && cards[focusIdx]) cards[focusIdx].scrollIntoView({ block: 'center', behavior: 'smooth' });
  else window.scrollTo(0, y);
}

// downscale uploaded images so quizzes stay small
function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, 800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = rej; img.src = url;
  });
}

async function save() {
  const body = {
    title: quiz.title, description: quiz.description,
    questions: quiz.questions.map(({ _open, ...q }) => q.type === 'tf' ? { ...q, type: 'choice', options: ['True', 'False'] } : { ...q })
  };
  const bad = body.questions.findIndex(q => !q.text.trim() || (q.type === 'choice' && q.options.filter(o => o.trim()).length < 2) || (q.type === 'text' && !q.answers.some(a => a.trim())));
  if (!body.title.trim()) return toast('Give the quiz a title', true);
  const noClip = body.questions.findIndex(q => q.kind && !(q.media && q.media.url));
  if (noClip >= 0) { quiz.questions[noClip]._open = true; showEditor(noClip); return toast(`Question ${noClip + 1} needs a clip: add a link or upload a file`, true); }
  if (bad >= 0) { quiz.questions[bad]._open = true; showEditor(bad); return toast(`Question ${bad + 1} is incomplete`, true); }
  const blocked = [];
  for (let i = 0; i < body.questions.length; i++) { const u = body.questions[i].media && body.questions[i].media.url; if (u && /^https?:\/\//i.test(u)) { const r = await checkYt(u); if (r.ok === false) blocked.push(i + 1); } }
  if (blocked.length && !confirm('The clip link in question ' + blocked.join(', ') + ' will not play (see the red note under the link). Save anyway?')) return;
  // keep the correct option pointing at the right text after empty options are dropped
  body.questions.forEach(q => { if (q.type === 'choice') { const right = q.options[q.correct]; q.options = q.options.filter(o => o.trim()); q.correct = Math.max(0, q.options.indexOf(right)); } });
  try {
    quiz = quiz.id ? await api('PUT', '/api/quizzes/' + quiz.id, body) : await api('POST', '/api/quizzes', body);
    toast('Saved'); showList(); window.scrollTo(0, 0);
  } catch (e) { toast(e.message, true); }
}
