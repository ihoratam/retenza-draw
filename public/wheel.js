// Колесо фортуни: a colleague signs in with Zoho and spins once. The server picks the prize; a prize that is gone leaves the wheel.
const $ = id => document.getElementById(id);
// language: Ukrainian / English / Russian, the same choice as in the games and the voting (localStorage uiLang)
let lang = 'uk'; try { lang = localStorage.getItem('uiLang') || ''; } catch (e) {}
if (!['uk', 'en', 'ru'].includes(lang)) { const n = (navigator.language || '').slice(0, 2); lang = n === 'ru' ? 'ru' : n === 'en' ? 'en' : 'uk'; }
document.documentElement.lang = lang;
const L = {
  eyebrow: ['Retenza · Новий рік', 'Retenza · New Year', 'Retenza · Новый год'],
  title: ['Колесо фортуни', 'Wheel of Fortune', 'Колесо фортуны'],
  sub: ['Крутіть колесо та забирайте свій приз. Кожен крутить один раз, а приз, який уже виграли, зникає з колеса.', 'Spin the wheel and take your prize. Everyone spins once, and a prize that is won leaves the wheel.', 'Крутите колесо и забирайте свой приз. Каждый крутит один раз, а приз, который уже выиграли, исчезает с колеса.'],
  closed: ['Колесо зараз закрите. Загляньте пізніше', 'The wheel is closed right now. Come back later', 'Колесо сейчас закрыто. Загляните позже'],
  noZoho: ['Вхід через Zoho ще не налаштований. Напишіть організатору.', 'Zoho sign-in is not set up yet. Write to the organiser.', 'Вход через Zoho ещё не настроен. Напишите организатору.'],
  signIn: ['Увійти через Zoho', 'Sign in with Zoho', 'Войти через Zoho'],
  signNote: ['Щоб крутити, увійдіть робочим акаунтом Zoho. Кожен крутить один раз.', 'Sign in with your work Zoho account to spin. Everyone spins once.', 'Чтобы крутить, войдите рабочим аккаунтом Zoho. Каждый крутит один раз.'],
  pickBtn: ['Обрати свій приз', 'Choose your prize', 'Выбрать свой приз'],
  pickNote: ['Вам випав «Your Choice»: оберіть будь-який приз, що залишився.', 'You got “Your Choice”: pick any prize that is left.', 'Вам выпал «Your Choice»: выберите любой оставшийся приз.'],
  yours: ['Ваш приз', 'Your prize', 'Ваш приз'],
  contact: ["Організатор зв'яжеться з вами", 'The organiser will get in touch', 'Организатор свяжется с вами'],
  allGone: ['Усі призи вже розіграно. Дякуємо всім!', 'All prizes have been won. Thank you all!', 'Все призы уже разыграны. Спасибо всем!'],
  spin: ['Крутити колесо', 'Spin the wheel', 'Крутить колесо'],
  spinning: ['Крутиться…', 'Spinning…', 'Крутится…'],
  prizes: ['Призи', 'Prizes', 'Призы'],
  won: ['Уже виграли', 'Already won', 'Уже выиграли'],
  gone: ['розіграно', 'won', 'разыграно'],
  congrats: ['Вітаємо', 'Congratulations', 'Поздравляем'],
  handOver: ["Організатор зв'яжеться з вами, щоб передати приз.", 'The organiser will get in touch to hand over the prize.', 'Организатор свяжется с вами, чтобы передать приз.'],
  great: ['Чудово!', 'Great!', 'Отлично!'],
  youGot: ['Вам випав', 'You got', 'Вам выпал'],
  yourChoice: ['Ваш вибір', 'Your choice', 'Ваш выбор'],
  pickAny: ['Оберіть будь-який приз, що залишився:', 'Pick any prize that is left:', 'Выберите любой оставшийся приз:'],
  noneLeft: ['На жаль, призів уже не залишилось.', 'Sorry, there are no prizes left.', 'К сожалению, призов уже не осталось.'],
  later: ['Оберу пізніше', "I'll choose later", 'Выберу позже'],
  confirm: ['Обрати «{p}»?', 'Choose “{p}”?', 'Выбрать «{p}»?'],
  empty: ['Призів більше немає', 'No prizes left', 'Призов больше нет'],
  loading: ['Завантаження…', 'Loading…', 'Загрузка…'],
  notIn: ['Колесо лише для учасників розіграшу. Якщо ви теж учасник, напишіть організатору.', 'The wheel is only for the participants of the draw. If you are one, write to the organiser.', 'Колесо только для участников розыгрыша. Если вы тоже участник, напишите организатору.'],
  noneSlice: ['Не цього разу', 'Next time', 'Не в этот раз'],
  noneTitle: ['Не цього разу', 'Not this time', 'Не в этот раз'],
  noneText: ['Цього разу приз не випав. Дякуємо, що взяли участь, і гарних свят!', 'No prize this time. Thank you for taking part, and happy holidays!', 'В этот раз приз не выпал. Спасибо за участие и хороших праздников!'],
  noneMine: ['Цього разу приз не випав Дякуємо за участь!', 'No prize this time Thank you for taking part!', 'В этот раз приз не выпал Спасибо за участие!'],
  ok: ['Дякую!', 'Thanks!', 'Спасибо!'],
  odds: ['Призів залишилось: <b>{p}</b> · ще не крутили: <b>{n}</b>. У кожного однаковий шанс.', 'Prizes left: <b>{p}</b> · still to spin: <b>{n}</b>. Everyone has the same chance.', 'Призов осталось: <b>{p}</b> · ещё не крутили: <b>{n}</b>. У каждого одинаковый шанс.'],
};
const LI = { uk: 0, en: 1, ru: 2 }[lang];
const T = (k, v) => String(L[k][LI]).replace(/\{(\w+)\}/g, (_, x) => v[x]);
// the prize texts come from the server in Ukrainian; the default ones are translated here
const DESC = {
  'Early Finish': ['Finish the working day or shift an hour early, twice', 'Дважды закончить рабочий день или смену на час раньше'],
  'Slow Start': ['Start the working day or shift an hour later, twice', 'Дважды начать рабочий день или смену на час позже'],
  'Mentor of Your Choice': ['A one-to-one meeting with a company leader of your choice', 'Индивидуальная встреча с руководителем компании на выбор'],
  'Coffee & Dessert': ['Coffee and dessert on the company ($5)', 'Кофе и десерт за счёт компании ($5)'],
  'Pizza Day': ['Pizza on the company ($7)', 'Пицца за счёт компании ($7)'],
  'Christmas Drink': ['A bottle of rum or its cash value ($15)', 'Бутылка рома или её денежный эквивалент ($15)'],
  'Cinema for Two': ['Two cinema tickets or their cash value ($11)', 'Два билета в кино или их денежный эквивалент ($11)'],
  'Shopping Voucher': ['A gift card for a shop of the winner’s choice ($11)', 'Подарочный сертификат магазина на выбор победителя ($11)'],
  'Netflix Pass': ['A month of Netflix on the company ($11)', 'Месяц подписки на Netflix за счёт компании ($11)'],
  'Retenza Backpack': ['A backpack with the company logo', 'Фирменный рюкзак с логотипом компании'],
  'Your Choice': ['Pick any of the prizes still on the wheel yourself', 'Возможность самостоятельно выбрать любой из доступных призов колеса'],
};
// line icons in one style (24 px grid, 1.6 px gold stroke)
const ICO = {
  'Early Finish': '<path d="M12 10V2"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m16 6-4 4-4-4"/><path d="M16 18a4 4 0 0 0-8 0"/>',
  'Slow Start': '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/>',
  'Mentor of Your Choice': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  'Coffee & Dessert': '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M6 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
  'Pizza Day': '<path d="M15 11h.01"/><path d="M11 15h.01"/><path d="M16 16h.01"/><path d="m2 16 20 6-6-20A20 20 0 0 0 2 16"/><path d="M5.71 17.11a17.04 17.04 0 0 1 11.4-11.4"/>',
  'Christmas Drink': '<path d="M8 22h8"/><path d="M7 10h10"/><path d="M12 15v7"/><path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"/>',
  'Cinema for Two': '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 11v2"/><path d="M13 17v2"/>',
  'Shopping Voucher': '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  'Netflix Pass': '<rect width="20" height="15" x="2" y="7" rx="2"/><path d="m17 2-5 5-5-5"/><path d="m10 11.5 4 2.5-4 2.5Z"/>',
  'Retenza Backpack': '<path d="M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/><path d="M8 10h8"/><path d="M8 18h8"/><path d="M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>',
  'Your Choice': '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICO[name] || ICO.gift}</svg>`;
const desc = p => (LI && DESC[p.name] ? DESC[p.name][LI - 1] : p.desc);
const ERR = { 'Колесо зараз закрите': 1, 'Увійдіть через Zoho': 1, 'Ви вже крутили колесо': 1, 'Усі призи вже розіграно': 1, 'Цей приз уже забрали, оберіть інший': 1, 'Колесо лише для учасників розіграшу': 1 };
const ERR_T = { 'Колесо зараз закрите': ['The wheel is closed', 'Колесо сейчас закрыто'], 'Увійдіть через Zoho': ['Sign in with Zoho', 'Войдите через Zoho'], 'Ви вже крутили колесо': ['You have already spun the wheel', 'Вы уже крутили колесо'], 'Усі призи вже розіграно': ['All prizes have been won', 'Все призы уже разыграны'], 'Цей приз уже забрали, оберіть інший': ['Someone has just taken this prize, pick another one', 'Этот приз уже забрали, выберите другой'], 'Колесо лише для учасників розіграшу': ['The wheel is only for the participants', 'Колесо только для участников'] };
const trErr = m => (LI && ERR[m] ? ERR_T[m][LI - 1] : m);
const langBar = () => `<div class="langs">${[['uk', 'УКР'], ['en', 'EN'], ['ru', 'РУС']].map(([k, t]) => `<button type="button" data-lang="${k}" class="${k === lang ? 'on' : ''}">${t}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (!b || b.dataset.lang === lang) return; try { localStorage.setItem('uiLang', b.dataset.lang); } catch (x) {} location.reload(); });
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLORS = ['#6d28d9', '#1d4ed8', '#be185d', '#047857', '#b45309', '#0e7490', '#9f1239', '#4338ca', '#15803d', '#a16207', '#7e22ce', '#0f766e'];
const colorOf = id => COLORS[(parseInt(String(id).replace(/\D/g, ''), 10) || 0) % COLORS.length];
const initials = n => String(n).split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
let st = null, rot = 0, spinning = false, cv = null;

