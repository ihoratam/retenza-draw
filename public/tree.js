// Christmas Tree RP: a shared tree with ornament slots, garlands of wishes and a board of thanks.
// The data lives on the server (/api/tree), so everybody sees the same tree.
// On wide screens the whole scene is one picture (img/scene.jpg, 1672 x 876); the parts that change are drawn on top of it
// at the same coordinates. The tree itself is a separate layer (img/tree-l.png) so it can grow from the trunk and shake.
(function () {
  const CFG = window.TREE_CFG;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STARTER = { id: 'starter', text: 'Щасливого Різдва!', color: 'cream', name: '', starter: true, can: false }; // the welcome card, not counted
  // warm lights on the tree picture (share of its width and height): they twinkle on top of it
  const LIGHTS = [[0.456,0.2],[0.425,0.21],[0.57,0.211],[0.592,0.214],[0.535,0.227],[0.433,0.23],[0.41,0.236],[0.486,0.247],[0.465,0.253],[0.486,0.269],[0.549,0.279],[0.565,0.291],[0.527,0.309],[0.402,0.31],[0.435,0.311],[0.375,0.323],[0.657,0.341],[0.479,0.344],[0.632,0.347],[0.438,0.353],[0.646,0.366],[0.595,0.376],[0.373,0.377],[0.357,0.39],[0.31,0.439],[0.511,0.451],[0.387,0.47],[0.343,0.473],[0.457,0.481],[0.71,0.504],[0.611,0.509],[0.684,0.52],[0.706,0.529],[0.663,0.564],[0.31,0.573],[0.632,0.573],[0.613,0.584],[0.537,0.619],[0.432,0.633],[0.478,0.637],[0.462,0.651],[0.187,0.656],[0.211,0.667],[0.362,0.696],[0.776,0.704],[0.763,0.72],[0.275,0.721],[0.733,0.729],[0.271,0.74],[0.725,0.76],[0.175,0.763],[0.198,0.77],[0.652,0.774],[0.673,0.779],[0.737,0.783],[0.578,0.786],[0.559,0.796],[0.841,0.801],[0.514,0.817],[0.454,0.819],[0.27,0.823],[0.417,0.839],[0.324,0.84],[0.802,0.887]];
  // the ten ornament cells of the panel on the scene picture: [left, top, right, bottom] in scene pixels
  const PAL_X = [[82, 165], [175, 257], [266, 349], [357, 440], [449, 530]], PAL_Y = [[490, 570], [580, 657]];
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
  const SPARK = c => `<svg class="sp ${c}" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0C11 7 13 9 20 10 13 11 11 13 10 20 9 13 7 11 0 10 7 9 9 7 10 0Z" fill="currentColor"/></svg>`;
  const SLOT = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="rgba(8,13,28,.5)" stroke="#ffcf5c" stroke-width="4.2" stroke-dasharray="8.5 7.2" stroke-linecap="round"/><path d="M50 32v36M32 50h36" stroke="#ffd56e" stroke-width="5" stroke-linecap="round"/></svg>';

  // ---------- helpers ----------
  const ornSize = n => Math.max(0.055, 0.088 - 0.0003 * n); // share of the tree picture width; same rule as on the server
  const scaleFor = n => (1 + 0.07 * (1 - Math.exp(-n / 25))).toFixed(4); // grows from the trunk with every contribution, quickly at first
  const total = () => data.orn.length + data.wish.length + data.thanks.length;
  const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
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
  // the biggest font that fits the card without cutting words
  function fitText(root) {
    root.querySelectorAll('[data-fit]').forEach(card => {
      const parts = [...card.querySelectorAll('[data-fs]')], box = card.querySelector('.in') || card;
      let k = 1; const apply = () => parts.forEach(p => { const [mx, mn] = p.dataset.fs.split(',').map(Number); p.style.fontSize = Math.max(mn, mx * k) + 'px'; });
      apply();
      // centred flex content overflows upwards too, which scrollHeight does not count — so measure the content itself
      const room = () => { const cs = getComputedStyle(box); return box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); };
      const over = () => box.scrollHeight > box.clientHeight + 1 || [...box.children].filter(c => !c.matches('.sp,small,.magnet')).reduce((h, c) => h + c.offsetHeight, 0) > room() + 1 || parts.some(p => p.scrollWidth > p.clientWidth + 1);
      while (over() && k > 0.4) { k -= 0.04; apply(); }
      if (over()) parts.forEach(p => (p.style.overflowWrap = 'anywhere')); // a single very long word: the only case it may wrap inside
    });
  }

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
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (closeTop) closeTop(); else if (moving) stopMove(); });

  // ---------- cards ----------
  const wishCard = (w, cls = '', style = '') => `<div class="wcard c-${esc(w.color || 'cream')} ${cls}${w.name ? ' signed' : ''}" style="${style}" tabindex="0" role="button" data-fit data-id="${esc(w.id || '')}" data-k="wish">${SPARK('a')}${SPARK('b')}${SPARK('c')}<span class="tx" data-fs="${cls.includes('small') ? '16,9' : cls.includes('mid') ? '19,10' : '22,10'}">${esc(w.text)}</span>${w.name ? `<small>— ${esc(w.name)}</small>` : ''}</div>`;
  const thanksCard = (t, cls = '') => `<div class="tCard c-${esc(t.color || 'cream')} ${cls}" tabindex="0" role="button" data-fit data-id="${esc(t.id || '')}" data-k="thanks"><span class="magnet">${ART(t.magnet || 'star')}</span><div class="in"><div class="rcp" data-fs="17,10">${esc(t.to)}</div><div class="tx" data-fs="14.5,9">${esc(t.text)}</div></div>${t.name ? `<small>— ${esc(t.name)}</small>` : ''}</div>`;
  function openCard(kind, id) {
    const it = id === 'starter' ? STARTER : data[kind].find(x => x.id === id); if (!it) return;
    const { m, close } = modal(`<div class="pv" id="pvBig">${kind === 'wish' ? wishCard(it, 'big', 'width:100%;max-width:360px;min-height:180px') : thanksCard(it)}</div>${it.can ? `<div class="row"><button type="button" class="btn-ghost" id="cEdit">${esc(T('Edit'))}</button><button type="button" class="btn-danger" id="cDel">${esc(T('Delete'))}</button></div>` : ''}`);
    m.querySelectorAll('.tCard').forEach(c => { c.style.width = '100%'; c.style.maxWidth = '360px'; c.style.minHeight = '200px'; c.style.padding = '30px 18px 24px'; });
    m.querySelectorAll('[data-fs]').forEach(p => { p.style.fontSize = (p.classList.contains('rcp') ? 24 : 20) + 'px'; p.removeAttribute('data-fs'); });
    if (it.can) {
      m.querySelector('#cEdit').onclick = () => { close(); form(kind, it); };
      m.querySelector('#cDel').onclick = () => { close(); confirmBox(T('Delete this? It cannot be undone.'), T('Yes, delete'), async () => { try { adopt(await api('DELETE', `/${kind}/${id}`)); repaint(); toast(T('Deleted')); } catch (e) { toast(e.message); } }); };
    }
  }

  // ---------- garlands: five wishes on each; one garland per page ----------
  function garlands() {
    const per = CFG.WISHES_PER_GARLAND, list = [STARTER, ...data.wish], out = [];
    for (let i = 0; i < list.length; i += per) out.push(list.slice(i, i + per));
    if (out[out.length - 1].length >= per) out.push([]);
    return out;
  }
  // a cord across the area (a gentle curve) with warm bulbs; y(x) tells where it passes
  function cord(y0, sag) {
    const y = x => { const t = (x - 2) / 528; return (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * (y0 + 2 * sag) + t * t * (y0 - 2); };
    let bulbs = '';
    for (let x = 20, k = 0; x < 525; x += 47, k++) { const by = y(x) + 5; bulbs += `<g class="bulb" style="animation-delay:-${(k * .7) % 2.8}s"><circle cx="${x}" cy="${by}" r="13" fill="url(#gHalo)"/><rect x="${x - 2}" y="${by - 8}" width="4" height="4" rx="1" fill="#6d5a3a"/><circle cx="${x}" cy="${by}" r="5.2" fill="url(#gBulb)"/></g>`; }
    const svg = `<svg class="cord" style="top:0" viewBox="0 0 532 60" aria-hidden="true"><path d="M2 ${y0}Q266 ${y0 + 2 * sag} 530 ${y0 - 2}" fill="none" stroke="#5c4428" stroke-width="2.2"/><path d="M2 ${y0 - .8}Q266 ${y0 + 2 * sag - .8} 530 ${y0 - 2.8}" fill="none" stroke="#c9a165" stroke-opacity=".55" stroke-width=".9"/>${bulbs}</svg>`;
    return { y, svg };
  }
  function garlandHtml(cards, withAdd) {
    const items = cards.map(c => ({ c })); if (withAdd) items.push({ add: true });
    // sizes: up to two items - big cards (as on the reference); three - one cord of medium cards; more - two cords of small cards
    const row = (list, y0, sag, size) => {
      const n = list.length, big = size === 'big', [w, h] = big ? [204, 114] : size === 'mid' ? [156, 98] : [150, 62];
      const xs = big ? (n === 1 ? [266] : [172, 397]) : (n === 1 ? [272] : n === 2 ? [188, 356] : [106, 272, 438]);
      const c = cord(y0, sag); let html = c.svg;
      list.forEach((it, i) => {
        const x = xs[i], cy = c.y(x), top = cy + (size === 'small' ? 20 : 28), rot = [-2.4, 1.8, -1.2][i % 3], style = `left:${x - w / 2}px;top:${top.toFixed(1)}px;width:${w}px;height:${h}px;transform:rotate(${rot}deg)`;
        html += it.add ? `<button type="button" class="addCard${big ? '' : ' small'}" data-add="wish" style="${style}"><b>+</b>${esc(T('Add a wish'))}</button>` : wishCard(it.c, (big ? '' : size) + (it.c.id === lastNew ? ' drop' : ''), style);
        html += `<i class="pin${size === 'small' ? ' small' : ''}" style="left:${x}px;top:${(cy - (size === 'small' ? 5 : 6)).toFixed(1)}px;transform:rotate(${rot}deg)"></i>`;
      });
      return `<div style="position:absolute;inset:0">${html}</div>`;
    };
    if (items.length <= 2) return row(items, 4, 18, 'big');
    if (items.length === 3) return row(items, 4, 16, 'mid');
    return row(items.slice(0, 3), 2, 12, 'small') + `<div style="position:absolute;left:0;right:0;top:92px;height:96px">${row(items.slice(3), 0, 12, 'small')}</div>`;
  }
  function paintGarlands() {
    const all = garlands();
    if (gPage == null || gPage >= all.length) gPage = all.length - 1; // opens on the newest garland
    const list = $('gList');
    if (narrow()) list.innerHTML = `<div class="mList">${all[gPage].map(c => wishCard(c, c.id === lastNew ? 'drop' : '')).join('')}${gPage === all.length - 1 ? `<button type="button" class="addCard" data-add="wish"><b>+</b>${esc(T('Add a wish'))}</button>` : ''}</div>`;
    else list.innerHTML = garlandHtml(all[gPage], gPage === all.length - 1);
    fitText(list);
    $('gNav').style.visibility = all.length > 1 ? 'visible' : 'hidden';
    $('gPrev').disabled = gPage <= 0; $('gNext').disabled = gPage >= all.length - 1;
    $('gPg').textContent = `${gPage + 1} / ${all.length}`;
  }

  // ---------- board of thanks: four cards on a page, newest first ----------
  const PER_BOARD = 4;
  function paintBoard() {
    const list = data.thanks.slice().reverse(), pages = Math.max(1, Math.ceil(list.length / PER_BOARD));
    if (bPage == null || bPage >= pages) bPage = 0;
    $('bEmpty').style.display = list.length ? 'none' : '';
    $('tNotes').innerHTML = list.length ? list.slice(bPage * PER_BOARD, bPage * PER_BOARD + PER_BOARD).map((t, i) => thanksCard(t, `rot${i % 4}${t.id === lastNew ? ' drop' : ''}`)).join('') : (narrow() ? `<p class="emptyTxt">${esc(T('The board is empty. Leave the first thanks!'))}</p>` : '');
    fitText($('tNotes'));
    $('bNav').style.visibility = pages > 1 ? 'visible' : 'hidden';
    $('bPrev').disabled = bPage <= 0; $('bNext').disabled = bPage >= pages - 1;
    $('bPg').textContent = `${bPage + 1} / ${pages}`;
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
      d.tabIndex = o.can ? 0 : -1; d.setAttribute('aria-label', T('Ornament'));
    });
    have.forEach(e => e.remove());
    const sl = $('slotLayer'), ids = new Set(data.slots.map(s => s.id));
    [...sl.children].forEach(e => { if (!ids.has(e.dataset.id)) e.remove(); });
    data.slots.forEach((s, i) => {
      let b = [...sl.children].find(e => e.dataset.id === s.id);
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'slot'; b.dataset.id = s.id; b.innerHTML = SLOT; sl.appendChild(b); }
      b.style.left = s.x * 100 + '%'; b.style.top = s.y * 100 + '%'; b.style.width = size * 1.36 + '%'; b.setAttribute('aria-label', T('Ornament') + ' ' + (i + 1));
    });
    $('cnt').innerHTML = `<b>${n}</b> ${plural(n, 'нова прикраса', 'нові прикраси', 'нових прикрас')} · Кожен внесок має значення`;
    $('treeBox').classList.toggle('armed', !!picked || !!moving);
    $('admBtn').hidden = !data.admin;
  }
  const repaint = () => { paintTree(); paintGarlands(); paintBoard(); };
  // snow shaken off the branches
  function snowFall() {
    const fx = $('snowFx'); fx.innerHTML = '';
    for (let i = 0; i < 46; i++) { const s = document.createElement('i'), y = 18 + Math.random() * 58, half = 8 + (y - 18) * .45; s.style.left = (50.8 + (Math.random() * 2 - 1) * half) + '%'; s.style.top = y + '%'; s.style.setProperty('--dx', (Math.random() * 46 - 23) + 'px'); s.style.setProperty('--dy', (70 + Math.random() * 110) + 'px'); s.style.animationDelay = Math.random() * .45 + 's'; s.style.width = s.style.height = (3 + Math.random() * 5) + 'px'; fx.appendChild(s); }
    setTimeout(() => (fx.innerHTML = ''), 2800);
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
  function startMove(id) { moving = id; picked = null; document.querySelectorAll('.pal').forEach(q => q.classList.remove('sel')); const bar = document.createElement('div'); bar.className = 'moveBar'; bar.id = 'moveBar'; bar.innerHTML = `${esc(T('Pick a new spot for the ornament'))} <button type="button" class="mini" id="mvNo">${esc(T('Cancel'))}</button>`; $('stage').appendChild(bar); $('mvNo').onclick = stopMove; paintTree(); }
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
  // the scene keeps its proportions: it fills the height, and on narrower screens it fills the width (the side edges of the picture may be cut a little)
  function fit() {
    const b = document.body;
    if (narrow()) { document.documentElement.style.setProperty('--s', 1); b.classList.remove('gapTop', 'gapSide'); return; }
    const s = Math.min(innerWidth / 1576, innerHeight / 876);
    document.documentElement.style.setProperty('--s', s);
    b.classList.toggle('gapTop', innerHeight - 876 * s > 3); b.classList.toggle('gapSide', innerWidth - 1672 * s > 3);
  }

  // ---------- forms (add and edit) ----------
  function swatches(cur) { return `<div class="swc" role="radiogroup" data-sw="color">${Object.entries(CFG.CARD_COLORS).map(([k, c]) => `<button type="button" role="radio" aria-checked="${k === cur}" aria-label="${k}" data-v="${k}" style="background:${c}"></button>`).join('')}</div>`; }
  function magnets(cur) { return `<div class="swc mg" role="radiogroup" data-sw="magnet">${CFG.MAGNETS.map(k => `<button type="button" role="radio" aria-checked="${k === cur}" aria-label="${k}" data-v="${k}">${ART(k)}</button>`).join('')}</div>`; }
  function form(kind, edit) {
    const thanks = kind === 'thanks', st = { color: edit ? edit.color : 'cream', magnet: edit ? edit.magnet : 'star' };
    const tpl = CFG.GRATITUDE_TEMPLATES || {};
    const tplHtml = (tpl.uk || []).length || (tpl.en || []).length ? `<div class="tplH">Українською</div>${(tpl.uk || []).map(t => `<button type="button">${esc(t)}</button>`).join('')}<div class="tplH">English</div>${(tpl.en || []).map(t => `<button type="button">${esc(t)}</button>`).join('')}` : '';
    const title = edit ? T('Edit') : (thanks ? T('Add thanks') : T('Add a wish'));
    const { m, close } = modal(`<form novalidate><h3>${esc(title)}</h3>
      ${thanks ? `<label class="l" for="fTo">${esc(T('To'))} *</label><input class="input" id="fTo" maxlength="40" autocomplete="off">
      ${tplHtml ? `<div class="tabs"><button type="button" class="on" data-tab="tpl">${esc(T('Pick a ready thanks'))}</button><button type="button" data-tab="own">${esc(T('Write my own'))}</button></div>
      <div class="tpl" id="fTpl">${tplHtml}</div>` : ''}` : ''}
      <label class="l" for="fText">${esc(thanks ? T('Thanks text') : T('Your wish'))} *</label>
      <textarea class="input" id="fText" maxlength="${thanks ? 200 : 120}"></textarea>
      <label class="l" for="fName">${esc(T('From (optional)'))}</label><input class="input" id="fName" maxlength="30" autocomplete="off">
      <label class="l">${esc(T('Card color'))}</label>${swatches(st.color)}
      ${thanks ? `<label class="l">${esc(T('Magnet'))}</label>${magnets(st.magnet)}` : ''}
      <label class="l">${esc(T('Preview'))}</label><div class="pv" id="fPv"></div><div class="err" id="fErr"></div>
      <div class="row sticky"><button type="button" class="btn-ghost" id="fCancel">${esc(T('Cancel'))}</button><button class="btn-primary" id="fSend">${esc(edit ? T('Save') : title)}</button></div></form>`);
    const $$ = s => m.querySelector(s);
    if (edit) { $$('#fText').value = edit.text; $$('#fName').value = edit.name || ''; if (thanks) $$('#fTo').value = edit.to; }
    const pv = () => { const v = { text: $$('#fText').value.trim() || '…', name: $$('#fName').value.trim(), color: st.color, magnet: st.magnet, to: thanks ? ($$('#fTo').value.trim() || '…') : '' }; $$('#fPv').innerHTML = thanks ? thanksCard(v) : wishCard(v); fitText($$('#fPv')); };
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
    if (kind === 'wish') { const { m } = modal(`<h3>${esc(T('All wishes'))}</h3><div class="bigGrid">${[STARTER, ...data.wish].map(w => wishCard(w)).join('')}</div>`, true); fitText(m); }
    else { const { m } = modal(`<h3>${esc(T('All thanks'))}</h3><div class="bigGrid">${data.thanks.slice().reverse().map((t, i) => thanksCard(t, 'rot' + (i % 4))).join('')}</div>`, true); fitText(m); }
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
    const cell = i => { const [x0, x1] = PAL_X[i % 5], [y0, y1] = PAL_Y[(i / 5) | 0]; return `left:${x0 - 62}px;top:${y0 - 382}px;width:${x1 - x0}px;height:${y1 - y0}px`; };
    $('app').innerHTML = `<div class="stage" id="stage">
    <img class="plate" src="img/scene.jpg" alt="" draggable="false">
    <div class="tHead"><h1>Christmas Tree <span>RP</span></h1><p>${esc(T('Decorate our shared tree, add a wish to the garland and leave thanks to colleagues on the holiday board'))} 💛</p></div>
    <section class="gar" aria-label="${esc(T('Garland of wishes'))}">
      <div class="gHead"><h2 class="lab onPlate">✦ ${esc(T('Garland of wishes'))}</h2><div class="gNav" id="gNav" style="display:flex;gap:6px;align-items:center"><button class="mini" id="gPrev" aria-label="${esc(T('Previous'))}">◀</button><span class="pgLbl" id="gPg"></span><button class="mini" id="gNext" aria-label="${esc(T('Next'))}">▶</button><button class="mini" id="gAll" title="${esc(T('Expand'))}">⤢</button></div></div>
      <div class="gList" id="gList"></div>
    </section>
    <section class="palPanel"><h3 class="onPlate">${esc(T('Tree ornaments'))}</h3><p class="subt onPlate">${esc(T('Drag an ornament onto the tree, or pick one and tap a free spot'))}</p>
      <div class="palette" id="palette">${CFG.ORNAMENTS.map((t, i) => `<button type="button" class="pal" data-t="${t}" style="${cell(i)}" aria-label="${esc(T('Ornament') + ' ' + (i + 1))}">${ART(t)}</button>`).join('')}</div>
      <div class="palNote onPlate">✦ ${esc(T('Every ornament helps the tree grow'))}</div></section>
    <div class="treeWrap"><div class="treeBox" id="treeBox"><div class="tree" id="tree"><div class="shake" id="shake"><img class="treeImg" src="img/tree-l.png" alt="" draggable="false"><div class="starGlow"></div><div class="lights">${LIGHTS.map(([x, y], i) => `<i style="left:${(x * 100).toFixed(1)}%;top:${(y * 100).toFixed(1)}%;animation-delay:-${((i * .83) % 3.4).toFixed(2)}s;animation-duration:${(2.4 + (i * .61) % 2.4).toFixed(2)}s"></i>`).join('')}</div><div id="ornLayer"></div><div id="slotLayer"></div></div><div class="snowFx" id="snowFx"></div></div><img class="gifts" src="img/gifts.png" alt="" draggable="false"></div>
      <div class="info"><b class="t1">${esc(T('The tree grows with our team'))} ✨</b><div class="cnt" id="cnt"></div></div></div>
    <section class="board" aria-label="${esc(T('Board of thanks'))}"><div class="bTitle onPlate"><h3>♡ ${esc(T('Board of thanks'))}</h3><p>${esc(T('Leave warm words for colleagues'))} 💛</p></div>
      <img class="empty" id="bEmpty" src="img/empty.jpg" alt="">
      <div class="bGrid" id="tNotes"></div>
      <div class="bNav" id="bNav"><button class="mini" id="bPrev" aria-label="${esc(T('Previous'))}">◀</button><span class="pgLbl" id="bPg"></span><button class="mini" id="bNext" aria-label="${esc(T('Next'))}">▶</button><button class="mini" id="bAll" title="${esc(T('Expand'))}">⤢</button></div>
      <button class="addThanks" id="addThanks" data-add="thanks" aria-label="${esc(T('Add thanks'))}">+ ${esc(T('Add thanks'))}</button>
      <div class="tag">${esc(T('Small words. Big meaning.'))}</div></section>
    <button class="adminBtn" id="admBtn" hidden>${esc(T('Admin'))}</button></div>`;
    wire(); fit(); repaint();
  }

  function wire() {
    const box = $('treeBox');
    const select = t => { picked = picked === t ? null : t; document.querySelectorAll('.pal').forEach(q => q.classList.toggle('sel', q.dataset.t === picked)); box.classList.toggle('armed', !!picked); };
    const nearSlot = (x, y) => { let best = null, bd = 70; document.querySelectorAll('.slot').forEach(s => { const r = s.getBoundingClientRect(), d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)); if (d < Math.max(bd, r.width * .75) && d < bd + r.width) { if (!best || d < bd) { bd = d; best = s; } } }); return best; };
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
    $('gPrev').onclick = () => { gPage--; paintGarlands(); }; $('gNext').onclick = () => { gPage++; paintGarlands(); };
    $('bPrev').onclick = () => { bPage--; paintBoard(); }; $('bNext').onclick = () => { bPage++; paintBoard(); };
    $('gAll').onclick = () => bigView('wish'); $('bAll').onclick = () => bigView('thanks'); $('admBtn').onclick = adminTools;
    $('app').addEventListener('click', e => {
      const a = e.target.closest('[data-add]'); if (a) return form(a.dataset.add);
      const c = e.target.closest('.wcard,.tCard'); if (c && c.dataset.id) openCard(c.dataset.k, c.dataset.id);
    });
    $('app').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.wcard,.tCard')) { e.preventDefault(); e.target.click(); } });
    let was = narrow();
    window.addEventListener('resize', () => { fit(); if (narrow() !== was) { was = narrow(); paintGarlands(); paintBoard(); } });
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
      const sig = x => JSON.stringify([x.orn.map(o => o.id + o.x + o.y), x.wish.map(w => w.id + w.text + w.color + w.name), x.thanks.map(t => t.id + t.text + t.to + t.color + t.magnet + t.name), x.slots.map(s => s.id)]);
      if (sig(d) !== sig(data)) { adopt(d); repaint(); }
    } catch (e) { if (first) $('app').innerHTML = `<p class="muted" style="text-align:center;padding:80px">${esc(T('Something went wrong'))}</p>`; }
  }
  load(true);
  setInterval(() => { if (document.visibilityState === 'visible') load(false); }, 15000);
})();
