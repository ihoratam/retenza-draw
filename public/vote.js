// "Співробітник місяця / року": a colleague picks themself from the list, then gives up to N votes, one per colleague.
// The list of people is kept on our server (the host loads it in the dashboard), nothing comes from outside.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// language: Ukrainian / English / Russian, the same choice as in the games (localStorage uiLang)
let lang = 'uk'; try { lang = localStorage.getItem('uiLang') || ''; } catch (e) {}
if (!['uk', 'en', 'ru'].includes(lang)) { const n = (navigator.language || '').slice(0, 2); lang = n === 'ru' ? 'ru' : n === 'en' ? 'en' : 'uk'; }
document.documentElement.lang = lang;
const L = {
  en: { 'Співробітники місяця': 'Employees of the Month', 'Співробітники року': 'Employees of the Year', 'рік': '', 'Немає зв’язку': 'No connection', 'Оновіть сторінку.': 'Refresh the page.',
    'Голосування зараз закрите': 'Voting is closed now', 'Організатор відкриє його, коли настане час. Тоді оновіть цю сторінку.': 'The organizer will open it when it is time. Then refresh this page.',
    'Список ще не готовий': 'The list is not ready yet', 'Організатор ще не додав співробітників. Спробуйте трохи пізніше.': 'The organizer has not added the people yet. Try a bit later.',
    'Хто голосує?': 'Who is voting?', 'Увійдіть своїм робочим акаунтом Zoho, і система сама знайде вас у списку.': 'Sign in with your work Zoho account and the system will find you on the list.',
    'Увійти через Zoho': 'Sign in with Zoho', 'Ваш голос бачить лише організатор.': 'Only the organizer sees your vote.', 'Знайдіть себе у списку: введіть ім’я або прізвище.': 'Find yourself on the list: type your name or surname.',
    'Ім’я Прізвище': 'Name Surname', 'Немає себе у списку? Напишіть організатору.': 'Not on the list? Write to the organizer.', 'Нікого не знайдено. Спробуйте прізвище.': 'Nobody found. Try the surname.',
    'Ви голосуєте як': 'You are voting as', 'Це не я': 'Not me', 'Залишилось {n} з {m}': '{n} of {m} left', 'Усі голоси віддано 💛': 'All votes given 💛', 'Дякуємо!': 'Thank you!',
    'Ви віддали всі голоси. Результати оголосить організатор.': 'You have given all your votes. The organizer will announce the results.', 'Пошук колеги': 'Find a colleague',
    '✓ Зараховано': '✓ Counted', 'Проголосувати': 'Vote', 'Нікого не знайдено.': 'Nobody found.', 'Голос за {name} зараховано': 'Vote for {name} counted', 'Щось пішло не так': 'Something went wrong',
    'Без відділу': 'No department', 'Розгорнути всі': 'Open all', 'Згорнути всі': 'Close all', 'ваш голос': 'your vote', 'ваші голоси': 'your votes', 'ваших голосів': 'your votes',
    'sub': 'Choose the colleagues who impressed you most {when}.', 'rule': '1 vote per colleague', 'цього року': 'this year', 'цього місяця': 'this month', 'голос': 'vote', 'голоси': 'votes', 'голосів': 'votes',
    'taken': 'Someone has already voted as «{name}» from another device. If it was not you, write to the organizer.', 'Усі активності': 'All activities', 'Завантаження…': 'Loading…',
    'Скасувати голос': 'Take back', 'Скасувати голос за {name}? Його можна буде віддати іншому колезі.': 'Take back your vote for {name}? You can give it to another colleague.', 'Голос за {name} скасовано': 'Vote for {name} taken back' },
  ru: { 'Співробітники місяця': 'Сотрудники месяца', 'Співробітники року': 'Сотрудники года', 'рік': 'год', 'Немає зв’язку': 'Нет связи', 'Оновіть сторінку.': 'Обновите страницу.',
    'Голосування зараз закрите': 'Голосование сейчас закрыто', 'Організатор відкриє його, коли настане час. Тоді оновіть цю сторінку.': 'Организатор откроет его, когда придёт время. Тогда обновите эту страницу.',
    'Список ще не готовий': 'Список ещё не готов', 'Організатор ще не додав співробітників. Спробуйте трохи пізніше.': 'Организатор ещё не добавил сотрудников. Попробуйте чуть позже.',
    'Хто голосує?': 'Кто голосует?', 'Увійдіть своїм робочим акаунтом Zoho, і система сама знайде вас у списку.': 'Войдите рабочим аккаунтом Zoho, и система сама найдёт вас в списке.',
    'Увійти через Zoho': 'Войти через Zoho', 'Ваш голос бачить лише організатор.': 'Ваш голос видит только организатор.', 'Знайдіть себе у списку: введіть ім’я або прізвище.': 'Найдите себя в списке: введите имя или фамилию.',
    'Ім’я Прізвище': 'Имя Фамилия', 'Немає себе у списку? Напишіть організатору.': 'Нет себя в списке? Напишите организатору.', 'Нікого не знайдено. Спробуйте прізвище.': 'Никого не найдено. Попробуйте фамилию.',
    'Ви голосуєте як': 'Вы голосуете как', 'Це не я': 'Это не я', 'Залишилось {n} з {m}': 'Осталось {n} из {m}', 'Усі голоси віддано 💛': 'Все голоса отданы 💛', 'Дякуємо!': 'Спасибо!',
    'Ви віддали всі голоси. Результати оголосить організатор.': 'Вы отдали все голоса. Результаты объявит организатор.', 'Пошук колеги': 'Поиск коллеги',
    '✓ Зараховано': '✓ Засчитано', 'Проголосувати': 'Проголосовать', 'Нікого не знайдено.': 'Никого не найдено.', 'Голос за {name} зараховано': 'Голос за {name} засчитан', 'Щось пішло не так': 'Что-то пошло не так',
    'Без відділу': 'Без отдела', 'Розгорнути всі': 'Развернуть все', 'Згорнути всі': 'Свернуть все', 'ваш голос': 'ваш голос', 'ваші голоси': 'ваши голоса', 'ваших голосів': 'ваших голосов',
    'sub': 'Выберите коллег, которые больше всего впечатлили вас {when}.', 'rule': '1 голос — 1 коллеге', 'цього року': 'в этом году', 'цього місяця': 'в этом месяце', 'голос': 'голос', 'голоси': 'голоса', 'голосів': 'голосов',
    'taken': 'От имени «{name}» уже голосовали с другого устройства. Если это были не вы, напишите организатору.', 'Усі активності': 'Все активности', 'Завантаження…': 'Загрузка…',
    'Скасувати голос': 'Отменить голос', 'Скасувати голос за {name}? Його можна буде віддати іншому колезі.': 'Отменить голос за {name}? Его можно будет отдать другому коллеге.', 'Голос за {name} скасовано': 'Голос за {name} отменён' },
  uk: { 'sub': 'Оберіть колег, які найбільше вразили вас {when}.', 'rule': '1 голос — 1 колезі', 'taken': 'Від імені «{name}» уже голосували з іншого пристрою. Якщо це не ви, напишіть організатору.' }
};
const T = (k, v) => { let s = (L[lang] && L[lang][k] != null) ? L[lang][k] : k; if (v) s = s.replace(/\{(\w+)\}/g, (m, x) => (x in v ? v[x] : m)); return s; };
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
const MONTHS = { uk: ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'] }[lang];
const langBar = () => `<div class="langs">${[['uk', 'УКР'], ['en', 'EN'], ['ru', 'РУС']].map(([k, t]) => `<button type="button" data-lang="${k}" class="${k === lang ? 'on' : ''}">${t}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (!b || b.dataset.lang === lang) return; try { localStorage.setItem('uiLang', b.dataset.lang); } catch (x) {} location.reload(); });
const COLORS = ['#6366f1', '#ec4899', '#14b8a6', '#f59e0b', '#8b5cf6', '#ef4444', '#0ea5e9', '#22c55e'];
let owner = '';
try { owner = localStorage.getItem('treeOwner') || ''; if (!owner) { owner = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^a-z0-9]/gi, '').slice(0, 32); localStorage.setItem('treeOwner', owner); } } catch (e) { owner = 'anon' + Math.random().toString(36).slice(2); }

