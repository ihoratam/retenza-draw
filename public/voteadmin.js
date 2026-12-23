// Dashboard part of "Співробітник місяця / року": settings, the list of people (with photos), results and the winners picture.
// Uses api(), toast(), esc(), $() and copyText() from quizedit.js.
const V_MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const vPeriodName = p => /^\d{4}$/.test(p) ? p + ' рік' : V_MONTHS[+p.slice(5, 7) - 1] + ' ' + p.slice(0, 4);
const vColors = ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#0ea5e9', '#22c55e'];
const vColor = id => vColors[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % vColors.length];
const vInitials = n => (n.replace(/[^\p{L}\s]/gu, '').trim() || '?').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
const vAva = (p, s = 34) => p.photo ? `<img src="${esc(p.photo)}" alt="" style="width:${s}px;height:${s}px;border-radius:50%;object-fit:cover;vertical-align:middle">`
  : `<span style="display:inline-flex;width:${s}px;height:${s}px;border-radius:50%;background:${vColor(p.id)};color:#fff;font-weight:800;font-size:${Math.round(s * .38)}px;align-items:center;justify-content:center;vertical-align:middle">${esc(vInitials(p.name))}</span>`;

function voteCardHtml(v) {
  return `<div class="qrow2 card" style="margin-top:12px">
    <div class="qtitle">${v.mode === 'year' ? 'Employee of the Year' : 'Employee of the Month'}<span class="badge ${v.active ? 'on' : 'off'}">${v.active ? 'Active' : 'Inactive'}</span></div>
    ${v.active && !v.people.length ? '<div class="warnBox" style="margin:10px 0">The voting is open, but the list of people is empty: colleagues cannot find themselves. Open <b>People</b> and paste the list.</div>' : ''}
    <div class="qmeta">Voting &middot; ${esc(vPeriodName(v.period))} &middot; ${v.max} votes per person &middot; ${v.people.length} people on the list &middot; ${v.voters} voted so far &middot; no Telegram, no outside service</div>
    <div class="qbar">
      <label class="switch"><input type="checkbox" id="vToggle" ${v.active ? 'checked' : ''}><span class="sl"></span></label>
      <button id="vLink" class="btn-primary small">Copy link</button>
      <select id="vMode" class="input small" style="width:auto;padding:6px 10px"><option value="month"${v.mode === 'month' ? ' selected' : ''}>Month</option><option value="year"${v.mode === 'year' ? ' selected' : ''}>Year</option></select>
      <input id="vPeriod" class="input small" style="width:${v.mode === 'year' ? 80 : 110}px;padding:6px 10px" type="${v.mode === 'year' ? 'number' : 'month'}" value="${esc(v.period)}" title="Which month or year the votes count for">
      <label class="muted" style="font-size:13px">Votes <input id="vMax" class="input small" type="number" min="1" max="10" value="${v.max}" style="width:60px;padding:6px 8px"></label>
      <span class="grow"></span>
      <button id="vPeople" class="btn-ghost small">People (${v.people.length})</button>
      <button id="vRes" class="btn-ghost small">Results</button></div></div>`;
}

function wireVoteCard(v, back) {
  const set = async (body, msg) => { try { await api('POST', '/api/vote/settings', body); if (msg) toast(msg); } catch (e) { toast(e.message, true); } back(); };
  $('vToggle').onchange = e => set({ active: e.target.checked }, e.target.checked ? 'Voting is open' : 'Voting is closed');
  $('vMode').onchange = e => set({ mode: e.target.value }, 'Saved');
  $('vPeriod').onchange = e => set({ period: e.target.value }, 'Saved');
  $('vMax').onchange = e => set({ max: e.target.value }, 'Saved');
  $('vLink').onclick = async () => { const l = location.origin + '/vote.html'; await copyText(l); toast('Link copied: ' + l); };
  $('vPeople').onclick = () => showVotePeople(back);
  $('vRes').onclick = () => showVoteResults(null, back);
}

