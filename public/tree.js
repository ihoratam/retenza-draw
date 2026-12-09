// Christmas Tree RP: a shared tree with ornament slots, garlands of wishes and a board of thanks.
// The data lives on the server (/api/tree), so everybody sees the same tree.
(function () {
  const CFG = window.TREE_CFG;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TW = 710, TH = 690; // the tree picture
  const STARTER = { id: 'starter', text: 'Щасливого Різдва!', color: 'cream', name: '', starter: true, can: false }; // the welcome card, not counted
  let data = { active: false, admin: false, orn: [], slots: [], wish: [], thanks: [] };
  let picked = null, gPage = null, bPage = null, lastNew = null, busy = false, moving = null;
  let owner = '';
  try { owner = localStorage.getItem('treeOwner') || ''; if (!owner) { owner = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^a-z0-9]/gi, '').slice(0, 32); localStorage.setItem('treeOwner', owner); } } catch (e) { owner = 'anon' + Math.random().toString(36).slice(2); }
  const adminCode = () => { try { return sessionStorage.getItem('qadmin') || ''; } catch (e) { return ''; } };

  // ---------- pictures ----------
  const IMG = { 'rp-gold': 'o-rp-gold', star: 'o-star', navy: 'o-navy', bow: 'o-bow-red', snow: 'o-snow-white', green: 'o-green', red: 'o-red', 'navy-stripe': 'o-navy-stripe', gift: 'o-gift', 'rp-purple': 'o-rp-purple', bauble: 'o-red' };
  const SVG = {
    bell: '<svg viewBox="0 0 48 56"><circle cx="24" cy="6" r="3.5" fill="none" stroke="#c98f1a" stroke-width="2"/><path d="M24 8c-10 0-14 9-14 20 0 8-3 11-6 14h40c-3-3-6-6-6-14 0-11-4-20-14-20z" fill="url(#gGold2)" stroke="#9a6a10" stroke-width="1"/><ellipse cx="24" cy="42" rx="20" ry="4.5" fill="url(#gGold2)" stroke="#9a6a10"/><circle cx="24" cy="48" r="4.5" fill="url(#gGold2)" stroke="#9a6a10"/><path d="M16 18c-3 5-4 10-4 16" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M20 12 24 16 28 12 26 20 22 20Z" fill="#d82c3c"/></svg>',
    candy: '<svg viewBox="0 0 48 56"><path d="M34 52V20a11 11 0 0 0-22 0v5" fill="none" stroke="#7f1d1d" stroke-width="11" stroke-linecap="round"/><path d="M34 52V20a11 11 0 0 0-22 0v5" fill="none" stroke="#e11d2e" stroke-width="8.5" stroke-linecap="round"/><path d="M34 50V20a11 11 0 0 0-22 0v5" fill="none" stroke="#fff" stroke-width="8.5" stroke-dasharray="5 7"/><path d="M31 48V20a8 8 0 0 0-14-5" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/></svg>',
    tree: '<svg viewBox="0 0 48 56"><rect x="21" y="46" width="6" height="8" fill="#7a4a22"/><polygon points="24,4 12,22 36,22" fill="url(#gGreenT)"/><polygon points="24,14 8,36 40,36" fill="url(#gGreenT)"/><polygon points="24,26 4,50 44,50" fill="url(#gGreenT)"/><polygon points="24,0 26,5 31,5 27,8 29,13 24,10 19,13 21,8 17,5 22,5" fill="#ffd86a"/><circle cx="18" cy="30" r="2.4" fill="#e11d2e"/><circle cx="30" cy="38" r="2.4" fill="#ffd86a"/><circle cx="16" cy="44" r="2.4" fill="#7dd3fc"/><circle cx="31" cy="46" r="2.2" fill="#e11d2e"/></svg>',
    ginger: '<svg viewBox="0 0 48 56"><g stroke="url(#gBrown)" stroke-width="8.5" stroke-linecap="round"><path d="M10 27 38 27"/><path d="M18 40 16 51"/><path d="M30 40 32 51"/></g><rect x="14" y="20" width="20" height="22" rx="8" fill="url(#gBrown)"/><circle cx="24" cy="12" r="9.5" fill="url(#gBrown)"/><g stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none"><path d="M7 30 11 30M37 30 41 30M15 50 19 51M29 51 33 50"/><path d="M19.5 14.5q4.5 4 9 0"/></g><circle cx="20.5" cy="10" r="1.4" fill="#3b2412"/><circle cx="27.5" cy="10" r="1.4" fill="#3b2412"/><circle cx="24" cy="28" r="2.4" fill="#e11d2e"/><circle cx="24" cy="35" r="2.4" fill="#16a34a"/></svg>'
  };
  const ART = t => (SVG[t] || `<img src="img/${IMG[t] || 'o-red'}.png" alt="" draggable="false">`);

  const STAR = '<svg class="starSvg" viewBox="0 0 100 100"><defs><radialGradient id="sg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".75"/><stop offset=".4" stop-color="#ffc857" stop-opacity=".3"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient><radialGradient id="sh" cx=".35" cy=".3" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="52" r="50" fill="url(#sg)" class="sGlow"/><g stroke="#b97a12" stroke-width=".6" stroke-linejoin="round"><polygon points="50,52 50.0,6.0 38.8,36.6" fill="#fff4b8"/><polygon points="50,52 50.0,6.0 61.2,36.6" fill="#e9a820"/><polygon points="50,52 93.7,37.8 61.2,36.6" fill="#ffe888"/><polygon points="50,52 93.7,37.8 68.1,57.9" fill="#d9941a"/><polygon points="50,52 77.0,89.2 68.1,57.9" fill="#fcd45a"/><polygon points="50,52 77.0,89.2 50.0,71.0" fill="#c98516"/><polygon points="50,52 23.0,89.2 50.0,71.0" fill="#f2b932"/><polygon points="50,52 23.0,89.2 31.9,57.9" fill="#d99a1c"/><polygon points="50,52 6.3,37.8 31.9,57.9" fill="#ffe27a"/><polygon points="50,52 6.3,37.8 38.8,36.6" fill="#f0b52a"/></g><polygon points="50.0,6.0 61.2,36.6 93.7,37.8 68.1,57.9 77.0,89.2 50.0,71.0 23.0,89.2 31.9,57.9 6.3,37.8 38.8,36.6" fill="none" stroke="#a8690c" stroke-width="1.1" stroke-linejoin="round"/><ellipse cx="42" cy="34" rx="9" ry="6" fill="url(#sh)" transform="rotate(-30 42 34)"/><circle cx="50" cy="52" r="3.5" fill="#fff6c2" opacity=".7"/><g class="sTw" fill="#fff"><path d="M82 18 83.6 22.4 88 24 83.6 25.6 82 30 80.4 25.6 76 24 80.4 22.4Z"/><path d="M16 30 17 33 20 34 17 35 16 38 15 35 12 34 15 33Z"/></g></svg>';

  // ---------- helpers ----------
  const ornSize = n => Math.max(0.026, 0.095 - 0.0005 * n); // same rule as on the server
  const scaleFor = n => (0.9 + 0.1 * (1 - Math.exp(-n / 20))).toFixed(3); // grows fast at first, then slower; never above the full picture
  const total = () => data.orn.length + data.wish.length + data.thanks.length;
  const fs = (t, a) => { const n = t.length; return n <= 14 ? a[0] : n <= 24 ? a[1] : n <= 40 ? a[2] : n <= 70 ? a[3] : a[4]; };
  const narrow = () => matchMedia('(max-width: 900px)').matches;
  const toast = m => { const e = document.createElement('div'); e.className = 'toast'; e.textContent = m; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); };
  async function api(method, path, body) {
    const h = { 'Content-Type': 'application/json', 'x-owner': owner }; if (adminCode()) h['x-admin-code'] = adminCode();
    const r = await fetch('/api/tree' + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(T(j.error || 'Something went wrong')); e.state = j; throw e; }
    return j;
  }
  const adopt = d => { data = { active: true, admin: !!d.admin, orn: d.orn, slots: d.slots, wish: d.wish, thanks: d.thanks }; };

  // ---------- modal windows (Esc, the cross and the backdrop close them) ----------
  let closeTop = null;
  function modal(html, wide) {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="dlg${wide ? ' wide' : ''}" role="dialog" aria-modal="true"><button type="button" class="x" aria-label="${esc(T('Close'))}">✕</button>${html}</div>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); if (closeTop === close) closeTop = null; };
    m.querySelector('.x').onclick = close; m.addEventListener('mousedown', e => { if (e.target === m) close(); });
    closeTop = close; return { m, close };
  }
  function confirmBox(text, yes, action) {
    const { m, close } = modal(`<p style="margin-top:6px;color:#fff;font-size:16px">${esc(text)}</p><div class="row"><button type="button" class="btn-ghost" id="cNo">${esc(T('Cancel'))}</button><button type="button" class="btn-danger" id="cYes">${esc(yes)}</button></div>`);
    m.querySelector('#cNo').onclick = close;
    m.querySelector('#cYes').onclick = async () => { m.querySelector('#cYes').disabled = true; await action(); close(); };
  }
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (closeTop) closeTop(); else if (moving) stopMove(); else if (document.querySelector('.colC.full')) toggleFull(false);
  });

  // ---------- cards ----------
  const wishCard = (w, extra = '') => `<div class="wcard c-${esc(w.color || 'cream')} ${extra}" tabindex="0" role="button" data-id="${esc(w.id || '')}" data-k="wish"><i class="pin"></i><span style="font-size:${fs(w.text, [20, 17, 14, 12, 11])}px">${esc(w.text)}</span>${w.name ? `<small>${esc(w.name)}</small>` : ''}</div>`;
  const thanksCard = (t, extra = '') => `<div class="tCard c-${esc(t.color || 'cream')} ${extra}" tabindex="0" role="button" data-id="${esc(t.id || '')}" data-k="thanks"><span class="magnet">${ART(t.magnet || 'star')}</span><div class="rcp" style="font-size:${fs(t.to, [18, 16, 15, 14, 13])}px">${esc(t.to)}</div><div class="tx" style="font-size:${fs(t.text, [16, 15, 14, 13, 12])}px">${esc(t.text)}</div>${t.name ? `<small>${esc(t.name)}</small>` : ''}</div>`;
  function openCard(kind, id) {
    const it = id === 'starter' ? STARTER : data[kind].find(x => x.id === id); if (!it) return;
    const { m, close } = modal(`<div class="pv" style="padding:24px 0 8px">${kind === 'wish' ? wishCard(it) : thanksCard(it)}</div>${it.can ? `<div class="row"><button type="button" class="btn-ghost" id="cEdit">${esc(T('Edit'))}</button><button type="button" class="btn-danger" id="cDel">${esc(T('Delete'))}</button></div>` : ''}`);
    m.querySelectorAll('.wcard,.tCard').forEach(c => { c.style.maxWidth = '340px'; c.style.width = '100%'; c.style.height = 'auto'; c.style.minHeight = '170px'; c.querySelectorAll('span:not(.magnet),.tx').forEach(s => { s.style.fontSize = '20px'; s.style.maxHeight = 'none'; }); c.querySelectorAll('.rcp').forEach(s => (s.style.fontSize = '22px')); });
    if (it.can) {
      m.querySelector('#cEdit').onclick = () => { close(); form(kind, it); };
      m.querySelector('#cDel').onclick = () => { close(); confirmBox(T('Delete this? It cannot be undone.'), T('Yes, delete'), async () => { try { adopt(await api('DELETE', `/${kind}/${id}`)); repaint(); toast(T('Deleted')); } catch (e) { toast(e.message); } }); };
    }
  }

  // ---------- garlands: five wishes on each, a new garland starts after that ----------
  function garlands() {
    const per = CFG.WISHES_PER_GARLAND, list = [STARTER, ...data.wish], out = [];
    for (let i = 0; i < list.length; i += per) out.push(list.slice(i, i + per));
    if (out[out.length - 1].length >= per) out.push([]);
    return out;
  }
  const SAG = (i, n) => { const t = (i + .5) / n; return ((1 - t) * (1 - t) * 6 + 2 * t * (1 - t) * 44 + t * t * 6) * 0.62; };
  function swag(cards, cols, addSlot) {
    const items = cards.map((c, i) => ({ c, i })); if (addSlot) items.push({ add: true, i: cards.length });
    let lights = ''; const cl = ['#ffd77a', '#ffb347', '#fff2b8', '#ffc766'];
    for (let k = 0; k <= 12; k++) { const t = k / 12; lights += `<circle cx="${(300 * t).toFixed(1)}" cy="${((1 - t) * (1 - t) * 6 + 2 * t * (1 - t) * 44 + t * t * 6 + 3).toFixed(1)}" r="2.8" fill="${cl[k % 4]}" style="animation-delay:${(k * .2).toFixed(1)}s"/>`; }
    return `<div class="swag${cols === 2 ? ' two' : ''}"><svg class="cord" viewBox="0 0 300 46" preserveAspectRatio="none"><path d="M0 6Q150 44 300 6" fill="none" stroke="#8a6a3a" stroke-width="1.6"/><g class="lg">${lights}</g></svg>` +
      items.map(({ c, add, i }) => `<div class="slotW" style="padding-top:${(SAG(i, cols) + 4).toFixed(0)}px">${add ? `<button type="button" class="addCard" data-add="wish"><b>+</b>${esc(T('Add a wish'))}</button>` : `<div class="hang${c.id === lastNew ? ' drop' : ''}" style="transform:rotate(${[-2.2, 1.6, -1.2][i % 3]}deg)">${wishCard(c)}</div>`}</div>`).join('') + '</div>';
  }
  function garlandHtml(cards, withAdd) {
    const a = cards.slice(0, 3), b = cards.slice(3), addPos = withAdd ? cards.length : -1;
    return `<div class="garland">${swag(a, 3, addPos >= 0 && addPos < 3)}${(b.length || addPos >= 3) ? swag(b, 2, addPos >= 3) : ''}</div>`;
  }
  // garlands are grouped into pages that fit the space: two short garlands or one full garland
  function gPages(all) {
    const pages = []; let cur = [], h = 0;
    all.forEach((g, i) => {
      const slots = g.length + (i === all.length - 1 && g.length < CFG.WISHES_PER_GARLAND ? 1 : 0), sw = slots > 3 ? 2 : 1;
      if (cur.length && h + sw > 2) { pages.push(cur); cur = []; h = 0; }
      cur.push(i); h += sw;
    });
    if (cur.length) pages.push(cur);
    return pages;
  }
  function paintGarlands() {
    const all = garlands(), pages = gPages(all);
    if (gPage == null || gPage >= pages.length) gPage = pages.length - 1; // opens on the newest garlands
    $('gList').innerHTML = pages[gPage].map(i => garlandHtml(all[i], i === all.length - 1)).join('');
    $('gPrev').disabled = gPage <= 0; $('gNext').disabled = gPage >= pages.length - 1;
    $('gPg').textContent = pages.length > 1 ? `${gPage + 1} / ${pages.length}` : '';
    $('gCount').textContent = T('{n} wishes', { n: data.wish.length });
  }

  // ---------- board of thanks: four cards on a page ----------
  const PER_BOARD = 4;
  function paintBoard() {
    const list = data.thanks.slice().reverse(), pages = Math.max(1, Math.ceil(list.length / PER_BOARD));
    if (bPage == null || bPage >= pages) bPage = 0; // newest first
    $('tNotes').innerHTML = list.length ? list.slice(bPage * PER_BOARD, bPage * PER_BOARD + PER_BOARD).map((t, i) => thanksCard(t, `rot${i % 4}${t.id === lastNew ? ' drop' : ''}`)).join('') : `<p class="empty">${esc(T('The board is empty. Leave the first thanks!'))}</p>`;
    $('bPrev').disabled = bPage <= 0; $('bNext').disabled = bPage >= pages - 1;
    $('bPg').textContent = pages > 1 ? `${bPage + 1} / ${pages}` : '';
  }

  // ---------- the tree ----------
  function paintTree(animateIds) {
    const n = data.orn.length, size = ornSize(n) * 100;
    $('tree').style.transform = `scale(${scaleFor(total())})`;
    const layer = $('ornLayer'), have = new Map([...layer.children].map(e => [e.dataset.id, e]));
    data.orn.forEach(o => {
      let d = have.get(o.id);
      if (!d) { d = document.createElement('button'); d.type = 'button'; d.dataset.id = o.id; d.innerHTML = ART(o.type); layer.appendChild(d); }
      d.className = 'o' + (o.can ? ' can' : '') + (animateIds && animateIds.has(o.id) ? ' new' : '');
      d.style.left = o.x * 100 + '%'; d.style.top = o.y * 100 + '%'; d.style.width = size + '%'; have.delete(o.id);
      d.tabIndex = o.can ? 0 : -1; if (o.can) d.setAttribute('aria-label', T('Ornament')); 
    });
    have.forEach(e => e.remove());
    const sl = $('slotLayer'), ids = new Set(data.slots.map(s => s.id));
    [...sl.children].forEach(e => { if (!ids.has(e.dataset.id)) e.remove(); });
    data.slots.forEach((s, i) => {
      let b = [...sl.children].find(e => e.dataset.id === s.id);
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'slot'; b.dataset.id = s.id; b.textContent = '+'; sl.appendChild(b); }
      b.style.left = s.x * 100 + '%'; b.style.top = s.y * 100 + '%'; b.style.width = size + '%'; b.setAttribute('aria-label', T('Ornament') + ' ' + (i + 1));
    });
    $('cnt').textContent = T('{n} new ornaments · every contribution matters', { n });
    $('treeBox').classList.toggle('armed', !!picked || !!moving);
    $('admBtn').hidden = !data.admin;
  }
  const repaint = () => { paintTree(); paintGarlands(); paintBoard(); };
  function snowFall() {
    const fx = $('snowFx'); fx.innerHTML = '';
    for (let i = 0; i < 34; i++) { const s = document.createElement('i'); s.style.left = (22 + Math.random() * 56) + '%'; s.style.top = (14 + Math.random() * 56) + '%'; s.style.setProperty('--dx', (Math.random() * 40 - 20) + 'px'); s.style.setProperty('--dy', (60 + Math.random() * 90) + 'px'); s.style.animationDelay = Math.random() * .5 + 's'; s.style.width = s.style.height = (3 + Math.random() * 5) + 'px'; fx.appendChild(s); }
    setTimeout(() => (fx.innerHTML = ''), 2600);
  }
  // hang a NEW ornament: it swings into place, the tree shakes, snow falls, the tree grows, a new free spot appears
  async function place(slotId, type) {
    if (busy) return; if (!type) return toast(T('Pick an ornament first'));
    busy = true;
    try {
      const before = new Set(data.orn.map(o => o.id));
      adopt(await api('POST', '/orn', { type, slotId }));
      paintTree(new Set(data.orn.filter(o => !before.has(o.id)).map(o => o.id)));
      const sh = $('shake'); sh.classList.remove('go'); void sh.offsetWidth; sh.classList.add('go');
      snowFall();
    } catch (e) { if (e.state && e.state.slots) { adopt(e.state); paintTree(); } toast(e.message); }
    busy = false;
  }
  // move one of your own ornaments: no growth, no counter change; Esc cancels
  function startMove(id) { moving = id; picked = null; document.querySelectorAll('.pal').forEach(q => q.classList.remove('sel')); const bar = document.createElement('div'); bar.className = 'moveBar'; bar.id = 'moveBar'; bar.innerHTML = `${esc(T('Pick a new spot for the ornament'))} <button type="button" class="mini" id="mvNo">${esc(T('Cancel'))}</button>`; $('colC').appendChild(bar); $('mvNo').onclick = stopMove; paintTree(); }
  function stopMove() { moving = null; const b = $('moveBar'); if (b) b.remove(); paintTree(); }
  async function doMove(slotId) {
    if (busy) return; busy = true; const id = moving;
    try { adopt(await api('POST', `/orn/${id}/move`, { slotId })); stopMove(); toast(T('Ornament moved')); }
    catch (e) { if (e.state && e.state.slots) { adopt(e.state); } stopMove(); toast(e.message); }
    busy = false;
  }
  function ornMenu(id) {
    const { m, close } = modal(`<h3>${esc(T('Ornament'))}</h3><div class="row" style="justify-content:stretch;flex-direction:column"><button type="button" class="btn-primary" id="oMv">${esc(T('Move ornament'))}</button><button type="button" class="btn-danger" id="oRm">${esc(T('Remove ornament'))}</button></div>`);
    m.querySelector('#oMv').onclick = () => { close(); startMove(id); };
    m.querySelector('#oRm').onclick = () => { close(); confirmBox(T('Delete this? It cannot be undone.'), T('Remove ornament'), async () => { try { adopt(await api('DELETE', `/orn/${id}`)); repaint(); toast(T('Ornament removed')); } catch (e) { toast(e.message); } }); };
  }
  function toggleFull(on) { $('colC').classList.toggle('full', on); fit(); }
  function fit() {
    const s = narrow() ? 1 : Math.min(innerWidth / 1648, innerHeight / 928);
    document.documentElement.style.setProperty('--s', s);
    const st = $('treeStage'), bx = $('treeBox'); if (!st || !bx) return;
    const w = st.clientWidth, h = st.clientHeight, k = narrow() ? w : Math.min(w * 1.26, (h + 44) * TW / TH);
    bx.style.width = k + 'px'; bx.style.height = k * TH / TW + 'px';
  }

  // ---------- forms (add and edit) ----------
  function swatches(cur) { return `<div class="swc" role="radiogroup" data-sw="color">${Object.entries(CFG.CARD_COLORS).map(([k, c]) => `<button type="button" role="radio" aria-checked="${k === cur}" aria-label="${k}" data-v="${k}" style="background:${c}"></button>`).join('')}</div>`; }
  function magnets(cur) { return `<div class="swc mg" role="radiogroup" data-sw="magnet">${CFG.MAGNETS.map(k => `<button type="button" role="radio" aria-checked="${k === cur}" aria-label="${k}" data-v="${k}">${ART(k)}</button>`).join('')}</div>`; }
  function form(kind, edit) {
    const thanks = kind === 'thanks', st = { color: edit ? edit.color : 'cream', magnet: edit ? edit.magnet : 'star' };
    const tpl = (uiLang === 'en' ? CFG.GRATITUDE_TEMPLATES.en : CFG.GRATITUDE_TEMPLATES.uk) || [];
    const title = edit ? T('Edit') : (thanks ? T('Add thanks') : T('Add a wish'));
    const { m, close } = modal(`<form novalidate><h3>${esc(title)}</h3>
      ${thanks ? `<label class="l" for="fTo">${esc(T('To'))} *</label><input class="input" id="fTo" maxlength="40" autocomplete="off">
      ${tpl.length ? `<div class="tabs"><button type="button" class="on" data-tab="tpl">${esc(T('Pick a ready thanks'))}</button><button type="button" data-tab="own">${esc(T('Write my own'))}</button></div>
      <div class="tpl" id="fTpl">${tpl.map(t => `<button type="button">${esc(t)}</button>`).join('')}</div>` : ''}` : ''}
      <label class="l" for="fText">${esc(thanks ? T('Thanks text') : T('Your wish'))} *</label>
      <textarea class="input" id="fText" maxlength="${thanks ? 200 : 120}"></textarea>
      <label class="l" for="fName">${esc(T('From (optional)'))}</label><input class="input" id="fName" maxlength="30" autocomplete="off">
      <label class="l">${esc(T('Card color'))}</label>${swatches(st.color)}
      ${thanks ? `<label class="l">${esc(T('Magnet'))}</label>${magnets(st.magnet)}` : ''}
      <label class="l">${esc(T('Preview'))}</label><div class="pv" id="fPv"></div><div class="err" id="fErr"></div>
      <div class="row"><button type="button" class="btn-ghost" id="fCancel">${esc(T('Cancel'))}</button><button class="btn-primary" id="fSend">${esc(edit ? T('Save') : title)}</button></div></form>`);
    const $$ = s => m.querySelector(s);
    if (edit) { $$('#fText').value = edit.text; $$('#fName').value = edit.name || ''; if (thanks) $$('#fTo').value = edit.to; }
    const pv = () => { const v = { text: $$('#fText').value.trim() || '…', name: $$('#fName').value.trim(), color: st.color, magnet: st.magnet, to: thanks ? ($$('#fTo').value.trim() || '…') : '' }; $$('#fPv').innerHTML = thanks ? thanksCard(v) : `<div class="swag" style="padding-top:12px;width:150px">${wishCard(v)}</div>`; };
    m.querySelectorAll('[data-sw] button').forEach(b => (b.onclick = () => { const g = b.parentNode; st[g.dataset.sw] = b.dataset.v; g.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === b)); pv(); }));
    m.querySelectorAll('#fTpl button').forEach(b => (b.onclick = () => { $$('#fText').value = b.textContent; pv(); $$('#fText').focus(); }));
    m.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => { m.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); $$('#fTpl').style.display = b.dataset.tab === 'tpl' ? '' : 'none'; if (b.dataset.tab === 'own') { $$('#fText').value = ''; pv(); $$('#fText').focus(); } }));
    m.addEventListener('input', pv); pv(); (thanks && !edit ? $$('#fTo') : $$('#fText')).focus();
    $$('#fCancel').onclick = close;
    $$('form').onsubmit = async e => {
      e.preventDefault(); if (busy) return;
      const text = $$('#fText').value.trim(), to = thanks ? $$('#fTo').value.trim() : 'x', err = $$('#fErr');
      if (!to || !text) { err.textContent = T('Fill in this field'); (!to ? $$('#fTo') : $$('#fText')).focus(); return; }
      busy = true; $$('#fSend').disabled = true; const label = $$('#fSend').textContent; $$('#fSend').textContent = T('Sending…');
      const body = thanks ? { to, text, name: $$('#fName').value.trim(), color: st.color, magnet: st.magnet } : { text, name: $$('#fName').value.trim(), color: st.color };
      try {
        const before = new Set(data[kind].map(x => x.id));
        adopt(edit ? await api('PUT', `/${kind}/${edit.id}`, body) : await api('POST', '/' + kind, body));
        if (!edit) { const nw = data[kind].find(x => !before.has(x.id)); lastNew = nw ? nw.id : null; if (thanks) bPage = 0; else gPage = null; }
        repaint(); close(); toast(T(edit ? 'Saved' : thanks ? 'Thanks added' : 'Wish added'));
      } catch (er) { err.textContent = er.message; $$('#fSend').disabled = false; $$('#fSend').textContent = label; }
      busy = false;
    };
  }
  function bigView(kind) {
    if (kind === 'wish') { const all = garlands(); modal(`<h3>${esc(T('All wishes'))}</h3><div class="bigGarlands">${all.map((g, i) => garlandHtml(g, i === all.length - 1)).join('')}</div>`, true); }
    else modal(`<h3>${esc(T('All thanks'))}</h3><div class="bigGrid">${data.thanks.slice().reverse().map((t, i) => thanksCard(t, 'rot' + (i % 4))).join('')}</div>`, true);
  }
  // discreet host tools (the host code is the one used in the Dashboard)
  function adminTools() {
    const { m, close } = modal(`<h3>${esc(T('Admin'))}</h3><div class="row" style="justify-content:stretch;flex-direction:column"><button type="button" class="btn-ghost" id="aTree">${esc(T('Restart the tree'))}</button><button type="button" class="btn-danger" id="aAll">${esc(T('Restart the activity'))}</button></div>`);
    const run = (path, text) => () => { close(); confirmBox(text, T('Yes, restart'), async () => { try { adopt(await api('POST', path)); gPage = bPage = null; repaint(); } catch (e) { toast(e.message); } }); };
    m.querySelector('#aTree').onclick = run('/reset-tree', T('Restart the tree? All ornaments will be removed, wishes and thanks stay.'));
    m.querySelector('#aAll').onclick = run('/reset-all', T('Restart the whole activity? Everything will be erased.'));
  }

  // ---------- page ----------
  function layout() {
    $('app').innerHTML = `<div class="stage" id="stage">
    <div class="tHead"><h1>Christmas Tree <span>RP</span></h1>
      <p>${esc(T('Decorate our shared tree, add a wish to the garland and leave thanks to colleagues on the holiday board'))} 💛</p></div>
    <div class="colL">
      <div class="gHead"><span class="lab">${esc(T('Garland of wishes'))}</span><span class="cnt2" id="gCount"></span><button type="button" class="addBtn" data-add="wish">+ ${esc(T('Add a wish'))}</button></div>
      <div class="gList" id="gList"></div>
      <div class="gNav"><button class="mini" id="gPrev" aria-label="${esc(T('Previous'))}">◀</button><span id="gPg"></span><button class="mini" id="gNext" aria-label="${esc(T('Next'))}">▶</button><button class="mini" id="gAll" title="${esc(T('Expand'))}">⤢</button></div>
      <div class="glass palPanel"><h3 style="margin:0;font-size:19px;color:#fff;font-weight:800">${esc(T('Tree ornaments'))}</h3><p class="subt">${esc(T('Drag an ornament onto the tree, or pick one and tap a free spot'))}</p>
        <div class="palette" id="palette">${CFG.ORNAMENTS.map((t, i) => `<button type="button" class="pal" data-t="${t}" aria-label="${esc(T('Ornament') + ' ' + (i + 1))}">${ART(t)}</button>`).join('')}</div>
        <div class="palNote">✦ ${esc(T('Every ornament helps the tree grow'))}</div></div>
    </div>
    <div class="colC" id="colC"><button class="mini fullBtn" id="fullBtn" title="${esc(T('Expand'))}">⤢</button>
      <div class="treeStage" id="treeStage"><div class="treeBox" id="treeBox"><div class="tree" id="tree"><div class="shake" id="shake">${STAR}<img class="treeImg" src="img/tree.png" alt="" draggable="false"><div id="ornLayer"></div><div id="slotLayer"></div></div><div class="snowFx" id="snowFx"></div></div><div class="baseSnow"></div></div></div>
      <div class="info"><b>${esc(T('The tree grows with our team'))} ✨</b><span id="cnt"></span></div></div>
    <div class="colR"><div class="board"><i class="leg" style="left:70px"></i><i class="leg" style="right:70px"></i>
      <div class="pHead"><h3>♡ ${esc(T('Board of thanks'))}</h3></div>
      <p class="subt">${esc(T('Leave warm words for colleagues'))} 💛</p>
      <div class="bGrid" id="tNotes"></div>
      <div class="bNav"><button class="mini" id="bPrev" aria-label="${esc(T('Previous'))}">◀</button><span id="bPg"></span><button class="mini" id="bNext" aria-label="${esc(T('Next'))}">▶</button><button class="mini" id="bAll" title="${esc(T('Expand'))}">⤢</button></div>
      <button class="addThanks" id="addThanks" data-add="thanks">+ ${esc(T('Add thanks'))}</button>
      <div class="tag">${esc(T('Small words. Big meaning.'))}</div></div></div>
    <button class="adminBtn" id="admBtn" hidden>${esc(T('Admin'))}</button></div>`;
    wire(); fit(); repaint();
    requestAnimationFrame(fit);
  }

  function wire() {
    const box = $('treeBox');
    const select = t => { picked = picked === t ? null : t; document.querySelectorAll('.pal').forEach(q => q.classList.toggle('sel', q.dataset.t === picked)); box.classList.toggle('armed', !!picked); };
    const nearSlot = (x, y) => { let best = null, bd = 60; document.querySelectorAll('.slot').forEach(s => { const r = s.getBoundingClientRect(), d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)); if (d < bd) { bd = d; best = s; } }); return best; };
    document.querySelectorAll('.pal').forEach(p => {
      p.addEventListener('pointerdown', e => {
        e.preventDefault(); if (moving) stopMove(); const t = p.dataset.t, sx = e.clientX, sy = e.clientY; let ghost = null, moved = false;
        box.classList.add('armed');
        const move = ev => {
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { moved = true; ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.innerHTML = ART(t); document.body.appendChild(ghost); }
          if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; const h = nearSlot(ev.clientX, ev.clientY); document.querySelectorAll('.slot').forEach(s => s.classList.toggle('hot', s === h)); }
        };
        const up = ev => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
          const h = moved && ev.type === 'pointerup' ? nearSlot(ev.clientX, ev.clientY) : null;
          document.querySelectorAll('.slot').forEach(s => s.classList.remove('hot')); if (ghost) ghost.remove();
          if (!picked) box.classList.remove('armed');
          if (moved) { if (h) place(h.dataset.id, t); } else select(t);
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
      p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(p.dataset.t); } });
    });
    $('slotLayer').addEventListener('click', e => { const s = e.target.closest('.slot'); if (!s) return; if (moving) doMove(s.dataset.id); else place(s.dataset.id, picked); });
    $('ornLayer').addEventListener('click', e => { const o = e.target.closest('.o.can'); if (o && !moving) ornMenu(o.dataset.id); });
    $('fullBtn').onclick = () => toggleFull(!$('colC').classList.contains('full'));
    $('gPrev').onclick = () => { gPage--; paintGarlands(); }; $('gNext').onclick = () => { gPage++; paintGarlands(); };
    $('bPrev').onclick = () => { bPage--; paintBoard(); }; $('bNext').onclick = () => { bPage++; paintBoard(); };
    $('gAll').onclick = () => bigView('wish'); $('bAll').onclick = () => bigView('thanks'); $('admBtn').onclick = adminTools;
    $('app').addEventListener('click', e => {
      const a = e.target.closest('[data-add]'); if (a) return form(a.dataset.add);
      const c = e.target.closest('.wcard,.tCard'); if (c && c.dataset.id) openCard(c.dataset.k, c.dataset.id);
    });
    $('app').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.wcard,.tCard')) { e.preventDefault(); e.target.click(); } });
    window.addEventListener('resize', () => fit());
  }

  async function load(first) {
    try {
      const h = { 'x-owner': owner }; if (adminCode()) h['x-admin-code'] = adminCode();
      const d = await (await fetch('/api/tree', { headers: h })).json();
      if (first) {
        adopt(d); data.active = d.active;
        if (!d.active) return ($('app').innerHTML = `<div class="closed"><h1 style="color:#fff">Christmas Tree RP</h1><p class="muted" style="margin-top:12px;font-size:15px">${esc(T('This page is closed right now. Ask the host to open it, then reload this page.'))}</p></div>`);
        layout(); return;
      }
      if (!d.active) return location.reload();
      if (busy || moving || document.querySelector('.modal')) return;
      const sig = x => JSON.stringify([x.orn.map(o => o.id + o.x), x.wish.map(w => w.id + w.text + w.color + w.name), x.thanks.map(t => t.id + t.text + t.to + t.color + t.magnet + t.name), x.slots.map(s => s.id)]);
      if (sig(d) !== sig(data)) { adopt(d); repaint(); }
    } catch (e) { if (first) $('app').innerHTML = `<p class="muted" style="text-align:center;padding:80px">${esc(T('Something went wrong'))}</p>`; }
  }
  load(true);
  setInterval(() => { if (document.visibilityState === 'visible') load(false); }, 15000);
})();
