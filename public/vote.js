// "Співробітник місяця / року": a colleague picks themself from the list, then gives up to N votes, one per colleague.
// The list of people is kept on our server (the host loads it in the dashboard), nothing comes from outside.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const COLORS = ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#0ea5e9', '#22c55e'];
let owner = '';
try { owner = localStorage.getItem('treeOwner') || ''; if (!owner) { owner = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^a-z0-9]/gi, '').slice(0, 32); localStorage.setItem('treeOwner', owner); } } catch (e) { owner = 'anon' + Math.random().toString(36).slice(2); }

let cfg = null, people = [], me = null, used = [], query = '', dept = '';
const periodName = () => cfg.mode === 'year' ? cfg.period + ' рік' : MONTHS[+cfg.period.slice(5, 7) - 1] + ' ' + cfg.period.slice(0, 4);
const title = () => cfg.mode === 'year' ? 'Співробітник року' : 'Співробітник місяця';
const initials = n => n.split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
const color = id => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const ava = p => p.photo ? `<img class="ava" src="${esc(p.photo)}" alt="" loading="lazy">` : `<div class="ava" style="background:${color(p.id)}">${esc(initials(p.name))}</div>`;
const LAT = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'e', ъ: '' };
const norm = s => s.toLowerCase().replace(/['’`ʼ]/g, '');
// one spelling for both alphabets, loose on the letters people spell differently (h/g, i/y, kh/h)
const loose = s => [...norm(s)].map(c => LAT[c] ?? c).join('').replace(/kh/g, 'h').replace(/g/g, 'h').replace(/[iy]+/g, 'i').replace(/j/g, 'i').replace(/w/g, 'v');
function toast(t, bad) { const d = document.createElement('div'); d.className = 'toast' + (bad ? ' bad' : ''); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-owner': owner }, body: JSON.stringify(body) } : { headers: { 'x-owner': owner } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Щось пішло не так');
  return d;
}
const head = () => `<div class="head"><span class="pill"><i></i>${esc(periodName().toUpperCase())}</span><h1 class="gradient-text">${title()}</h1>
  <p class="sub muted">Оберіть колег, які найбільше вразили вас ${cfg.mode === 'year' ? 'цього року' : 'цього місяця'}. У вас ${cfg.max} ${cfg.max === 1 ? 'голос' : cfg.max < 5 ? 'голоси' : 'голосів'}, за кожного колегу — один.</p></div>`;

async function init() {
  try { cfg = await api('/api/vote'); } catch (e) { return $('app').innerHTML = `<div class="card msg"><h2>Немає зв’язку</h2><p class="muted">${esc(e.message)}. Оновіть сторінку.</p></div>`; }
  document.title = title() + ' · Retenza';
  if (!cfg.active) return $('app').innerHTML = `<div class="card msg"><h2>Голосування зараз закрите</h2><p class="muted">Організатор відкриє його, коли настане час. Тоді оновіть цю сторінку.</p></div>`;
  people = cfg.people;
  if (!people.length) return $('app').innerHTML = `<div class="card msg"><h2>Список ще не готовий</h2><p class="muted">Організатор ще не додав співробітників. Спробуйте трохи пізніше.</p></div>`;
  const err = new URLSearchParams(location.search).get('err');
  if (err != null) history.replaceState(null, '', location.pathname);
  if (cfg.auth === 'zoho') { me = cfg.me; return me ? loadMine() : askZoho(err); }
  let saved = null; try { saved = localStorage.getItem('voteMe'); } catch (e) {}
  me = people.find(p => p.id === saved) || null;
  me ? loadMine() : askWho(err);
}

// sign-in with the company Zoho account: the server finds the person by their e-mail
function askZoho(err) {
  $('app').innerHTML = head() + `<div class="card who"><h2>Хто голосує?</h2><p class="muted" style="margin:0">Увійдіть своїм робочим акаунтом Zoho, і система сама знайде вас у списку.</p>
    <a class="btn-primary" href="/api/vote/zoho/login" style="display:block;padding:12px">Увійти через Zoho</a>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}<p class="muted" style="margin:0;font-size:12px">Ваш голос бачить лише організатор.</p></div>`;
}

function askWho(err) {
  $('app').innerHTML = head() + `<div class="card who"><h2>Хто голосує?</h2><p class="muted" style="margin:0">Знайдіть себе у списку: введіть ім’я або прізвище.</p>
    <div class="pick"><input id="whoIn" class="input" placeholder="Ім’я Прізвище" autocomplete="off"><div id="sugg" class="sugg" hidden></div></div>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}<p class="muted" style="margin:0;font-size:12px">Немає себе у списку? Напишіть організатору.</p></div>`;
  const inp = $('whoIn'), box = $('sugg');
  let hits = [], on = 0;
  const draw = () => {
    const q = norm(inp.value.trim());
    const lq = loose(q);
    hits = q.length < 2 ? [] : people.filter(p => norm(p.name).includes(q) || loose(p.name).includes(lq)).slice(0, 8);
    on = 0; box.hidden = q.length < 2;
    box.innerHTML = (hits.length ? '' : '<div style="padding:10px 12px;color:#94a3b8;font-size:13px">Нікого не знайдено. Спробуйте прізвище.</div>') + hits.map((p, i) => `<button type="button" data-i="${i}" class="${i === on ? 'on' : ''}">${esc(p.name)}<small>${esc(p.dept)}</small></button>`).join('');
  };
  const choose = p => { me = p; try { localStorage.setItem('voteMe', p.id); } catch (e) {} loadMine(); };
  inp.oninput = draw;
  inp.onkeydown = e => { if (e.key === 'Enter' && hits[on]) choose(hits[on]); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % (hits.length || 1); box.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === on)); } };
  box.onclick = e => { const b = e.target.closest('[data-i]'); if (b) choose(hits[+b.dataset.i]); };
  inp.focus();
}