async function api(method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(trErr(d.error || 'Помилка, спробуйте ще раз'));
  return d;
}

// three calm tones in turn (navy, purple, gold); the last slice never repeats the first one's tone
const TONES = [{ a: '#3b1f78', b: '#1d0f42', t: '#f5f3ff' }, { a: '#f3c552', b: '#c98f17', t: '#2a1a00' }], NONE = { a: '#151a38', b: '#0a0d20', t: 'rgba(247,215,122,.7)' };
// a prize and a "next time" slice take turns
const NAVY = { a: '#1b2350', b: '#0d1230', t: '#f5f3ff' }; // the last of an odd number of slices, so two of a tone never touch
const slicesOf = prizes => (st && st.fair ? prizes.flatMap(p => [p, { id: 'none', none: true }]) : prizes);
function drawWheel(prizes) {
  if (!cv) return;
  const S = cv.width, R = S / 2, g = cv.getContext('2d'), n = prizes.length;
  g.clearRect(0, 0, S, S);
  g.save(); g.translate(R, R);
  // metallic rim
  const rim = g.createLinearGradient(-R, -R, R, R);
  rim.addColorStop(0, '#fde68a'); rim.addColorStop(.35, '#c9932a'); rim.addColorStop(.6, '#f7d77a'); rim.addColorStop(1, '#9a6b14');
  g.beginPath(); g.arc(0, 0, R - 4, 0, Math.PI * 2); g.fillStyle = rim; g.fill();
  g.beginPath(); g.arc(0, 0, R - 30, 0, Math.PI * 2); g.fillStyle = '#07080f'; g.fill();
  const r = R - 36;
  if (!n) { g.fillStyle = '#94a3b8'; g.font = '600 34px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(T('empty'), 0, 10); g.restore(); return; }
  g.save(); g.rotate(rot);
  const seg = Math.PI * 2 / n;
  prizes.forEach((p, i) => {
    const a0 = -Math.PI / 2 + i * seg, a1 = a0 + seg, tn = p.none ? NONE : st && st.fair ? TONES[(i >> 1) % 2] : n % 2 && n > 1 && i === n - 1 ? NAVY : TONES[i % 2];
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a0, a1); g.closePath();
    const gr = g.createRadialGradient(0, 0, r * .2, 0, 0, r); gr.addColorStop(0, tn.b); gr.addColorStop(1, tn.a);
    g.fillStyle = gr; g.fill();
    // labels on the left half are turned over so nothing reads upside down
    const mid = a0 + seg / 2, flip = Math.cos(mid + rot) < 0;
    g.save(); g.rotate(mid + (flip ? Math.PI : 0)); g.fillStyle = tn.t; g.textAlign = flip ? 'left' : 'right'; g.textBaseline = 'middle';
    let fs = p.none ? 22 : 30; const F = s => `${p.none ? 700 : 800} ${s}px Montserrat, "Helvetica Neue", Arial, sans-serif`; g.font = F(fs);
    const label = p.none ? '' + T('noneSlice').toUpperCase() : p.name.toUpperCase(), maxW = r * .6;
    while (g.measureText(label).width > maxW && fs > 16) g.font = F(--fs);
    g.letterSpacing = '1px';
    g.fillText(label, flip ? -(r - 34) : r - 34, 0); g.restore();
  });
  // thin gold dividers
  g.strokeStyle = 'rgba(247,215,122,.75)'; g.lineWidth = 3;
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * seg; g.beginPath(); g.moveTo(Math.cos(a) * r * .2, Math.sin(a) * r * .2); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
  // pegs on the rim, one per divider
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * seg, x = Math.cos(a) * (R - 17), y = Math.sin(a) * (R - 17);
    const pg = g.createRadialGradient(x - 3, y - 3, 1, x, y, 10); pg.addColorStop(0, '#fff'); pg.addColorStop(1, '#d4a73a');
    g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fillStyle = pg; g.fill(); }
  g.restore();
  // inner shade for depth
  const sh = g.createRadialGradient(0, 0, r * .75, 0, 0, r); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.35)');
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = sh; g.fill();
  g.restore();
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c + (k < 0 ? c * k : (255 - c) * k))));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map(x => x.toString(16).padStart(2, '0')).join('');
}