// ---------- people ----------
// A list copied from Zoho People or a spreadsheet: one person per line, "Name Surname" then (tab, ; or ,) the department.
function parsePeople(text) {
  const lines = text.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const sep = ['\t', ';', ','].find(s => lines[0].includes(s));
  let rows = lines.map(l => (sep ? l.split(sep) : [l]).map(c => c.trim().replace(/^"|"$/g, '')));
  // a header row from an export: find the name / surname / department columns by their titles
  const h = rows[0].map(c => c.toLowerCase());
  const col = re => h.findIndex(c => re.test(c));
  const iFirst = col(/^(first ?name|ім.я|имя)$/), iLast = col(/^(last ?name|прізвище|фамилия)$/), iFull = col(/^(name|full ?name|employee|співробітник|сотрудник|піб|фио)$/), iDept = col(/(department|відділ|отдел|підрозділ|dept)/), iMail = col(/(e-?mail|пошта|почта)/);
  if (iFirst >= 0 || iFull >= 0 || iDept >= 0 || iMail >= 0) {
    rows = rows.slice(1);
    return rows.map(r => ({ name: iFull >= 0 ? r[iFull] : [r[iFirst], r[iLast]].filter(Boolean).join(' '), dept: iDept >= 0 ? r[iDept] || '' : '', email: iMail >= 0 ? r[iMail] || '' : '' }));
  }
  // no header: name, then department, and an e-mail wherever it is
  return rows.map(r => ({ name: r[0], dept: r.slice(1).find(c => !c.includes('@')) || '', email: r.find(c => /@/.test(c)) || '' }));
}
// photos are made small in the browser (a 320 px square), so the page stays light
function squarePhoto(file) {
  return new Promise((ok, bad) => {
    const img = new Image(); img.onerror = () => bad(new Error('This file is not a picture'));
    img.onload = () => { const c = document.createElement('canvas'), S = 320, m = Math.min(img.width, img.height); c.width = c.height = S;
      c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S); c.toBlob(b => (b ? ok(b) : bad(new Error('Could not read the picture'))), 'image/jpeg', .85); };
    img.src = URL.createObjectURL(file);
  });
}

