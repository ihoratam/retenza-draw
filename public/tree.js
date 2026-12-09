// Christmas Tree RP: a shared tree that grows with its ornaments, garlands of wishes and a board of thanks.
// The data lives on the server (/api/tree), so everybody sees the same tree.
// On wide screens the scene is a 1672 x 876 stage scaled to the window: the night background (img/bg.jpg) with separate
// layers on it — the tree (five pictures img/tree-1..5.webp, it grows with the ornaments), gifts, snow, the board frame,
// corner branches — and the panels. Where ornaments may hang is decided by public/treegeo.js (shared with the server).
(function () {
  const CFG = window.TREE_CFG;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STARTER = { id: 'starter', text: 'Щасливого Різдва!', color: 'cream', name: '', starter: true, can: false }; // the welcome card, not counted
  // the ten ornament cells of the panel: [left, top, right, bottom] in scene pixels
  const PAL_X = [[82, 165], [175, 257], [266, 349], [357, 440], [449, 530]], PAL_Y = [[490, 570], [580, 657]];
  let data = { active: false, admin: false, orn: [], wish: [], thanks: [] };
  let picked = null, gPage = null, bPage = null, lastNew = null, busy = false, moving = null;
  let owner = '';
  try { owner = localStorage.getItem('treeOwner') || ''; if (!owner) { owner = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/[^a-z0-9]/gi, '').slice(0, 32); localStorage.setItem('treeOwner', owner); } } catch (e) { owner = 'anon' + Math.random().toString(36).slice(2); }
  const adminCode = () => { try { return sessionStorage.getItem('qadmin') || ''; } catch (e) { return ''; } };

  // ---------- pictures ----------
  const IMG = { 'rp-gold': 'rp-gold', star: 'star', navy: 'navy', bow: 'bow', snow: 'snow', green: 'green', red: 'red', 'navy-stripe': 'navy-stripe', gift: 'gift', 'rp-purple': 'retenza', retenza: 'retenza', bauble: 'red' };
  const SVG = {
    bell: '<svg viewBox="0 0 48 56"><circle cx="24" cy="6" r="3.5" fill="none" stroke="#c98f1a" stroke-width="2"/><path d="M24 8c-10 0-14 9-14 20 0 8-3 11-6 14h40c-3-3-6-6-6-14 0-11-4-20-14-20z" fill="url(#gGold2)" stroke="#9a6a10" stroke-width="1"/><ellipse cx="24" cy="42" rx="20" ry="4.5" fill="url(#gGold2)" stroke="#9a6a10"/><circle cx="24" cy="48" r="4.5" fill="url(#gGold2)" stroke="#9a6a10"/><path d="M16 18c-3 5-4 10-4 16" stroke="#fff" stroke-opacity=".55" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M20 12 24 16 28 12 26 20 22 20Z" fill="#d82c3c"/></svg>',
    candy: '<svg viewBox="0 0 48 56"><path d="M34 52V20a11 11 0 0 0-22 0v5" fill="none" stroke="#7f1d1d" stroke-width="11" stroke-linecap="round"/><path d="M34 52V20a11 11 0 0 0-22 0v5" fill="none" stroke="#e11d2e" stroke-width="8.5" stroke-linecap="round"/><path d="M34 50V20a11 11 0 0 0-22 0v5" fill="none" stroke="#fff" stroke-width="8.5" stroke-dasharray="5 7"/><path d="M31 48V20a8 8 0 0 0-14-5" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/></svg>',
    tree: '<svg viewBox="0 0 48 56"><rect x="21" y="46" width="6" height="8" fill="#7a4a22"/><polygon points="24,4 12,22 36,22" fill="url(#gGreenT)"/><polygon points="24,14 8,36 40,36" fill="url(#gGreenT)"/><polygon points="24,26 4,50 44,50" fill="url(#gGreenT)"/><polygon points="24,0 26,5 31,5 27,8 29,13 24,10 19,13 21,8 17,5 22,5" fill="#ffd86a"/><circle cx="18" cy="30" r="2.4" fill="#e11d2e"/><circle cx="30" cy="38" r="2.4" fill="#ffd86a"/><circle cx="16" cy="44" r="2.4" fill="#7dd3fc"/><circle cx="31" cy="46" r="2.2" fill="#e11d2e"/></svg>',
    ginger: '<svg viewBox="0 0 48 56"><g stroke="url(#gBrown)" stroke-width="8.5" stroke-linecap="round"><path d="M10 27 38 27"/><path d="M18 40 16 51"/><path d="M30 40 32 51"/></g><rect x="14" y="20" width="20" height="22" rx="8" fill="url(#gBrown)"/><circle cx="24" cy="12" r="9.5" fill="url(#gBrown)"/><g stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none"><path d="M7 30 11 30M37 30 41 30M15 50 19 51M29 51 33 50"/><path d="M19.5 14.5q4.5 4 9 0"/></g><circle cx="20.5" cy="10" r="1.4" fill="#3b2412"/><circle cx="27.5" cy="10" r="1.4" fill="#3b2412"/><circle cx="24" cy="28" r="2.4" fill="#e11d2e"/><circle cx="24" cy="35" r="2.4" fill="#16a34a"/></svg>'
  };
  const ART = t => (SVG[t] || `<img src="img/o2-${IMG[t] || 'red'}.webp" alt="" draggable="false">`);
  const SPARK = c => `<svg class="sp ${c}" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0C11 7 13 9 20 10 13 11 11 13 10 20 9 13 7 11 0 10 7 9 9 7 10 0Z" fill="currentColor"/></svg>`;
  const GRID = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.3"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.3"/><rect x="1.5" y="9" width="5.5" height="5.5" rx="1.3"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.3"/></svg>';
  const HEART = '<svg class="hrt" viewBox="0 0 32 30" aria-hidden="true"><path d="M16 27.5S3 19.6 3 10.6C3 6.4 6.2 3.2 10.1 3.2c2.5 0 4.6 1.3 5.9 3.3 1.3-2 3.4-3.3 5.9-3.3C25.8 3.2 29 6.4 29 10.6c0 9-13 16.9-13 16.9z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg>';
  const EMPTY = '<svg viewBox="0 0 150 110" aria-hidden="true"><g fill="none" stroke="#b49a78" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"><rect x="62" y="40" width="54" height="54" rx="6" transform="rotate(12 89 67)" fill="#f1e5cf"/><rect x="34" y="22" width="58" height="58" rx="6" transform="rotate(-10 63 51)" fill="#f6ecd9"/><path d="M63 62s-11-7-11-14c0-3.3 2.6-5.6 5.5-5.6 2.3 0 4.3 1.4 5.5 3.3 1.2-1.9 3.2-3.3 5.5-3.3 2.9 0 5.5 2.3 5.5 5.6 0 7-11 14-11 14z"/><path d="M108 18l5-10M119 27l9-5M100 14l-1-11"/></g></svg>';

  // ---------- helpers ----------
  const total = () => data.orn.length + data.wish.length + data.thanks.length;
  const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
  const NARROW = matchMedia('(max-width: 900px)'), narrow = () => NARROW.matches;
  let sceneScale = 1; // set by fit(); read every frame by the snow, so it must not come from getComputedStyle
  const toast = m => { const e = document.createElement('div'); e.className = 'toast'; e.textContent = m; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); };
  async function api(method, path, body) {
    const h = { 'Content-Type': 'application/json', 'x-owner': owner }; if (adminCode()) h['x-admin-code'] = adminCode();
    const r = await fetch('/api/tree' + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(T(j.error || 'Something went wrong')); e.state = j; throw e; }
    return j;
  }
  const adopt = d => { data = { active: true, admin: !!d.admin, orn: d.orn, wish: d.wish, thanks: d.thanks }; };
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
  // a string of lights (img/lights.webp, 1400 x 196) across the area; y(x) tells where its wire passes.
  // The wire in the picture is a parabola: 2.6 px at the ends, 106.7 px in the middle. `f` is the share of its width shown
  // (the middle part): the whole string sags deeply, a shorter piece sags less and its bulbs look bigger.
  function cord(y0, f) {
    const s = 532 / (1400 * f), top = 2.6 + 104.1 * (1 - f * f) - 10; // picture rows above the wire's highest point
    const y = x => { const t = x / 532; return y0 + (2.6 + 104.1 * (1 - f * f * (2 * t - 1) ** 2) - top) * s; };
    const html = `<div class="cord" style="top:${y0}px;height:${Math.round((196 - top) * s)}px;background-size:${(1400 * s).toFixed(1)}px ${(196 * s).toFixed(1)}px;background-position:${(-1400 * (1 - f) / 2 * s).toFixed(1)}px ${(-top * s).toFixed(1)}px"></div>`;
    return { y, svg: html };
  }
  function garlandHtml(cards, withAdd) {
    const items = cards.map(c => ({ c })); if (withAdd) items.push({ add: true });
    // sizes: up to two items - big cards (as on the reference); three - one cord of medium cards; more - two cords of small cards
    const row = (list, y0, sag, size) => {
      const n = list.length, big = size === 'big', [w, h] = big ? [204, 114] : size === 'mid' ? [156, 98] : [150, 54];
      const xs = big ? (n === 1 ? [266] : [172, 397]) : (n === 1 ? [272] : n === 2 ? [188, 356] : [106, 272, 438]);
      const c = cord(y0, sag); let html = c.svg; // sag here is the share of the string shown
      list.forEach((it, i) => {
        const x = xs[i], cy = c.y(x), top = cy + (size === 'small' ? 16 : 28), rot = [-2.4, 1.8, -1.2][i % 3], style = `left:${x - w / 2}px;top:${top.toFixed(1)}px;width:${w}px;height:${h}px;transform:rotate(${rot}deg)`;
        html += it.add ? `<button type="button" class="addCard${big ? '' : ' small'}" data-add="wish" style="${style}"><b>+</b>${esc(T('Add a wish'))}</button>` : wishCard(it.c, (big ? '' : size) + (it.c.id === lastNew ? ' drop' : ''), style);
        html += `<img class="pin${size === 'small' ? ' small' : ''}" src="img/pin.webp" alt="" draggable="false" style="left:${x}px;top:${(cy - (size === 'small' ? 7 : 9)).toFixed(1)}px;transform:rotate(${rot}deg)">`;
      });
      return `<div style="position:absolute;inset:0">${html}</div>`;
    };
    if (items.length <= 2) return row(items, 0, .8, 'big');
    if (items.length === 3) return row(items, 0, .7, 'mid');
    return row(items.slice(0, 3), 0, .55, 'small') + `<div style="position:absolute;left:0;right:0;top:86px;height:102px">${row(items.slice(3), 0, .55, 'small')}</div>`;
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

  // ---------- the tree: five pictures, it grows with the number of ornaments (public/treegeo.js) ----------
  const G = window.TreeGeo, GC = G.CFG, GIFT_SCALE = GC.GIFTS.scale;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stageNow = null, growing = false;
  // where a stage's picture stands in the tree box (percent): bottom centre, its own height and proportions
  const rectOf = s => { const { W, H } = G.dims(s); return { left: (GC.BOX.w - W) / 2 / GC.BOX.w * 100, top: (GC.BOX.h - H) / GC.BOX.h * 100, width: W / GC.BOX.w * 100, height: H / GC.BOX.h * 100 }; };
  const setRect = (el, r) => { el.style.left = r.left + '%'; el.style.top = r.top + '%'; el.style.width = r.width + '%'; el.style.height = r.height + '%'; };
  // the star's glow and the twinkling bulbs of a picture
  function dress(s) {
    const st = G.MAP.stages[s], [x0, y0, x1, y1] = st.star, glow = $('starGlow');
    glow.style.left = (x0 + x1) / 2 * 100 + '%'; glow.style.top = (y0 + y1) / 2 * 100 + '%'; glow.style.width = (x1 - x0) * 260 + '%';
    const step = Math.max(1, st.lights.length / 32);
    $('lights').innerHTML = st.lights.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step) || i === 0).map(([x, y], i) => `<i style="left:${(x * 100).toFixed(1)}%;top:${(y * 100).toFixed(1)}%;animation-delay:-${((i * .83) % 3.4).toFixed(2)}s;animation-duration:${(2.4 + (i * .61) % 2.4).toFixed(2)}s"></i>`).join('');
  }
  function paintOrnaments(s, animateIds, later) {
    const n = data.orn.length, { W } = G.dims(s), layer = $('ornLayer'), have = new Map([...layer.children].map(e => [e.dataset.id, e]));
    data.orn.forEach(o => {
      if (later && later.has(o.id)) return; // a new ornament waits until the tree has grown
      let d = have.get(o.id);
      if (!d) { d = document.createElement('button'); d.type = 'button'; d.dataset.id = o.id; d.innerHTML = ART(o.type); layer.appendChild(d); }
      d.className = 'o' + (o.can ? ' can' : '') + (animateIds && animateIds.has(o.id) ? ' new' : '') + (o.id === moving ? ' lift' : '');
      d.style.left = o.u * 100 + '%'; d.style.top = o.v * 100 + '%'; d.style.width = G.sizeOf(s, o.type, o.v, n) / W * 100 + '%'; have.delete(o.id);
      d.tabIndex = o.can ? 0 : -1; d.setAttribute('aria-label', T('Ornament'));
    });
    have.forEach(e => e.remove());
  }
  function paintTree(animateIds) {
    const n = data.orn.length, s = G.stageOf(n);
    if (stageNow == null || (calm() && s !== stageNow)) { setStage(s); paintOrnaments(s, animateIds); }
    else if (s !== stageNow) grow(stageNow, s, animateIds);
    else if (!growing) paintOrnaments(s, animateIds);
    $('cnt').innerHTML = `<b>${n}</b> ${plural(n, 'нова прикраса', 'нові прикраси', 'нових прикрас')} · Кожен внесок має значення`;
    $('treeBox').classList.toggle('armed', !!picked || !!moving);
  }
  const repaint = () => { paintTree(); paintGarlands(); paintBoard(); };
  // show a stage at once (first paint, reduced motion)
  function setStage(s) {
    stageNow = s;
    document.querySelectorAll('.lvl').forEach((im, i) => { setRect(im, rectOf(i)); im.classList.toggle('on', i === s); });
    const t = $('tree'), gf = $('gifts');
    t.classList.add('still'); gf.classList.add('still'); setRect(t, rectOf(s)); gf.style.transform = `scale(${GIFT_SCALE[s]})`;
    void t.offsetWidth; t.classList.remove('still'); gf.classList.remove('still'); dress(s);
  }
  // a new stage: the tree shivers, snow falls off its branches, it grows into the next picture, the ornaments follow, a golden sparkle
  // (getting smaller after a removal: the same without the snow and the sparkle)
  function grow(from, to, animateIds) {
    const up = to > from, imgs = [...document.querySelectorAll('.lvl')], a = imgs[from], b = imgs[to], ha = G.dims(from).H, hb = G.dims(to).H;
    stageNow = to; growing = true; paintOrnaments(from, null, up ? animateIds : null);
    if (up) { const sh = $('shake'); sh.classList.remove('shiver'); void sh.offsetWidth; sh.classList.add('shiver'); shed(from); }
    setTimeout(() => {
      b.classList.add('still'); b.style.transform = `scale(${ha / hb})`; b.style.opacity = '0'; void b.offsetWidth; b.classList.remove('still');
      b.classList.add('on'); b.style.transform = ''; b.style.opacity = '';
      a.classList.remove('on'); a.style.transform = `scale(${hb / ha})`;
      setRect($('tree'), rectOf(to)); $('gifts').style.transform = `scale(${GIFT_SCALE[to]})`; dress(to);
      paintOrnaments(to, up ? animateIds : null);
      setTimeout(() => { a.classList.add('still'); a.style.transform = ''; void a.offsetWidth; a.classList.remove('still'); growing = false; paintOrnaments(G.stageOf(data.orn.length)); }, 1450);
      if (up) setTimeout(() => sparkle(to), 1250);
    }, up ? 420 : 0);
  }
  // snow and soft clumps slide off the branches of every tier and fall: gravity, a little drift, fading near the ground
  function shed(s) {
    const cv = $('shed'), cw = cv.clientWidth, ch = cv.clientHeight; if (!cw) return;
    const dpr = Math.min(2, devicePixelRatio || 1); cv.width = cw * dpr; cv.height = ch * dpr;
    const g = cv.getContext('2d'), k = cw / (GC.BOX.w * 1.16), r = rectOf(s), st = G.MAP.stages[s], cols = G.MAP.cols, rows = G.MAP.rows;
    const spots = []; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const v = (j + .5) / rows; if (v > st.star[3] + .04 && v < .93 && st.d[j * cols + i] > '3') spots.push([(i + .5) / cols, v]); }
    if (!spots.length) return;
    // the canvas covers the tree box plus 8 % on each side and 6 % below
    const toPx = (u, v) => [((r.left + u * r.width) / 100 + .08) / 1.16 * cw, (r.top + v * r.height) / 100 / 1.06 * ch];
    const ground = .975 / 1.06 * ch, parts = [];
    for (let i = 0; i < 110; i++) {
      const [u, v] = spots[(Math.random() * spots.length) | 0], [x, y] = toPx(u, v), clump = i % 7 === 0;
      parts.push({ x, y, vx: (Math.random() - .5) * 40 * k, vy: (-10 + Math.random() * 30) * k, r: (clump ? 3 + Math.random() * 2.5 : .9 + Math.random() * 2) * k * 1.6, t0: Math.random() * .55, ph: Math.random() * 6.3,
        bits: clump ? Array.from({ length: 4 }, () => [(Math.random() - .5) * 1.6, (Math.random() - .5) * 1.2, .55 + Math.random() * .5]) : null, a: .75 + Math.random() * .25 });
    }
    const t0 = performance.now(); let last = t0;
    const tick = now => {
      const t = (now - t0) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now; let alive = 0;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
      for (const p of parts) {
        if (t < p.t0) { alive++; continue; }
        p.vy = Math.min(p.vy + 620 * k * dt, (p.bits ? 330 : 260) * k); p.ph += dt * 3; p.x += (p.vx + Math.sin(p.ph) * 14 * k) * dt; p.y += p.vy * dt;
        const fade = p.y > ground - 50 * k ? Math.max(0, (ground - p.y) / (50 * k)) : Math.min(1, (t - p.t0) * 6); if (fade <= 0) continue; alive++;
        g.globalAlpha = p.a * fade; g.fillStyle = '#fff';
        if (p.bits) for (const [dx, dy, s2] of p.bits) { g.beginPath(); g.arc(p.x + dx * p.r, p.y + dy * p.r, p.r * s2, 0, 7); g.fill(); }
        else { g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
      }
      if (alive && t < 4) requestAnimationFrame(tick); else g.clearRect(0, 0, cw, ch);
    };
    requestAnimationFrame(tick);
  }
  // a short golden sparkle around the star when a new stage is reached
  function sparkle(s) {
    const r = rectOf(s), [x0, y0, x1, y1] = G.MAP.stages[s].star, el = document.createElement('div');
    el.className = 'burst'; el.style.left = r.left + (x0 + x1) / 2 * r.width + '%'; el.style.top = r.top + (y0 + y1) / 2 * r.height + '%';
    el.innerHTML = '<b></b>' + Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 6.283 + .2, d = 46 + (i % 3) * 18; return `<i style="--dx:${(Math.cos(a) * d).toFixed(1)}px;--dy:${(Math.sin(a) * d).toFixed(1)}px;animation-delay:${(i % 4) * .05}s">${SPARK('')}</i>`; }).join('');
    $('treeBox').appendChild(el); setTimeout(() => el.remove(), 1800);
  }
  // where an ornament would land under the pointer: shown as a soft preview on the branches
  const treeUV = (x, y) => { const r = $('tree').getBoundingClientRect(); return { u: (x - r.left) / r.width, v: (y - r.top) / r.height, inside: x >= r.left - 8 && x <= r.right + 8 && y >= r.top && y <= r.bottom + 8 }; };
  function aimAt(x, y, type) {
    const a = $('aim'), p = treeUV(x, y), n = data.orn.length + (moving ? 0 : 1), s = stageNow;
    const q = p.inside && type ? G.snap(s, data.orn, Math.min(1, Math.max(0, p.u)), Math.min(1, Math.max(0, p.v)), type, n, moving) : null;
    if (!q) { a.hidden = true; return null; }
    if (a.dataset.t !== type) { a.innerHTML = ART(type); a.dataset.t = type; }
    a.hidden = false; a.style.left = q.u * 100 + '%'; a.style.top = q.v * 100 + '%'; a.style.width = G.sizeOf(s, type, q.v, n) / G.dims(s).W * 100 + '%';
    return q;
  }
  const unaim = () => { $('aim').hidden = true; };
  // hang a NEW ornament near (u, v), or on the next free spot of the spiral when no spot was chosen
  async function place(type, at) {
    if (busy) return; if (!type) return toast(T('Pick an ornament first'));
    busy = true;
    try {
      const before = new Set(data.orn.map(o => o.id));
      adopt(await api('POST', '/orn', at ? { type, u: at.u, v: at.v } : { type }));
      picked = null; document.querySelectorAll('.pal').forEach(q => q.classList.remove('sel')); // hung: the pick is done
      unaim(); paintTree(new Set(data.orn.filter(o => !before.has(o.id)).map(o => o.id)));
    } catch (e) { if (e.state && e.state.orn) { adopt(e.state); paintTree(); } toast(e.message); }
    busy = false;
  }
  // move one of your own ornaments: no growth, no counter change; Esc cancels
  function startMove(id) { moving = id; picked = null; document.querySelectorAll('.pal').forEach(q => q.classList.remove('sel')); const bar = document.createElement('div'); bar.className = 'moveBar'; bar.id = 'moveBar'; bar.innerHTML = `${esc(T('Pick a new spot for the ornament'))} <button type="button" class="mini" id="mvNo">${esc(T('Cancel'))}</button>`; $('stage').appendChild(bar); $('mvNo').onclick = stopMove; paintTree(); }
  function stopMove() { moving = null; unaim(); const b = $('moveBar'); if (b) b.remove(); paintTree(); }
  async function doMove(at) {
    if (busy || !at) return; busy = true; const id = moving;
    try { adopt(await api('POST', `/orn/${id}/move`, { u: at.u, v: at.v })); stopMove(); toast(T('Ornament moved')); }
    catch (e) { if (e.state && e.state.orn) { adopt(e.state); } stopMove(); toast(e.message); }
    busy = false;
  }
  function ornMenu(id) {
    const { m, close } = modal(`<h3>${esc(T('Ornament'))}</h3><div class="row" style="justify-content:stretch;flex-direction:column"><button type="button" class="btn-primary" id="oMv">${esc(T('Move ornament'))}</button><button type="button" class="btn-danger" id="oRm">${esc(T('Remove ornament'))}</button></div>`);
    m.querySelector('#oMv').onclick = () => { close(); startMove(id); };
    m.querySelector('#oRm').onclick = () => { close(); confirmBox(T('Delete this? It cannot be undone.'), T('Remove ornament'), async () => { try { adopt(await api('DELETE', `/orn/${id}`)); repaint(); toast(T('Ornament removed')); } catch (e) { toast(e.message); } }); };
  }
  // light snow over the background, behind the tree and the panels: far flakes are small and slow, near ones bigger and faster
  function snowBg() {
    const cv = $('snowBg'); if (!cv || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const W = 1672, H = 876, g = cv.getContext('2d');
    const sprite = document.createElement('canvas'); sprite.width = sprite.height = 32;
    { const c = sprite.getContext('2d'), r = c.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(240,246,255,.8)'); r.addColorStop(1, 'rgba(230,238,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 32, 32); }
    const flakes = Array.from({ length: 130 }, () => { const z = .25 + Math.random() * .75; return { x: Math.random() * W, y: Math.random() * H, z, r: 1.8 + z * 4.8, v: 10 + z * 34, a: .3 + z * .55, ph: Math.random() * 6.3, sw: 6 + Math.random() * 16 }; });
    let k = 0, last = performance.now();
    // without hardware acceleration every snow frame repaints the whole page, so the page crawls:
    // watch the real frame times and switch the snow off for good when frames come too slowly
    let slow = 0, seen = 0, bad = 0, stopped = false; const born = performance.now();
    const stop = () => { stopped = true; g.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; document.body.classList.add('lightSnow'); }; // the lighter snow of the other pages takes over
    // soft dots: the scene's own resolution is plenty, so the canvas is never bigger than 1672 x 876
    const size = () => { const nk = Math.min(1, sceneScale * (devicePixelRatio || 1)); if (nk !== k) { k = nk; cv.width = Math.round(W * k); cv.height = Math.round(H * k); } };
    const tick = now => {
      if (stopped) return;
      const gap = now - last, dt = Math.min(.05, gap / 1000); last = now;
      // skip the first seconds (pictures still decoding); then two bad 1.5-second windows in a row stop it
      if (!document.hidden && gap < 1000 && now - born > 4000) { seen += gap; if (gap > 26) slow += gap; if (seen >= 1500) { bad = slow > seen * .5 ? bad + 1 : 0; seen = slow = 0; if (bad >= 2) return stop(); } }
      if (!document.hidden && !narrow()) {
        size(); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
        for (const f of flakes) {
          f.y += f.v * dt; f.ph += dt * (.4 + f.z * .5);
          if (f.y > H + 10) { f.y = -10; f.x = Math.random() * W; }
          const x = f.x + Math.sin(f.ph) * f.sw, d = f.r * 2;
          g.globalAlpha = f.a; g.drawImage(sprite, x - f.r, f.y - f.r, d, d);
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  // the scene keeps its proportions: it fills the height, and on narrower screens it fills the width (the side edges of the picture may be cut a little)
  function fit() {
    const b = document.body;
    if (narrow()) { sceneScale = 1; document.documentElement.style.setProperty('--s', 1); b.classList.remove('gapTop', 'gapSide'); return; }
    const s = Math.min(innerWidth / 1576, innerHeight / 876);
    sceneScale = s; document.documentElement.style.setProperty('--s', s);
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
  // the button is always there; without the code in this tab it asks for it first (the same code as in the Dashboard)
  function adminTools() {
    if (!data.admin) return askCode();
    const { m, close } = modal(`<h3>${esc(T('Admin'))}</h3><div class="row" style="justify-content:stretch;flex-direction:column"><button type="button" class="btn-ghost" id="aTree">${esc(T('Restart the tree'))}</button><button type="button" class="btn-danger" id="aAll">${esc(T('Restart the activity'))}</button></div>`);
    const run = (path, text) => () => { close(); confirmBox(text, T('Yes, restart'), async () => { try { adopt(await api('POST', path)); gPage = bPage = null; repaint(); } catch (e) { toast(e.message); } }); };
    m.querySelector('#aTree').onclick = run('/reset-tree', T('Restart the tree? All ornaments will be removed, wishes and thanks stay.'));
    m.querySelector('#aAll').onclick = run('/reset-all', T('Restart the whole activity? Everything will be erased.'));
  }

  function askCode() {
    const { m, close } = modal(`<h3>${esc(T('Admin'))}</h3><input type="password" id="aCode" autocomplete="off" placeholder="${esc(T('Admin code'))}"><p class="err" id="aErr" hidden style="color:#ff9b9b;margin:0">${esc(T('Wrong admin code'))}</p><div class="row"><button type="button" class="btn-primary" id="aGo">${esc(T('Enter'))}</button></div>`);
    const inp = m.querySelector('#aCode'); inp.focus();
    const go = async () => {
      const code = inp.value.trim(); if (!code) return;
      const r = await fetch('/api/admin-check', { headers: { 'x-admin-code': code } }).catch(() => null);
      if (!r || !r.ok) { m.querySelector('#aErr').hidden = false; return; }
      try { sessionStorage.setItem('qadmin', code); } catch (e) {}
      try { const d = await (await fetch('/api/tree', { headers: { 'x-owner': owner, 'x-admin-code': code } })).json(); adopt(d); repaint(); } catch (e) {}
      close(); if (data.admin) adminTools();
    };
    m.querySelector('#aGo').onclick = go; inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  }

  // ---------- page ----------
  function layout() {
    const cell = i => { const [x0, x1] = PAL_X[i % 5], [y0, y1] = PAL_Y[(i / 5) | 0]; return `left:${x0 - 62}px;top:${y0 - 382}px;width:${x1 - x0}px;height:${y1 - y0}px`; };
    $('app').innerHTML = `<div class="stage" id="stage">
    <img class="plate" src="img/bg.jpg" alt="" draggable="false"><canvas class="snowBg" id="snowBg" aria-hidden="true"></canvas>
    <img class="corner c-tl" src="img/br-tl.webp" alt=""><img class="corner c-tr" src="img/br-tr.webp" alt=""><img class="corner c-bl" src="img/br-bl.webp" alt=""><img class="corner c-br" src="img/br-br.webp" alt="">
    <div class="tHead"><h1>Christmas Tree <span>RP</span></h1><p>${esc(T('Decorate our shared tree, add a wish to the garland and leave thanks to colleagues on the holiday board'))} 💛</p></div>
    <section class="gar" aria-label="${esc(T('Garland of wishes'))}">
      <div class="gHead"><h2 class="lab">${SPARK('hd')}${esc(T('Garland of wishes'))}</h2><div class="gNav" id="gNav" style="display:flex;gap:6px;align-items:center"><button class="mini" id="gPrev" aria-label="${esc(T('Previous'))}">◀</button><span class="pgLbl" id="gPg"></span><button class="mini" id="gNext" aria-label="${esc(T('Next'))}">▶</button><button class="mini allBtn" id="gAll" title="${esc(T('All wishes'))}">${GRID}${esc(T('All'))}</button></div></div>
      <div class="gList" id="gList"></div>
    </section>
    <section class="palPanel"><img class="palIco" src="img/o2-rp-gold.webp" alt=""><h3>${esc(T('Tree ornaments'))}</h3><p class="subt">${esc(T('Drag an ornament onto the tree, or pick one and tap the tree'))}</p>
      <div class="palette" id="palette">${CFG.ORNAMENTS.map((t, i) => `<button type="button" class="pal" data-t="${t}" style="${cell(i)}" aria-label="${esc(T('Ornament') + ' ' + (i + 1))}">${ART(t)}</button>`).join('')}</div>
      <div class="palNote">${SPARK('nt')}${esc(T('Every ornament helps the tree grow'))}</div></section>
    <div class="treeWrap"><div class="treeBox" id="treeBox"><div class="shake" id="shake">${G.MAP.stages.map((_, i) => `<img class="lvl" src="img/tree-${i + 1}.webp" alt="" draggable="false" decoding="async">`).join('')}
      <div class="tree" id="tree"><div class="starGlow" id="starGlow"></div><div class="lights" id="lights"></div><div id="ornLayer"></div><div class="aim" id="aim" hidden></div></div></div>
      <canvas class="shed" id="shed" aria-hidden="true"></canvas>
      <div class="gifts" id="gifts" aria-hidden="true"><img class="drift" src="img/drift.webp" alt=""><img class="gf g1" src="img/gift-blue.webp" alt=""><img class="gf g2" src="img/gift-sky.webp" alt=""><img class="gf g3" src="img/gift-green.webp" alt=""><img class="gf g4" src="img/gift-cream.webp" alt=""></div></div>
      <div class="info"><b class="t1">${esc(T('The tree grows with our team'))} ✨</b><div class="cnt" id="cnt"></div></div></div>
    <section class="board" aria-label="${esc(T('Board of thanks'))}"><img class="bFrame" src="img/board.webp" alt="" draggable="false"><div class="bTitle"><h3>${HEART}${esc(T('Board of thanks'))}</h3><p>${esc(T('Leave warm words for colleagues'))} 💛</p></div>
      <div class="empty" id="bEmpty">${EMPTY}<p>${esc(T('Your warm words for colleagues will appear here.'))}</p></div>
      <div class="bGrid" id="tNotes"></div>
      <div class="bNav" id="bNav"><button class="mini" id="bPrev" aria-label="${esc(T('Previous'))}">◀</button><span class="pgLbl" id="bPg"></span><button class="mini" id="bNext" aria-label="${esc(T('Next'))}">▶</button><button class="mini allBtn" id="bAll" title="${esc(T('All thanks'))}">${GRID}${esc(T('All'))}</button></div>
      <button class="addThanks" id="addThanks" data-add="thanks"><b>+</b> ${esc(T('Add thanks'))}</button>
      <div class="tag">${esc(T('Small words. Big meaning.'))}</div></section>
    <button class="adminBtn" id="admBtn">${esc(T('Admin'))}</button></div>`;
    wire(); fit(); repaint(); snowBg();
  }

  function wire() {
    const box = $('treeBox');
    const select = t => { picked = picked === t ? null : t; document.querySelectorAll('.pal').forEach(q => q.classList.toggle('sel', q.dataset.t === picked)); box.classList.toggle('armed', !!picked); };
    const typeNow = () => picked || (data.orn.find(o => o.id === moving) || {}).type;
    document.querySelectorAll('.pal').forEach(p => {
      p.addEventListener('pointerdown', e => {
        e.preventDefault(); if (moving) stopMove(); const t = p.dataset.t, sx = e.clientX, sy = e.clientY; let ghost = null, moved = false;
        const move = ev => {
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { moved = true; box.classList.add('armed'); ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.innerHTML = ART(t); document.body.appendChild(ghost); }
          if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; ghost.classList.toggle('over', !!aimAt(ev.clientX, ev.clientY, t)); }
        };
        const up = ev => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
          if (ghost) ghost.remove(); if (!picked) box.classList.remove('armed');
          if (moved) { const at = ev.type === 'pointerup' ? aimAt(ev.clientX, ev.clientY, t) : null; unaim(); if (at) place(t, at); } else select(t);
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
      // keyboard: Enter picks the ornament; Enter again hangs it on the next free spot
      p.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (picked === p.dataset.t) { const t = picked; select(t); place(t); } else select(p.dataset.t); } });
    });
    // with an ornament picked (or one being moved), the tree shows where it would land, and a tap hangs it there
    let raf = 0;
    document.addEventListener('pointermove', e => { if ((!picked && !moving) || e.buttons) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => aimAt(e.clientX, e.clientY, typeNow())); });
    $('tree').addEventListener('click', e => {
      if (!picked && !moving) return;
      e.stopPropagation();
      const at = aimAt(e.clientX, e.clientY, typeNow());
      if (!at) return toast(T('Pick a spot on the branches'));
      if (moving) doMove(at); else place(picked, at);
    }, true);
    $('ornLayer').addEventListener('click', e => { const o = e.target.closest('.o.can'); if (o && !moving && !picked) ornMenu(o.dataset.id); });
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
      const sig = x => JSON.stringify([x.orn.map(o => o.id + o.u + o.v), x.wish.map(w => w.id + w.text + w.color + w.name), x.thanks.map(t => t.id + t.text + t.to + t.color + t.magnet + t.name)]);
      if (sig(d) !== sig(data)) { adopt(d); repaint(); }
    } catch (e) { console.error(e); if (first) $('app').innerHTML = `<p class="muted" style="text-align:center;padding:80px">${esc(T('Something went wrong'))}</p>`; }
  }
  load(true);
  setInterval(() => { if (document.visibilityState === 'visible') load(false); }, 15000);
})();