function avatar(me) {
  return me.photo ? `<img src="${esc(me.photo)}" alt="">` : `<span class="ini">${esc(initials(me.name))}</span>`;
}

function render() {
  const err = new URLSearchParams(location.search).get('err');
  const s = st;
  let action;
  if (!s.active) action = `<p class="note">${T('closed')}</p>`;
  else if (!s.auth) action = `<p class="note">${T('noZoho')}</p>`;
  else if (!s.me) action = `<a class="spinBtn" href="/api/vote/zoho/login?next=wheel" style="text-align:center;text-decoration:none">${T('signIn')}</a><p class="note">${T('signNote')}</p>`;
  else if (s.mine && s.mine.pending) action = `<button class="spinBtn" id="pick">${T('pickBtn')}</button><p class="note">${T('pickNote')}</p>`;
  else if (s.mine && s.mine.none) action = `<p class="note">${T('noneMine')}</p>`;
  else if (s.mine) action = `<p class="note">${T('yours')}: <b>${esc(s.mine.prize)}</b>. ${T('contact')}</p>`;
  else if (!s.allowed) action = `<p class="note">${T('notIn')}</p>`;
  else if (!s.prizes.length) action = `<p class="note">${T('allGone')}</p>`;
  else action = `<button class="spinBtn" id="spin">${T('spin')}</button>`;
  if (s.fair && s.active && s.prizes.length && s.odds && s.odds.people) action += `<p class="odds">${T('odds', { p: s.odds.prizes, n: s.odds.people })}</p>`;
  const open = new Set(s.prizes.map(p => p.id));
  // the prizes stand at both sides of the wheel (below it on a narrow screen)
  const cards = s.all.concat(s.prizes.filter(p => p.choice)).map(p => { const on = open.has(p.id), w = p.winners && p.winners.length;
    return `<div class="prz${on ? '' : ' gone'}"><span class="ic">${icon(p.name)}</span><div class="tx"><b>${esc(p.name)}${p.left > 1 ? ` <span class="cnt">×${p.left}</span>` : ''}</b><small>${esc(desc(p))}</small>${w ? `<em class="who">${esc(p.winners.join(', '))}</em>` : ''}</div></div>`; });
  const half = Math.ceil(cards.length / 2);
  $('app').innerHTML = `<div class="topR">${s.me ? `<span class="me">${avatar(s.me)}<span>${esc(s.me.name)}</span></span>` : ''}${langBar()}</div>
    <div class="head"><div class="eyebrow"><i></i>${T('eyebrow')}<i></i></div><h1>${T('title')}</h1>
      <p class="sub">${T('sub')}</p></div>
    ${err ? `<p class="err">${esc(err)}</p>` : ''}
    <div class="stage">
      <div class="col left">${cards.slice(0, half).join('')}</div>
      <div class="wheelBox">
        <div class="wheelWrap"><svg class="pointer" viewBox="0 0 60 64"><defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b07a12"/><stop offset=".5" stop-color="#ffe9a3"/><stop offset="1" stop-color="#b07a12"/></linearGradient></defs><path d="M6 6 Q6 2 10 2 H50 Q54 2 54 6 L32.5 60 Q30 64 27.5 60 Z" fill="url(#pg)" stroke="#6b4a08" stroke-width="1.5" stroke-linejoin="round"/></svg>
          <canvas id="wheel" width="1200" height="1200"></canvas><div class="hubC"><img src="logo.png" alt=""></div></div>
        <div class="action">${action}</div>
      </div>
      <div class="col right">${cards.slice(half).join('')}</div>
    </div>
`;
  cv = $('wheel'); drawWheel(slicesOf(s.prizes));
  if ($('spin')) $('spin').onclick = spin;
  if ($('pick')) $('pick').onclick = showChoice;
}