let cfg = null, people = [], me = null, used = [], query = '', open = new Set(), openAll = false;
const periodName = () => cfg.mode === 'year' ? (cfg.period + ' ' + T('рік')).trim() : MONTHS[+cfg.period.slice(5, 7) - 1] + ' ' + cfg.period.slice(0, 4);
const title = () => T(cfg.mode === 'year' ? 'Співробітники року' : 'Співробітники місяця');
const initials = n => n.split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
const color = id => COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const ava = (p, cls = 'ava') => p.photo ? `<img class="${cls}" src="${esc(p.photo)}" alt="" loading="lazy">` : `<div class="${cls}" style="background:${color(p.id)}">${esc(initials(p.name))}</div>`;
// each department gets its own colour (the same every time)
const HUES = [[99, 102, 241], [236, 72, 153], [20, 184, 166], [245, 158, 11], [139, 92, 246], [14, 165, 233], [34, 197, 94], [239, 68, 68]];
const hue = g => HUES[[...(g || '-')].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length].join(',');
const deptMark = g => esc((g || '?').replace(/\b(Department|Team)\b/gi, '').replace(/&/g, ' ').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '·');
const ICON_SEARCH = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
const countWord = (n, kind) => lang === 'en' ? n + ' ' + (kind === 'p' ? (n === 1 ? 'colleague' : 'colleagues') : (n === 1 ? 'team' : 'teams'))
  : n + ' ' + (kind === 'p' ? (lang === 'ru' ? plural(n, 'коллега', 'коллеги', 'коллег') : plural(n, 'колега', 'колеги', 'колег')) : (lang === 'ru' ? plural(n, 'команда', 'команды', 'команд') : plural(n, 'команда', 'команди', 'команд')));