async function showVotePeople(back) {
  let v; try { v = await api('GET', '/api/vote/admin'); } catch (e) { return toast(e.message, true); }
  $('app').innerHTML = `<div class="pageHead"><div><h1>People</h1><p class="muted">${v.people.length} on the list. Colleagues pick themselves from it and vote for others on it.</p></div>
    <div class="headBtns"><button id="pBack" class="btn-ghost">&larr; Back</button></div></div>
    <div class="panel card"><div class="sectT">Zoho People</div>${!v.zohoReady
      ? '<div class="warnBox" style="margin:0">Zoho is not set up yet. Add <b>ZOHO_CLIENT_ID</b> and <b>ZOHO_CLIENT_SECRET</b> in Render (Environment). Then the list comes from Zoho People by itself and colleagues sign in with their Zoho account.</div>'
      : v.zohoPeople ? `<div class="qbar" style="border:0;padding:0;margin:0"><span class="badge on" style="margin:0">Connected</span>
          <span class="muted" style="font-size:13px">${v.zohoPeople.by ? 'by ' + esc(v.zohoPeople.by) + ' · ' : ''}${v.zohoPeople.last ? (v.zohoPeople.last.error ? '<span style="color:#f87171">last sync failed: ' + esc(v.zohoPeople.last.error) + '</span>' : 'last sync ' + new Date(v.zohoPeople.last.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) + ': ' + v.zohoPeople.last.total + ' people, ' + v.zohoPeople.last.added + ' new, ' + v.zohoPeople.last.removed + ' left, ' + v.zohoPeople.last.photos + ' photos updated') : 'updates every day'}</span>
          <span class="grow"></span><button id="zSync" class="btn-primary small">Sync now</button><button id="zOff" class="btn-ghost small danger">Disconnect</button></div>
          <div class="hint">Active employees with name, department, position, e-mail and photo come from Zoho People every day. People who left disappear from the list (their votes stay in the results).</div>`
      : `<div class="qbar" style="border:0;padding:0;margin:0"><button id="zOn" class="btn-primary small">Connect Zoho People</button><span class="muted" style="font-size:13px">Sign in with a Zoho account that can see all employees in Zoho People (HR). Access is read-only.</span></div>`}</div>
    <details class="panel card"><summary class="sectT" style="cursor:pointer;margin:0">Add someone by hand</summary><div style="margin-top:12px">
      <textarea id="pText" class="input" rows="6" style="width:100%;font-family:inherit" placeholder="One person per line: Name Surname, then a tab, ; or , the department and the work e-mail.&#10;You can paste columns straight from Zoho People or Google Sheets (with or without the header row)."></textarea>
      <div class="qbar" style="border:0;padding-top:0"><button id="pAdd" class="btn-primary small">Add to the list</button><label class="btn-ghost small upl">Load a CSV file<input id="pFile" type="file" accept=".csv,.tsv,.txt,text/csv" hidden></label>
      <span class="hint" style="margin:0">People already on the list are not doubled; their department is updated.</span></div></div></details>
    <div class="card" style="overflow:auto">${v.people.length ? `<table class="rtab"><thead><tr><th></th><th>Name</th><th>Department</th><th>Position</th><th>E-mail</th><th>Photo</th><th></th></tr></thead><tbody>
      ${v.people.map(p => p.zoho ? `<tr${p.hidden ? ' style="opacity:.45"' : ''}><td style="width:44px">${vAva(p)}</td><td><b>${esc(p.name)}</b></td><td>${esc(p.dept)}</td><td>${esc(p.title)}</td><td>${esc(p.email)}</td><td class="muted" style="font-size:12px">from Zoho${p.hidden ? ' · hidden' : ''}</td><td><button class="btn-ghost small" data-hide="${p.id}" data-h="${p.hidden ? '' : '1'}">${p.hidden ? 'Show' : 'Hide'}</button></td></tr>`
        : `<tr><td style="width:44px">${vAva(p)}</td><td><input class="input small" data-name="${p.id}" value="${esc(p.name)}" style="width:100%;padding:6px 8px"></td>
        <td><input class="input small" data-dept="${p.id}" value="${esc(p.dept)}" style="width:100%;padding:6px 8px"></td><td></td>
        <td><input class="input small" data-mail="${p.id}" value="${esc(p.email)}" placeholder="name@retenza.com" style="width:100%;padding:6px 8px"></td>
        <td style="white-space:nowrap"><label class="btn-ghost small upl">${p.photo ? 'Replace' : 'Upload'}<input type="file" accept="image/*" data-photo="${p.id}" hidden></label>${p.photo ? ` <button class="btn-ghost small" data-nophoto="${p.id}">Remove</button>` : ''}</td>
        <td style="white-space:nowrap"><button class="btn-ghost small" data-hide="${p.id}" data-h="${p.hidden ? '' : '1'}">${p.hidden ? 'Show' : 'Hide'}</button> <button class="btn-ghost small danger" data-del="${p.id}" data-who="${esc(p.name)}">Delete</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted" style="padding:16px">The list is empty. Paste it above.</p>'}</div>`;
  $('pBack').onclick = back;
  const again = () => showVotePeople(back);
  if ($('zOn')) $('zOn').onclick = async () => { try { location.href = (await api('POST', '/api/vote/zoho/connect')).url; } catch (e) { toast(e.message, true); } };
  if ($('zSync')) $('zSync').onclick = async () => { $('zSync').disabled = true; $('zSync').textContent = 'Syncing…';
    try { const r = await api('POST', '/api/vote/sync'); toast(`${r.total} people · ${r.added} new · ${r.removed} left · ${r.photos} photos`); } catch (e) { toast(e.message, true); } again(); };
  if ($('zOff')) $('zOff').onclick = async () => { if (!confirm('Disconnect Zoho People? The list stays as it is, it just stops updating.')) return; try { await api('POST', '/api/vote/zoho/disconnect'); again(); } catch (e) { toast(e.message, true); } };
  const add = async text => {
    const people = parsePeople(text);
    if (!people.length) return toast('Nothing to add', true);
    try { const r = await api('POST', '/api/vote/people', { people }); toast(`Added ${r.added}, updated ${people.length - r.added}`); again(); } catch (e) { toast(e.message, true); }
  };
  $('pAdd').onclick = () => add($('pText').value);
  $('pFile').onchange = async e => { const f = e.target.files[0]; if (f) add(await f.text()); };
  const put = async (id, body) => { try { await api('PUT', '/api/vote/people/' + id, body); toast('Saved'); } catch (e) { toast(e.message, true); again(); } };
  $('app').querySelectorAll('[data-name]').forEach(i => (i.onchange = () => put(i.dataset.name, { name: i.value })));
  $('app').querySelectorAll('[data-dept]').forEach(i => (i.onchange = () => put(i.dataset.dept, { dept: i.value })));
  $('app').querySelectorAll('[data-mail]').forEach(i => (i.onchange = () => put(i.dataset.mail, { email: i.value })));
  $('app').querySelectorAll('[data-nophoto]').forEach(b => (b.onclick = async () => { await put(b.dataset.nophoto, { photo: '' }); again(); }));
  $('app').querySelectorAll('[data-photo]').forEach(i => (i.onchange = async () => {
    const f = i.files[0]; if (!f) return;
    try {
      const blob = await squarePhoto(f);
      const r = await fetch('/api/media', { method: 'POST', headers: { 'x-admin-code': code, 'Content-Type': 'image/jpeg' }, body: blob });
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Upload failed');
      await api('PUT', '/api/vote/people/' + i.dataset.photo, { photo: d.url }); toast('Photo saved'); again();
    } catch (e) { toast(e.message, true); }
  }));
  // hidden people stay on the list (and in Zoho) but are not shown to voters and cannot be voted for
  $('app').querySelectorAll('[data-hide]').forEach(b => (b.onclick = async () => {
    try { await api('PUT', '/api/vote/people/' + b.dataset.hide, { hidden: !!b.dataset.h }); again(); } catch (e) { toast(e.message, true); }
  }));
  $('app').querySelectorAll('[data-del]').forEach(b => (b.onclick = async () => {
    if (!confirm('Remove ' + b.dataset.who + ' from the list? Votes already given stay in the results.')) return;
    try { await api('DELETE', '/api/vote/people/' + b.dataset.del); again(); } catch (e) { toast(e.message, true); }
  }));
}

// ---------- results ----------
async function showVoteResults(period, back) {
  let v; try { v = await api('GET', '/api/vote/admin' + (period ? '?period=' + encodeURIComponent(period) : '')); } catch (e) { return toast(e.message, true); }
  const fmt = t => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  const fmtD = t => new Date(t).toLocaleDateString([], { day: '2-digit', month: '2-digit' });
  if (!document.getElementById('vaCss')) document.head.insertAdjacentHTML('beforeend', `<style id="vaCss">
    .whoCell { width: 55%; min-width: 320px; text-align: left; vertical-align: middle; }
    .whoCell .vchips { justify-content: flex-start; }
    .vchips { display: flex; flex-wrap: wrap; gap: 6px; }
    .vchips.clip .vchip:nth-child(n+7) { display: none; }
    .vchip { display: inline-flex; align-items: center; gap: 7px; padding: 4px 10px 4px 4px; border-radius: 999px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.08); font-size: 13px; line-height: 1; white-space: nowrap; }
    .vchip i { font-style: normal; display: inline-flex; width: 22px; height: 22px; border-radius: 50%; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; color: #fff; }
    .vchip .vt { color: #7c7c8a; font-size: 11px; }
    .vchip .vx { background: none; border: 0; color: #7c7c8a; cursor: pointer; font-size: 15px; padding: 0 0 0 2px; line-height: 1; }
    .vchip .vx:hover { color: #f87171; }
    .vmore { background: none; border: 1px dashed rgba(255,255,255,.18); color: #a5a5b4; border-radius: 999px; padding: 4px 10px; font-size: 12px; cursor: pointer; }
    .vmore:hover { color: #fff; border-color: rgba(255,255,255,.35); }
  </style>`);
  $('app').innerHTML = `<div class="pageHead"><div><h1>Results</h1><p class="muted">${esc(vPeriodName(v.viewing))} &middot; ${v.old ? `from the old voting &middot; ${v.results.reduce((a, r) => a + r.votes, 0)} votes` : `${v.voters} people voted &middot; ${v.total} votes`}</p></div>
    <div class="headBtns"><select id="rPer" class="input" style="width:auto">${v.periods.map(p => `<option value="${p}"${p === v.viewing ? ' selected' : ''}>${esc(vPeriodName(p))}</option>`).join('')}</select>
      <button id="rBack" class="btn-ghost">&larr; Back</button><label class="btn-ghost" style="cursor:pointer" title="CSV with the columns: month (2026-07), name, team, votes">Import past results<input type="file" id="rImp" accept=".csv,text/csv" hidden></label>${v.results.length ? '<button id="rCsv" class="btn-ghost">Download CSV</button><button id="rPng" class="btn-primary">Winners picture</button>' : ''}${!v.old && v.results.length ? '<button id="rClear" class="btn-ghost danger">Clear all votes</button>' : ''}</div></div>
    ${v.periods.length <= 1 ? `<div class="card" style="padding:16px 18px;margin-bottom:14px;border-color:rgba(251,191,36,.4);background:rgba(251,191,36,.06)"><b style="color:#fbbf24">Past months are not loaded yet.</b>
      <span class="muted">Click <b>Import past results</b> above and choose the file <b>«Старе голосування — імпорт.csv»</b> on the Desktop. After that the months appear in the list on the left.</span></div>` : ''}
    ${v.results.length ? `<div class="card" style="overflow:auto"><table class="rtab"><thead><tr><th>#</th><th></th><th>Name</th><th>Department</th><th>Votes</th><th>Who voted</th></tr></thead><tbody>
      ${v.results.map((r, i) => `<tr${r.gone ? ` style="opacity:${r.old ? .6 : .45}" title="No longer on the list (left, deleted or hidden): not on the winners picture"` : ''}><td>${r.gone && !r.old ? '—' : i + 1}</td><td style="width:44px">${vAva(r)}</td><td><b>${esc(r.name)}</b></td><td>${esc(r.dept)}</td><td><b>${r.votes}</b></td>
        <td class="whoCell">${!r.voters.length ? '<span class="muted">—</span>' : `<div class="vchips${r.voters.length > 6 ? ' clip' : ''}">${r.voters.map(x => `<span class="vchip" title="${esc(x.name)}${x.at ? ' · ' + fmt(x.at) : ''}"><i style="background:${vColor(x.name)}">${esc(vInitials(x.name))}</i><span class="vn">${esc(x.name)}</span>${x.at ? `<span class="vt">${fmtD(x.at)}</span>` : ''}${r.old ? '' : `<button class="vx" data-dv="${x.id}" data-who="${esc(x.name)}" data-for="${esc(r.name)}" title="Delete this vote">&times;</button>`}</span>`).join('')}${r.voters.length > 6 ? `<button class="vmore">+${r.voters.length - 6} more</button>` : ''}</div>`}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">No votes for this period yet.</p>'}`;
  $('rBack').onclick = back;
  if ($('rClear')) $('rClear').onclick = async () => {
    if (!confirm(`Delete ALL votes for ${vPeriodName(v.viewing)}? Everybody can vote again. This cannot be undone.`)) return;
    try { const r = await api('DELETE', '/api/vote/period/' + encodeURIComponent(v.viewing)); toast(`Deleted ${r.removed} votes`); showVoteResults(v.viewing, back); } catch (e) { toast(e.message, true); }
  };
  $('rPer').onchange = e => showVoteResults(e.target.value, back);
  // past months from the old voting: a CSV with month, name, team, votes (a header row is skipped)
  $('rImp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const text = (await f.text()).replace(/^\ufeff/, '');
      const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : text.includes('\t') ? '\t' : ',';
      const cells = line => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(x => x.trim()); };
      const rows = text.split(/\r?\n/).filter(Boolean).map(cells).filter(c => /^\d{4}(-\d{2})?$/.test(c[0])).map(c => c.length >= 5 || isNaN(+c[3]) ? { period: c[0], name: c[1], dept: c[2], voter: c[3], at: c[4] } : { period: c[0], name: c[1], dept: c[2], votes: +c[3] });
      const r = await api('POST', '/api/vote/history', { rows });
      toast(`Imported ${r.rows} rows: ${r.periods.map(vPeriodName).join(', ')}`); showVoteResults(r.periods[r.periods.length - 1], back);
    } catch (err) { toast(err.message, true); }
  };
  $('app').querySelectorAll('.vmore').forEach(b => (b.onclick = () => { b.parentNode.classList.remove('clip'); b.remove(); }));
  $('app').querySelectorAll('[data-dv]').forEach(b => (b.onclick = async () => {
    if (!confirm(`Delete the vote of ${b.dataset.who} for ${b.dataset.for}? They can vote again.`)) return;
    try { await api('DELETE', '/api/vote/votes/' + b.dataset.dv); showVoteResults(v.viewing, back); } catch (e) { toast(e.message, true); }
  }));
  if (!v.results.length) return;
  $('rCsv').onclick = () => {
    const q = x => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"';
    const csv = ['Place,Name,Department,Votes,Voters'].concat(v.results.map((r, i) => [i + 1, r.name, r.dept, r.votes, (r.voters || []).map(x => x.name).join('; ')].map(q).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'votes-' + v.viewing + '.csv'; a.click();
  };
  $('rPng').onclick = () => winnersPicture(v).catch(e => toast(e.message, true));
}

// ---------- the winners picture: the three best (people still on the list), on the company's poster, 1080 x 1080 ----------
async function winnersPicture(v) {
  const top = v.results.filter(r => !r.gone && r.name !== '(видалено)').slice(0, 3);
  if (!top.length) throw new Error('No votes for people on the list yet');
  const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const S = 1080, c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d'); g.scale(2, 2); g.imageSmoothingQuality = 'high'; // drawn at 2160 px so the faces stay sharp when zoomed
  const bg = await load('img/poster-bg.webp');
  if (bg) g.drawImage(bg, 0, 0, S, S); else { g.fillStyle = '#050508'; g.fillRect(0, 0, S, S); }
  const year = /^\d{4}$/.test(v.viewing);
  if (year) { // the poster says "of the month": the title is drawn again over a piece of the same dark background
    g.save(); g.translate(S / 2, 312); g.scale(1, 0.32); const dark = g.createRadialGradient(0, 0, 0, 0, 0, 470);
    dark.addColorStop(0, 'rgba(4,4,7,1)'); dark.addColorStop(0.78, 'rgba(4,4,7,1)'); dark.addColorStop(1, 'rgba(4,4,7,0)');
    g.fillStyle = dark; g.fillRect(-540, -470, 1080, 940); g.restore();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 80px Montserrat, "Helvetica Neue", Arial, sans-serif';
    const k = Math.min(1, 682 / g.measureText('СПІВРОБІТНИКИ').width); g.font = `900 ${Math.round(80 * k)}px Montserrat, "Helvetica Neue", Arial, sans-serif`;
    g.fillText('СПІВРОБІТНИКИ', S / 2, 300); g.fillText('РОКУ', S / 2, 384);
  }
  g.textAlign = 'center'; g.fillStyle = '#fbbf24'; g.font = '700 22px "Open Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  if ('letterSpacing' in g) g.letterSpacing = '4px';
  g.fillText(vPeriodName(v.viewing).toUpperCase(), S / 2, 428);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  const W = 300, H = 360, gap = 16, n = top.length, x0 = (S - (n * W + (n - 1) * gap)) / 2, y0 = 452;
  const round = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const wrap = (text, max) => { const out = []; let line = ''; for (const w of String(text).split(/\s+/)) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out.slice(0, 2); };
  for (let i = 0; i < n; i++) {
    const p = top[i], x = x0 + i * (W + gap), cx = x + W / 2, cy = y0 + 118, R = 62;
    round(x, y0, W, H, 22); g.fillStyle = 'rgba(255,255,255,0.045)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1.5; g.stroke();
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.closePath(); g.fillStyle = vColor(p.id); g.fill(); g.clip();
    const img = p.photoBig || p.photo ? await load(p.photoBig || p.photo) : null;
    g.imageSmoothingQuality = 'high';
    if (img) g.drawImage(img, cx - R, cy - R, R * 2, R * 2);
    else { g.fillStyle = '#fff'; g.font = '800 48px "Open Sans", "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText(vInitials(p.name), cx, cy + 2); g.textBaseline = 'alphabetic'; }
    g.restore();
    g.strokeStyle = '#d6a72e'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, R + 3, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#fff'; g.font = '700 25px "Open Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    const nl = wrap(p.name, W - 40); let y = cy + R + 54; nl.forEach(l => { g.fillText(l, cx, y); y += 32; });
    g.fillStyle = '#9b9ba5'; g.font = '600 19px "Open Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
    y += 10; wrap(p.dept || p.title || '', W - 60).forEach(l => { g.fillText(l, cx, y); y += 27; });
  }
  const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'winners-' + v.viewing + '.png'; a.click();
}

(() => {
  const m = new URLSearchParams(location.search).get('zoho');
  if (m == null) return;
  history.replaceState(null, '', location.pathname);
  const wait = setInterval(() => { if (typeof showList === 'function' && $('vPeople')) { clearInterval(wait); toast(m, /fail|not|could/i.test(m)); showVotePeople(showList); } }, 300);
  setTimeout(() => clearInterval(wait), 15000);
})();