async function load() {
  try { st = await api('GET', '/api/wheel'); } catch (e) { $('app').innerHTML = `<p class="err" style="margin-top:80px">${esc(e.message)}</p>`; return; }
  if (!spinning) render();
}

async function spin() {
  if (spinning) return;
  const btn = $('spin'); btn.disabled = true; btn.textContent = T('spinning');
  let r;
  try { r = await api('POST', '/api/wheel/spin'); } catch (e) { btn.disabled = false; btn.textContent = T('spin'); alert(e.message); return load(); }
  spinning = true;
  // the wheel shows exactly the prizes the server chose from, then turns to the won slice
  st.prizes = r.prizes;
  const prizes = slicesOf(r.prizes), n = prizes.length, seg = Math.PI * 2 / n;
  const nones = prizes.map((p, k) => (p.none ? k : -1)).filter(k => k >= 0);
  const i = r.none ? nones[Math.floor(Math.random() * nones.length)] : prizes.findIndex(p => p.id === r.prizeId);
  const jitter = (Math.random() - .5) * seg * .7;
  const want = -((i + .5) * seg + jitter);
  const norm = a => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const from = rot, to = from + Math.PI * 2 * 10 + norm(want - from);
  const DUR = 11000, t0 = performance.now(); // a long spin that slows down gently
  await new Promise(done => {
    const step = now => {
      const k = Math.min(1, (now - t0) / DUR), e = 1 - Math.pow(1 - k, 3.2);
      rot = from + (to - from) * e; drawWheel(prizes);
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });
  rot = norm(rot);
  const pr = prizes[i];
  if (r.none) { spinning = false; return showNone(); }
  confetti();
  if (r.pending) { spinning = false; await load(); showChoice(true); return; }
  showWin(pr.name, desc(pr));
  spinning = false;
}

function showWin(name, text) {
  $('win').innerHTML = `<div class="eyebrow"><i></i>${T('congrats')}<i></i></div><h2>${esc(name)}</h2><p>${esc(text || '')}</p>
    <p style="font-size:13px;color:#94a3b8">${T('handOver')}</p><button class="spinBtn" id="ok" style="min-width:160px">${T('great')}</button>`;
  $('modal').hidden = false; $('ok').onclick = () => { $('modal').hidden = true; load(); };
}

function showNone() {
  $('win').innerHTML = `<h2>${T('noneTitle')}</h2><p>${T('noneText')}</p><button class="spinBtn" id="ok" style="min-width:160px">${T('ok')}</button>`;
  $('modal').hidden = false; $('ok').onclick = () => { $('modal').hidden = true; load(); };
}

function showChoice(fresh) {
  const left = st.all.filter(p => p.left > 0);
  $('win').innerHTML = `<div class="eyebrow"><i></i>${fresh ? T('youGot') : T('yourChoice')}<i></i></div><h2>Your Choice</h2><p>${T('pickAny')}</p>
    <div class="choices">${left.map(p => `<button data-id="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(desc(p))}</small></button>`).join('') || `<p class="note">${T('noneLeft')}</p>`}</div>
    <button class="btn-ghost small" id="later">${T('later')}</button>`;
  $('modal').hidden = false;
  $('later').onclick = () => { $('modal').hidden = true; load(); };
  $('win').querySelectorAll('[data-id]').forEach(b => (b.onclick = async () => {
    const p = left.find(x => x.id === b.dataset.id);
    if (!confirm(T('confirm', { p: p.name }))) return;
    try { await api('POST', '/api/wheel/choose', { prizeId: p.id }); showWin(p.name, desc(p)); confetti(); }
    catch (e) { alert(e.message); await load(); showChoice(); }
  }));
}

function confetti() {
  const c = $('confetti'), g = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const bits = Array.from({ length: 160 }, () => ({ x: innerWidth / 2, y: innerHeight / 2.4, vx: (Math.random() - .5) * 16, vy: -Math.random() * 15 - 4, s: 5 + Math.random() * 6, c: ['#fbbf24', '#f472b6', '#60a5fa', '#34d399', '#fff'][Math.floor(Math.random() * 5)], r: Math.random() * 6 }));
  const t0 = performance.now();
  const step = now => {
    g.clearRect(0, 0, c.width, c.height);
    for (const b of bits) { b.vy += .45; b.x += b.vx; b.y += b.vy; b.r += .15; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore(); }
    if (now - t0 < 3000) requestAnimationFrame(step); else g.clearRect(0, 0, c.width, c.height);
  };
  requestAnimationFrame(step);
}

load();
// others spin too: the wheel follows what is left
setInterval(() => { if (!spinning && $('modal').hidden) load(); }, 15000);
