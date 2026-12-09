// Christmas Tree Activity: a shared tree (ornaments), a garland of wishes and a board of thanks.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#e6e0fb', '#fbe8b4', '#dccff7', '#f8d6e8'];
  const TYPES = ['rp-purple', 'star', 'stripe', 'bow', 'snow', 'rp-gold', 'ball', 'gift'];
  let data = { active: false, orn: [], wish: [], thanks: [] };
  let picked = null;
  const ART = t => `<img src="img/o-${TYPES.includes(t) ? t : 'ball'}.png" alt="" draggable="false">`;

  // is the point (fractions of the tree picture) on the branches?
  const onTree = (fx, fy) => { if (fy < 0.17 || fy > 0.88) return false; return Math.abs(fx - 0.52) <= 0.05 + (fy - 0.12) / 0.76 * 0.36 - 0.03; };
  const scaleFor = n => (0.55 + 0.45 * Math.min(1, n / 15)).toFixed(3);

  function layout() {
    const w = data.orn.length;
    $('app').innerHTML = `
    <div class="tHead"><div class="tEye">❄ ${esc(T('FESTIVE ACTIVITY'))} ❄</div>
      <h1>Christmas Tree <span class="gradient-text">Activity</span></h1>
      <p>${esc(T('Decorate our shared tree, add a wish to the garland and leave thanks to colleagues on the holiday board'))} 💛</p>
      <div data-picker style="margin-top:12px"></div></div>
    <div class="tGrid">
      <div class="col colL">
        <div class="panelBox"><div class="gHead"><span>${esc(T('GARLAND OF WISHES'))}</span><span id="wCount"></span></div><div class="garland" id="garland"></div></div>
        <div class="panelBox"><h3>${esc(T('Tree ornaments'))}</h3><p class="subt">${esc(T('Drag an ornament onto the tree, or pick one and tap the tree'))}</p>
          <div class="palette" id="palette">${TYPES.map(t => `<div class="pal" data-t="${t}">${ART(t)}</div>`).join('')}</div>
          <div class="palNote">✦ ${esc(T('Every ornament helps the tree grow'))}</div></div>
      </div>
      <div class="treeCol"><div class="treeBox" id="treeBox"><div class="tree" id="tree"><img class="treeImg" src="img/tree.png" alt="" draggable="false"><div id="ornLayer"></div></div></div>    <div class="badgeBar"><b>${esc(T('The tree grows with our team'))} ✨</b><span id="cnt"></span></div></div>
      <div class="col colR"><div class="board"><h3>♡ ${esc(T('Board of thanks'))}</h3><p class="subt">${esc(T('Leave warm words for colleagues'))} 💛</p>
        <div class="tNotes" id="tNotes"></div>
        <button class="addThanks" id="addThanks">+ ${esc(T('Add thanks'))}</button>
        <div class="tag">${esc(T('Small words. Big meaning.'))}</div></div></div>
    </div>
`;
    document.querySelectorAll('[data-picker]').forEach(el => (el.innerHTML = window.langPicker()));
    wire();
    paint();
  }

  function paint() {
    // ornaments
    $('tree').style.transform = `scale(${scaleFor(data.orn.length + data.wish.length + data.thanks.length)})`;
    const have = new Set([...document.querySelectorAll('#ornLayer .o')].map(e => e.dataset.id));
    data.orn.forEach(o => { if (!have.has(o.id)) { const d = document.createElement('div'); d.className = 'o'; d.dataset.id = o.id; d.style.left = o.x * 100 + '%'; d.style.top = o.y * 100 + '%'; d.title = o.name || ''; d.innerHTML = ART(o.type); $('ornLayer').appendChild(d); } });
    $('cnt').textContent = T('{n} ornaments · every contribution matters', { n: data.orn.length });
    // wishes: rows of three on a string of lights; the string grows with the wishes
    const rows = []; for (let i = 0; i < data.wish.length; i += 3) rows.push(data.wish.slice(i, i + 3));
    if (!rows.length || rows[rows.length - 1].length === 3) rows.push([]);
    const str = '<svg class="str" viewBox="0 0 300 40" preserveAspectRatio="none"><path d="M0 8Q75 34 150 14T300 8" fill="none" stroke="#6b5a3a" stroke-width="1.6"/>' + [20, 60, 100, 140, 180, 220, 260].map((x, i) => `<circle cx="${x}" cy="${[16, 24, 27, 15, 14, 18, 12][i]}" r="3" fill="${['#fde68a', '#fca5a5', '#bfdbfe'][i % 3]}"/>`).join('') + '</svg>';
    $('garland').innerHTML = rows.map((r, ri) => `<div class="gRow">${str}${r.map((w, i) => `<div class="note" style="background:${COLORS[(ri * 3 + i) % 4]};transform:rotate(${[-3, 2, -2][i]}deg)">${esc(w.text)}${w.name ? `<small>${esc(w.name)}</small>` : ''}</div>`).join('')}${r.length < 3 ? `<div class="addSlot" data-add="wish"><b>+</b>${esc(T('Add a wish'))}</div>` : ''}</div>`).join('');
    $('wCount').textContent = T('{n} wishes', { n: data.wish.length });
    // thanks
    $('tNotes').innerHTML = data.thanks.length ? data.thanks.slice().reverse().map((t, i) => `<div class="tNote" style="background:${COLORS[i % 4]}">${t.to ? `<div class="to">${esc(T('To {name}', { name: t.to }))}</div>` : ''}<div class="tx">${esc(t.text)}</div>${t.name ? `<small>${esc(T('from {name}', { name: t.name }))}</small>` : ''}</div>`).join('') : `<p class="muted" style="grid-column:1/3;text-align:center;padding:30px 0;color:#6b5a8c">${esc(T('No thanks yet. Be the first!'))}</p>`;
  }

  // ---------- adding things ----------
  const toast = m => { const e = document.createElement('div'); e.className = 'toast'; e.textContent = m; document.body.appendChild(e); setTimeout(() => e.remove(), 2600); };
  const savedName = () => { try { return localStorage.getItem('treeName') || ''; } catch (e) { return ''; } };
  async function post(kind, body) {
    const r = await fetch('/api/tree/' + kind, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(T(j.error || 'Something went wrong'));
    return j;
  }
  async function place(fx, fy) {
    if (!picked) return;
    if (!onTree(fx, fy)) return toast(T('Hang it on the green branches'));
    try { const o = await post('orn', { type: picked, x: +fx.toFixed(4), y: +fy.toFixed(4), name: savedName() }); data.orn.push(o); paint(); } catch (e) { toast(e.message); }
  }
  function form(kind) {
    const thanks = kind === 'thanks';
    const presets = ['Thank you for your support!', 'Thanks for the help!', 'You are awesome!', 'Thanks for the teamwork!'].map(p => T(p));
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<form><h3>${esc(thanks ? T('Add thanks') : T('Add a wish'))}</h3>
      ${thanks ? `<input class="input" id="fTo" maxlength="30" placeholder="${esc(T('To whom (name)'))}">
      <div class="chips">${presets.map(p => `<button type="button">${esc(p)}</button>`).join('')}</div>` : ''}
      <textarea class="input" id="fText" maxlength="${thanks ? 140 : 100}" placeholder="${esc(thanks ? T('Or write your own words…') : T('Write your wish…'))}"></textarea>
      <input class="input" id="fName" maxlength="30" placeholder="${esc(T('Your name (optional)'))}" value="${esc(savedName())}">
      <div class="row"><button type="button" class="btn-ghost" id="fCancel">${esc(T('Cancel'))}</button><button class="btn-primary">${esc(T('Send'))}</button></div></form>`;
    document.body.appendChild(m);
    const text = m.querySelector('#fText'); text.focus();
    m.querySelectorAll('.chips button').forEach(b => (b.onclick = () => { text.value = b.textContent; }));
    m.querySelector('#fCancel').onclick = () => m.remove();
    m.onclick = e => { if (e.target === m) m.remove(); };
    m.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const v = text.value.trim(); if (!v) return text.focus();
      const name = m.querySelector('#fName').value.trim();
      try { localStorage.setItem('treeName', name); } catch (err) {}
      try {
        const it = await post(kind, thanks ? { to: m.querySelector('#fTo').value.trim(), text: v, name } : { text: v, name });
        data[kind].push(it); paint(); m.remove();
      } catch (err) { toast(err.message); }
    };
  }

  // ---------- drag and click on the tree ----------
  function wire() {
    const box = $('treeBox'), tree = $('tree');
    const frac = (x, y) => { const r = tree.getBoundingClientRect(); return [(x - r.left) / r.width, (y - r.top) / r.height]; };
    const inBox = (x, y) => { const r = tree.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
    document.querySelectorAll('.pal').forEach(p => {
      p.addEventListener('pointerdown', e => {
        e.preventDefault();
        const t = p.dataset.t, sx = e.clientX, sy = e.clientY; let ghost = null, moved = false;
        const move = ev => {
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { moved = true; ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.innerHTML = ART(t); document.body.appendChild(ghost); }
          if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; box.classList.toggle('over', inBox(ev.clientX, ev.clientY)); }
        };
        const up = ev => {
          document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
          box.classList.remove('over'); if (ghost) ghost.remove();
          if (moved) { if (ev.type === 'pointerup' && inBox(ev.clientX, ev.clientY)) { picked = t; place(...frac(ev.clientX, ev.clientY)); } }
          else { picked = picked === t ? null : t; document.querySelectorAll('.pal').forEach(q => q.classList.toggle('sel', q.dataset.t === picked)); box.classList.toggle('armed', !!picked); }
        };
        document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
      });
    });
    box.addEventListener('click', e => { if (picked && inBox(e.clientX, e.clientY)) place(...frac(e.clientX, e.clientY)); });
    $('app').addEventListener('click', e => { if (e.target.closest('[data-add="wish"]')) form('wish'); });
    $('addThanks').onclick = () => form('thanks');
  }

  async function load(first) {
    try {
      const d = await (await fetch('/api/tree')).json();
      if (first) { data = d; if (!d.active) return ($('app').innerHTML = `<div class="closed"><h1 style="color:#fff">Christmas Tree <span class="gradient-text">Activity</span></h1><p class="muted" style="margin-top:12px;font-size:15px">${esc(T('This page is closed right now. Ask the host to open it, then reload this page.'))}</p></div>`); layout(); return; }
      if (!d.active) return location.reload();
      if (d.orn.length !== data.orn.length || d.wish.length !== data.wish.length || d.thanks.length !== data.thanks.length) { data = d; paint(); }
    } catch (e) { if (first) $('app').innerHTML = `<p class="muted" style="text-align:center;padding:80px">${esc(T('Something went wrong'))}</p>`; }
  }
  load(true);
  setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('.modal')) load(false); }, 15000);
})();
