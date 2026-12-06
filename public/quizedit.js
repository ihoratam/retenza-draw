const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let code = sessionStorage.getItem('qadmin') || '';
let quiz = null; // quiz being edited

const api = async (method, url, body) => {
  const r = await fetch(url, { method, headers: { 'x-admin-code': code, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Request failed');
  return data;
};
function toast(t, bad) {
  const el = $('toast'); el.textContent = t; el.className = bad ? 'bad' : ''; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2600);
}

async function enter() {
  code = $('adminCode').value.trim() || code;
  try { await api('GET', '/api/admin-check'); } catch { $('gateErr').textContent = 'Wrong admin code'; $('gateErr').hidden = false; return; }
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
async function showList() {
  quiz = null;
  const list = await (await fetch('/api/quizzes')).json();
  $('app').innerHTML = `<h1>Your quizzes</h1>
    <p class="muted">Share a quiz link with the team. Turn a quiz <b>Active</b> to let people in, <b>Inactive</b> to close it. For a live game with a host, open the Quiz room from the home page.</p>
    <div class="toolbar"><button id="newBtn" class="btn-primary">+ New quiz</button><button id="impBtn" class="btn-ghost">Import JSON</button></div>
    ${list.length ? list.map(q => `<div class="qrow card"><div class="info"><div class="t">${esc(q.title)} <span class="badge ${q.active ? 'on' : 'off'}">${q.active ? 'Active' : 'Inactive'}</span></div>
      <div class="d">${q.count} question(s)${q.description ? ' · ' + esc(q.description) : ''}</div></div>
      <div class="acts">
        <button class="btn-primary small" data-act="link" data-id="${q.id}">Copy link</button>
        <button class="btn-ghost small" data-act="toggle" data-id="${q.id}" data-on="${q.active ? 1 : 0}">${q.active ? 'Deactivate' : 'Activate'}</button>
        <button class="btn-ghost small" data-act="edit" data-id="${q.id}">Edit</button>
        <button class="btn-ghost small" data-act="res" data-id="${q.id}" data-t="${esc(q.title)}">Results</button>
        <button class="btn-ghost small" data-act="dup" data-id="${q.id}">Duplicate</button>
        <button class="btn-ghost small" data-act="exp" data-id="${q.id}">Export</button>
        <button class="btn-ghost small" data-act="del" data-id="${q.id}">Delete</button></div></div>`).join('')
      : '<p class="muted">No quizzes yet. Create the first one.</p>'}
    <p class="muted" style="margin-top:20px">Tip: use Export to keep a backup. On free hosting, quizzes created here can be reset when the service is redeployed; Import restores them.</p>`;
  $('newBtn').onclick = () => { quiz = { title: '', description: '', questions: [blankQ('choice')] }; showEditor(); };
  $('impBtn').onclick = () => $('importFile').click();
  $('app').querySelectorAll('button[data-act]').forEach(b => b.onclick = async () => {
    const id = b.dataset.id, act = b.dataset.act;
    try {
      if (act === 'link') { await copyText(linkFor(id)); toast('Link copied: ' + linkFor(id)); }
      if (act === 'toggle') { await api('POST', `/api/quizzes/${id}/active`, { active: b.dataset.on !== '1' }); showList(); }
      if (act === 'edit') { quiz = await api('GET', '/api/quizzes/' + id); showEditor(); }
      if (act === 'res') showResults(id, b.dataset.t);
      if (act === 'dup') { const q = await api('GET', '/api/quizzes/' + id); delete q.id; q.title += ' (copy)'; await api('POST', '/api/quizzes', q); toast('Duplicated (inactive)'); showList(); }
      if (act === 'exp') {
        const q = await api('GET', '/api/quizzes/' + id);
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(q, null, 2)], { type: 'application/json' }));
        a.download = (q.title || 'quiz').replace(/[^\w\-]+/g, '_') + '.json'; a.click();
      }
      if (act === 'del' && confirm('Delete this quiz?')) { await api('DELETE', '/api/quizzes/' + id); toast('Deleted'); showList(); }
    } catch (e) { toast(e.message, true); }
  });
}
async function showResults(id, title) {
  let rows = [];
  try { rows = await api('GET', `/api/quizzes/${id}/results`); } catch (e) { return toast(e.message, true); }
  const fmt = t => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  $('app').innerHTML = `<h1>Results</h1><p class="muted">${esc(title)} · ${rows.length} attempt(s)</p>
    <div class="toolbar"><button id="rBack" class="btn-ghost">&larr; Back</button>${rows.length ? '<button id="rCsv" class="btn-ghost">Download CSV</button><button id="rClr" class="btn-ghost">Clear results</button>' : ''}</div>
    ${rows.length ? `<div class="card" style="overflow:auto"><table class="rtab"><thead><tr><th>#</th><th>Name</th><th>Telegram</th><th>Score</th><th>Correct</th><th>Mode</th><th>Date</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.telegram || '')}</td><td><b>${r.score}</b></td><td>${r.correct}/${r.total}</td><td>${r.mode}</td><td>${fmt(r.at)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">Nobody has played this quiz yet.</p>'}`;
  $('rBack').onclick = showList;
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

function blankQ(type) {
  if (type === 'text') return { type: 'text', text: '', image: '', time: 25, options: [], correct: 0, answers: [''] };
  if (type === 'tf') return { type: 'tf', text: '', image: '', time: 15, options: ['True', 'False'], correct: 0, answers: [] };
  return { type: 'choice', text: '', image: '', time: 20, options: ['', '', '', ''], correct: 0, answers: [] };
}

function showEditor() {
  // a stored quiz with True/False options is edited as a True/False question
  quiz.questions.forEach(q => { if (q.type === 'choice' && q.options.length === 2 && q.options[0] === 'True' && q.options[1] === 'False') q.type = 'tf'; });
  const qs = quiz.questions.map((q, i) => `<div class="qcard card" data-i="${i}"><div class="head">
      <span class="num">Question ${i + 1}</span>
      <select class="input" data-f="type"><option value="choice"${q.type === 'choice' ? ' selected' : ''}>Multiple choice</option><option value="tf"${q.type === 'tf' ? ' selected' : ''}>True / False</option><option value="text"${q.type === 'text' ? ' selected' : ''}>Text answer</option></select>
      <label class="label">Time</label><input class="input" type="number" min="5" max="120" value="${q.time}" data-f="time" style="width:70px">
      <button class="btn-ghost small" data-a="up">&uarr;</button><button class="btn-ghost small" data-a="down">&darr;</button><button class="btn-ghost small" data-a="dup">Duplicate</button><button class="btn-ghost small" data-a="del">Delete</button></div>
    <div class="field"><textarea class="input" data-f="text" maxlength="300" placeholder="Question text">${esc(q.text)}</textarea></div>
    <div class="field">${q.image ? `<img class="imgPrev" src="${q.image}" alt=""><div><button class="btn-ghost small" data-a="rmimg">Remove image</button></div>` : `<label class="btn-ghost small" style="align-self:flex-start;cursor:pointer">+ Add image<input type="file" accept="image/*" data-f="img" hidden></label>`}</div>
    <div class="field"><div class="label">Clip (optional) — a film or song excerpt: YouTube link, or upload an audio/video file</div>
      <input class="input" data-f="murl" placeholder="https://www.youtube.com/watch?v=…  or upload a file below" value="${esc(q.media ? q.media.url : '')}">
      <div class="optRow" style="flex-wrap:wrap"><label class="btn-ghost small" style="cursor:pointer">Upload audio/video<input type="file" accept="audio/*,video/*" data-f="mfile" hidden></label>
        <span class="label">from, sec</span><input class="input" type="number" min="0" data-f="mstart" value="${q.media ? q.media.start || 0 : 0}" style="flex:none;width:80px">
        <span class="label">to, sec (0 = until the end)</span><input class="input" type="number" min="0" data-f="mend" value="${q.media ? q.media.end || 0 : 0}" style="flex:none;width:80px">
        <label class="label" style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" data-f="maudio" ${q.media && q.media.audioOnly ? 'checked' : ''}> Sound only (hide the picture)</label></div></div>
    ${q.type === 'choice' ? `<div class="label" style="margin-bottom:8px">Options (select the correct one)</div>
        ${q.options.map((o, k) => `<div class="optRow"><input type="radio" name="c${i}" ${q.correct === k ? 'checked' : ''} data-f="correct" data-k="${k}"><input class="input" data-f="opt" data-k="${k}" maxlength="100" placeholder="Option ${k + 1}" value="${esc(o)}">${q.options.length > 2 ? `<button class="btn-ghost small" data-a="rmopt" data-k="${k}">&times;</button>` : ''}</div>`).join('')}
        ${q.options.length < 6 ? '<button class="btn-ghost small" data-a="addopt">+ Add option</button>' : ''}`
      : q.type === 'tf' ? `<div class="label" style="margin-bottom:8px">Correct answer</div>
        <div class="optRow"><input type="radio" name="c${i}" ${q.correct === 0 ? 'checked' : ''} data-f="tfc" data-k="0"><span style="color:#fff;font-weight:700">True</span></div>
        <div class="optRow"><input type="radio" name="c${i}" ${q.correct === 1 ? 'checked' : ''} data-f="tfc" data-k="1"><span style="color:#fff;font-weight:700">False</span></div>`
      : `<div class="label" style="margin-bottom:8px">Accepted answers (one per line, case-insensitive)</div><textarea class="input" data-f="answers" style="width:100%" placeholder="e.g. Santa Claus&#10;Santa">${esc(q.answers.join('\n'))}</textarea>`}
  </div>`).join('');
  $('app').innerHTML = `<h1>${quiz.id ? 'Edit quiz' : 'New quiz'}</h1>
    <div class="toolbar"><button id="backBtn" class="btn-ghost">&larr; Back</button><button id="saveBtn" class="btn-primary">Save quiz</button></div>
    <div class="field"><label class="label">Title</label><input id="qTitle" class="input" maxlength="80" placeholder="e.g. New Year Quiz" value="${esc(quiz.title)}"></div>
    <div class="field"><label class="label">Description (optional)</label><input id="qDesc" class="input" maxlength="200" value="${esc(quiz.description)}"></div>
    ${qs}
    <div class="toolbar"><button class="btn-ghost" data-add="choice">+ Multiple choice</button><button class="btn-ghost" data-add="tf">+ True / False</button><button class="btn-ghost" data-add="text">+ Text answer</button></div>
    <div class="toolbar"><button id="saveBtn2" class="btn-primary">Save quiz</button></div>`;

  $('qTitle').oninput = e => (quiz.title = e.target.value);
  $('qDesc').oninput = e => (quiz.description = e.target.value);
  $('backBtn').onclick = () => { if (confirm('Leave without saving?')) showList(); };
  $('saveBtn').onclick = $('saveBtn2').onclick = save;
  $('app').querySelectorAll('[data-add]').forEach(b => b.onclick = () => { quiz.questions.push(blankQ(b.dataset.add)); showEditor(); window.scrollTo(0, document.body.scrollHeight); });

  $('app').querySelectorAll('.qcard').forEach(card => {
    const i = +card.dataset.i, q = quiz.questions[i];
    card.querySelectorAll('[data-f]').forEach(el => {
      const f = el.dataset.f, k = +el.dataset.k;
      if (f === 'type') el.onchange = () => { const nq = blankQ(el.value); nq.text = q.text; nq.image = q.image; nq.time = q.time; if (q.media) nq.media = q.media; quiz.questions[i] = nq; showEditor(); };
      else if (f === 'time') el.oninput = () => (q.time = +el.value);
      else if (f === 'text') el.oninput = () => (q.text = el.value);
      else if (f === 'opt') el.oninput = () => (q.options[k] = el.value);
      else if (f === 'correct') el.onchange = () => (q.correct = k);
      else if (f === 'tfc') el.onchange = () => (q.correct = k);
      else if (f === 'answers') el.oninput = () => (q.answers = el.value.split('\n'));
      else if (f === 'murl') el.oninput = () => { const v = el.value.trim(); if (!v) delete q.media; else q.media = { ...(q.media || { start: 0, end: 0, audioOnly: false }), url: v }; };
      else if (f === 'mstart') el.oninput = () => { if (q.media) q.media.start = +el.value || 0; };
      else if (f === 'mend') el.oninput = () => { if (q.media) q.media.end = +el.value || 0; };
      else if (f === 'maudio') el.onchange = () => { if (q.media) q.media.audioOnly = el.checked; };
      else if (f === 'mfile') el.onchange = async () => {
        const file = el.files[0]; if (!file) return;
        if (file.size > 40 * 1024 * 1024) return toast('File is larger than 40 MB', true);
        toast('Uploading…');
        try {
          const r = await fetch('/api/media', { method: 'POST', headers: { 'x-admin-code': code, 'Content-Type': file.type || 'application/octet-stream' }, body: file });
          const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Upload failed');
          q.media = { ...(q.media || { start: 0, end: 0, audioOnly: false }), url: d.url }; toast('Uploaded'); showEditor();
        } catch (err) { toast(err.message, true); }
      };
      else if (f === 'img') el.onchange = async () => { const file = el.files[0]; if (!file) return; try { q.image = await shrink(file); showEditor(); } catch { toast('Could not read the image', true); } };
    });
    card.querySelectorAll('[data-a]').forEach(b => b.onclick = e => {
      e.preventDefault();
      const a = b.dataset.a, k = +b.dataset.k;
      if (a === 'del') { if (quiz.questions.length > 1 || confirm('Delete the only question?')) quiz.questions.splice(i, 1); }
      if (a === 'dup') quiz.questions.splice(i + 1, 0, JSON.parse(JSON.stringify(q)));
      if (a === 'up' && i > 0) [quiz.questions[i - 1], quiz.questions[i]] = [quiz.questions[i], quiz.questions[i - 1]];
      if (a === 'down' && i < quiz.questions.length - 1) [quiz.questions[i + 1], quiz.questions[i]] = [quiz.questions[i], quiz.questions[i + 1]];
      if (a === 'addopt') q.options.push('');
      if (a === 'rmopt') { q.options.splice(k, 1); if (q.correct >= q.options.length) q.correct = 0; else if (q.correct > k) q.correct--; }
      if (a === 'rmimg') q.image = '';
      showEditor();
    });
  });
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
    questions: quiz.questions.map(q => q.type === 'tf' ? { ...q, type: 'choice', options: ['True', 'False'] } : q)
  };
  const bad = body.questions.findIndex(q => !q.text.trim() || (q.type === 'choice' && q.options.filter(o => o.trim()).length < 2) || (q.type === 'text' && !q.answers.some(a => a.trim())));
  if (!body.title.trim()) return toast('Give the quiz a title', true);
  if (bad >= 0) return toast(`Question ${bad + 1} is incomplete`, true);
  // keep the correct option pointing at the right text after empty options are dropped
  body.questions.forEach(q => { if (q.type === 'choice') { const right = q.options[q.correct]; q.options = q.options.filter(o => o.trim()); q.correct = Math.max(0, q.options.indexOf(right)); } });
  try {
    quiz = quiz.id ? await api('PUT', '/api/quizzes/' + quiz.id, body) : await api('POST', '/api/quizzes', body);
    toast('Saved'); showList();
  } catch (e) { toast(e.message, true); }
}