async function loadMine() {
  try {
    const d = await api('/api/vote/mine?voter=' + encodeURIComponent(me.id));
    if (d.taken) { const n = me.name; me = null; try { localStorage.removeItem('voteMe'); } catch (e) {} return askWho(`Від імені «${n}» уже голосували з іншого пристрою. Якщо це не ви, напишіть організатору.`); }
    used = d.used;
  } catch (e) { return toast(e.message, true); }
  draw();
}

function draw() {
  const left = cfg.max - used.length;
  const depts = [...new Set(people.map(p => p.dept).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'uk'));
  const q = norm(query.trim());
  const list = people.filter(p => p.id !== me.id && (!dept || p.dept === dept) && (!q || norm(p.name).includes(q) || loose(p.name).includes(loose(q))));
  $('app').innerHTML = head() + `<div class="vbar"><div class="me">Ви голосуєте як <b>${esc(me.name)}</b><button id="notMe" type="button">Це не я</button></div>
      <div class="left">${left > 0 ? `Залишилось ${left} з ${cfg.max}` : 'Усі голоси віддано 💛'}</div></div>
    ${left > 0 ? '' : `<div class="card msg" style="margin:0 auto 18px"><h2>Дякуємо!</h2><p class="muted" style="margin:0">Ви віддали всі голоси. Результати оголосить організатор.</p></div>`}
    <div class="filters"><input id="q" class="input" placeholder="Пошук колеги" value="${esc(query)}">
      ${depts.length > 1 ? `<select id="dept" class="input" style="flex:none"><option value="">Усі відділи</option>${depts.map(d => `<option${d === dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select>` : ''}</div>
    <div class="grid">${list.map(p => `<div class="card cand${used.includes(p.id) ? ' done' : ''}">${ava(p)}<div class="nm">${esc(p.name)}</div><div class="dp">${esc([p.title, p.dept].filter(Boolean).join(' · '))}</div>
      ${used.includes(p.id) ? '<div class="ok">✓ Зараховано</div>' : left > 0 ? `<button class="btn-primary" data-v="${p.id}">Проголосувати</button>` : ''}</div>`).join('') || '<p class="muted">Нікого не знайдено.</p>'}</div>`;
  $('notMe').onclick = async () => {
    me = null; used = [];
    if (cfg.auth === 'zoho') { await fetch('/api/vote/logout', { method: 'POST' }).catch(() => {}); return askZoho(); }
    try { localStorage.removeItem('voteMe'); } catch (e) {} askWho();
  };
  const qi = $('q'); qi.oninput = () => { query = qi.value; const pos = qi.selectionStart; draw(); const n = $('q'); n.focus(); n.setSelectionRange(pos, pos); };
  if ($('dept')) $('dept').onchange = e => { dept = e.target.value; draw(); };
  $('app').querySelectorAll('[data-v]').forEach(b => (b.onclick = async () => {
    const p = people.find(x => x.id === b.dataset.v);
    b.disabled = true;
    try { used = (await api('/api/vote', { voter: me.id, cand: p.id })).used; toast('Голос за ' + p.name + ' зараховано'); }
    catch (e) { toast(e.message, true); b.disabled = false; return; }
    draw();
  }));
}

init();