const LAT = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'e', ъ: '' };
const norm = s => s.toLowerCase().replace(/['’`ʼ]/g, '');
// one spelling for both alphabets, loose on the letters people spell differently (h/g, i/y, kh/h)
const loose = s => [...norm(s)].map(c => LAT[c] ?? c).join('').replace(/kh/g, 'h').replace(/g/g, 'h').replace(/[iy]+/g, 'i').replace(/j/g, 'i').replace(/w/g, 'v');
function toast(t, bad) { const d = document.createElement('div'); d.className = 'toast' + (bad ? ' bad' : ''); d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-owner': owner }, body: JSON.stringify(body) } : { headers: { 'x-owner': owner } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || T('Щось пішло не так'));
  return d;
}
const head = () => `<div class="head"><div class="eyebrow"><i></i>${esc(periodName())}<i></i></div><h1>${title()}</h1>
  <p class="sub">${esc(T('sub', { when: T(cfg.mode === 'year' ? 'цього року' : 'цього місяця') }))}</p>
  <div class="rules"><span><b>${cfg.max}</b> ${esc(T(plural(cfg.max, 'голос', 'голоси', 'голосів')))}</span><span>${esc(T('rule'))}</span></div></div>`;

async function init() {
  try { cfg = await api('/api/vote'); } catch (e) { return $('app').innerHTML = `<div class="card msg"><h2>${T('Немає зв’язку')}</h2><p class="muted">${esc(e.message)} ${T('Оновіть сторінку.')}</p></div>`; }
  document.title = title() + ' · Retenza';
  if (!cfg.active) return $('app').innerHTML = `<div class="card msg"><h2>${T('Голосування зараз закрите')}</h2><p class="muted">${T('Організатор відкриє його, коли настане час. Тоді оновіть цю сторінку.')}</p></div>`;
  people = cfg.people;
  if (!people.length) return $('app').innerHTML = `<div class="card msg"><h2>${T('Список ще не готовий')}</h2><p class="muted">${T('Організатор ще не додав співробітників. Спробуйте трохи пізніше.')}</p></div>`;
  const err = new URLSearchParams(location.search).get('err');
  if (err != null) history.replaceState(null, '', location.pathname);
  if (cfg.auth === 'zoho') { me = cfg.me; return me ? loadMine() : askZoho(err); }
  let saved = null; try { saved = localStorage.getItem('voteMe'); } catch (e) {}
  me = people.find(p => p.id === saved) || null;
  me ? loadMine() : askWho(err);
}

// sign-in with the company Zoho account: the server finds the person by their e-mail
function askZoho(err) {
  $('app').innerHTML = head() + `<div class="card who"><h2>${T('Хто голосує?')}</h2><p class="muted" style="margin:0">${T('Увійдіть своїм робочим акаунтом Zoho, і система сама знайде вас у списку.')}</p>
    <a class="btn-primary" href="/api/vote/zoho/login" style="display:block;padding:13px;text-decoration:none">${T('Увійти через Zoho')}</a>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}<p class="muted" style="margin:0;font-size:12px">${T('Ваш голос бачить лише організатор.')}</p></div>`;
}

function askWho(err) {
  $('app').innerHTML = head() + `<div class="card who"><h2>${T('Хто голосує?')}</h2><p class="muted" style="margin:0">${T('Знайдіть себе у списку: введіть ім’я або прізвище.')}</p>
    <div class="pick"><input id="whoIn" class="input" placeholder="${T('Ім’я Прізвище')}" autocomplete="off"><div id="sugg" class="sugg" hidden></div></div>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}<p class="muted" style="margin:0;font-size:12px">${T('Немає себе у списку? Напишіть організатору.')}</p></div>`;
  const inp = $('whoIn'), box = $('sugg');
  let hits = [], on = 0;
  const draw = () => {
    const q = norm(inp.value.trim());
    const lq = loose(q);
    hits = q.length < 2 ? [] : people.filter(p => norm(p.name).includes(q) || loose(p.name).includes(lq)).slice(0, 8);
    on = 0; box.hidden = q.length < 2;
    box.innerHTML = (hits.length ? '' : '<div style="padding:10px 12px;color:#94a3b8;font-size:13px">' + esc(T('Нікого не знайдено. Спробуйте прізвище.')) + '</div>') + hits.map((p, i) => `<button type="button" data-i="${i}" class="${i === on ? 'on' : ''}">${esc(p.name)}<small>${esc(p.dept)}</small></button>`).join('');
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
    if (d.taken) { const n = me.name; me = null; try { localStorage.removeItem('voteMe'); } catch (e) {} return askWho(T('taken', { name: n })); }
    used = d.used;
  } catch (e) { return toast(e.message, true); }
  draw();
}

// the colleagues are grouped like the department tree in Zoho People: department > team > people
function draw() {
  const left = cfg.max - used.length;
  const q = norm(query.trim()), lq = loose(q);
  const hit = p => !q || norm(p.name).includes(q) || loose(p.name).includes(lq) || norm(p.dept || '').includes(q) || norm(p.title || '').includes(q);
  const others = people.filter(p => p.id !== me.id);
  const groups = new Map();
  for (const p of others) { const g = p.group || p.dept || ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
  const order = [...groups.keys()].sort((a, b) => (!a) - (!b) || groups.get(b).length - groups.get(a).length || a.localeCompare(b));
  const card = (p, i) => { const done = used.includes(p.id);
    return `<div class="cand${done ? ' done' : ''}" style="animation-delay:${Math.min(i, 12) * 25}ms"><div class="avWrap">${ava(p)}${done ? '<span class="tick">✓</span>' : ''}</div>
      <div class="nm">${esc(p.name)}</div><div class="dp">${esc(p.title || '')}</div>
      ${done ? `<div class="ok">${T('✓ Зараховано')}</div><button type="button" class="undo" data-u="${p.id}">${T('Скасувати голос')}</button>` : left > 0 ? `<button class="voteBtn" data-v="${p.id}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>${T('Проголосувати')}</button>` : '<div class="ok off"></div>'}</div>`; };
  const section = g => {
    const all = groups.get(g), list = all.filter(hit);
    if (!list.length) return '';
    const mine = all.filter(p => used.includes(p.id)).length;
    const isOpen = q || openAll || open.has(g);
    const teams = new Map(); for (const p of list) { const t = p.dept && p.dept !== g ? p.dept : ''; if (!teams.has(t)) teams.set(t, []); teams.get(t).push(p); }
    const tk = [...teams.keys()].sort((a, b) => (a ? 1 : 0) - (b ? 1 : 0) || a.localeCompare(b));
    const nTeams = new Set(all.map(p => p.dept && p.dept !== g ? p.dept : '').filter(Boolean)).size;
    const faces = all.filter(p => p.photo).slice(0, 5);
    let n = 0;
    return `<section class="dep${isOpen ? ' open' : ''}" style="--h:${hue(g)}"><button type="button" class="depHead" data-g="${esc(g)}">
        <span class="mark">${deptMark(g)}</span>
        <span class="dt"><span class="dn">${esc(g || T('Без відділу'))}</span><span class="ds">${countWord(all.length, 'p')}${nTeams ? ' · ' + countWord(nTeams, 't') : ''}</span></span>
        <span class="faces">${faces.map(p => ava(p, 'face')).join('')}${all.length > faces.length && faces.length ? `<span class="face more">+${all.length - faces.length}</span>` : ''}</span>
        ${mine ? `<span class="mine">✓ ${mine}</span>` : ''}${q ? `<span class="cnt">${list.length}</span>` : ''}<span class="chev">›</span></button>
      ${isOpen ? `<div class="depBody">${tk.map(t => `${t ? `<div class="team"><span>${esc(t)}</span><i>${teams.get(t).length}</i></div>` : ''}<div class="grid">${teams.get(t).map(p => card(p, n++)).join('')}</div>`).join('')}</div>` : ''}</section>`;
  };
  const body = order.map(section).join('');
  const slots = Array.from({ length: cfg.max }, (_, i) => { const p = people.find(x => x.id === used[i]); return p ? `<span class="slot full" title="${esc(p.name)}">${ava(p, 'sav')}</span>` : `<span class="slot"></span>`; }).join('');
  $('app').innerHTML = head() + `<div class="ballot"><div class="meBox">${ava(me, 'meAva')}<div><div class="lbl">${T('Ви голосуєте як')}</div><div class="meName">${esc(me.name)} <button id="notMe" type="button">${T('Це не я')}</button></div></div></div>
      <div class="slotsBox"><div class="slots">${slots}</div><div class="left${left ? '' : ' all'}">${left > 0 ? T('Залишилось {n} з {m}', { n: left, m: cfg.max }) : T('Усі голоси віддано 💛')}</div></div></div>
    ${left > 0 ? '' : `<div class="thanks"><b>${T('Дякуємо!')}</b> ${T('Ви віддали всі голоси. Результати оголосить організатор.')}</div>`}
    <div class="filters"><label class="search">${ICON_SEARCH}<input id="q" placeholder="${T('Пошук колеги')}" value="${esc(query)}" autocomplete="off"></label>
      <button type="button" id="allBtn" class="btn-ghost">${T(openAll ? 'Згорнути всі' : 'Розгорнути всі')}</button></div>
    <div class="tree">${body || `<p class="muted" style="text-align:center">${T('Нікого не знайдено.')}</p>`}</div>`;
  $('notMe').onclick = async () => {
    me = null; used = [];
    if (cfg.auth === 'zoho') { await fetch('/api/vote/logout', { method: 'POST' }).catch(() => {}); return askZoho(); }
    try { localStorage.removeItem('voteMe'); } catch (e) {} askWho();
  };
  const qi = $('q'); qi.oninput = () => { query = qi.value; const pos = qi.selectionStart; draw(); const n = $('q'); n.focus(); n.setSelectionRange(pos, pos); };
  $('allBtn').onclick = () => { openAll = !openAll; if (!openAll) open.clear(); draw(); };
  $('app').querySelectorAll('[data-g]').forEach(b => (b.onclick = () => { const g = b.dataset.g; if (openAll) { openAll = false; order.forEach(x => open.add(x)); } open.has(g) ? open.delete(g) : open.add(g); const y = b.getBoundingClientRect().top; draw(); const nb = [...$('app').querySelectorAll('[data-g]')].find(x => x.dataset.g === g); if (nb) scrollBy(0, nb.getBoundingClientRect().top - y); }));
  $('app').querySelectorAll('[data-u]').forEach(b => (b.onclick = async () => {
    const p = people.find(x => x.id === b.dataset.u);
    if (!confirm(T('Скасувати голос за {name}? Його можна буде віддати іншому колезі.', { name: p.name }))) return;
    b.disabled = true;
    try { used = (await api('/api/vote/undo', { voter: me.id, cand: p.id })).used; toast(T('Голос за {name} скасовано', { name: p.name })); }
    catch (e) { toast(e.message, true); b.disabled = false; return; }
    const y = b.getBoundingClientRect().top; draw();
    const nb = $('app').querySelector(`[data-v="${p.id}"]`); if (nb) scrollBy(0, nb.getBoundingClientRect().top - y);
  }));
  $('app').querySelectorAll('[data-v]').forEach(b => (b.onclick = async () => {
    const p = people.find(x => x.id === b.dataset.v);
    b.disabled = true;
    try { used = (await api('/api/vote', { voter: me.id, cand: p.id })).used; toast(T('Голос за {name} зараховано', { name: p.name })); }
    catch (e) { toast(e.message, true); b.disabled = false; return; }
    const y = b.getBoundingClientRect().top; draw();
    const nc = [...$('app').querySelectorAll('.cand.done')].find(c => c.querySelector('.nm').textContent === p.name);
    if (nc) { scrollBy(0, nc.getBoundingClientRect().top - y + 140); nc.classList.add('pop'); }
  }));
}

document.body.insertAdjacentHTML('beforeend', langBar());
document.querySelectorAll('[data-t]').forEach(el => { el.textContent = T(el.dataset.t); });
const hb = document.querySelector('.homeFixed'); if (hb) hb.title = T('Усі активності');
init();
