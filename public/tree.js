// Christmas Tree Activity: a shared tree (ornaments), a garland of wishes and a board of thanks.
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#f6d5cc', '#fbe9a8', '#cdebcf', '#d8d2f6'];
  const TYPES = ['rp-gold', 'star', 'ball-blue', 'bow', 'snow', 'ball-green', 'ball-red', 'ball-stripe', 'gift', 'rp-purple'];
  let data = { active: false, orn: [], wish: [], thanks: [] };
  let picked = null;

  // ---------- ornaments drawn as small SVG pictures ----------
  const cap = '<rect x="16" y="3" width="8" height="7" rx="1.5" fill="#d9b04a"/><path d="M17 3c0-3 6-3 6 0" fill="none" stroke="#d9b04a" stroke-width="1.5"/>';
  const ball = (g, extra = '') => `<svg viewBox="0 0 40 48">${cap}<circle cx="20" cy="29" r="17" fill="url(#${g})"/>${extra}<ellipse cx="14" cy="21" rx="4.5" ry="3" fill="#fff" opacity=".45" transform="rotate(-30 14 21)"/></svg>`;
  const star = () => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 8.5 : 20; p += (20 + r * Math.cos(a)).toFixed(1) + ',' + (26 + r * Math.sin(a)).toFixed(1) + ' '; } return `<svg viewBox="0 0 40 48"><polygon points="${p}" fill="url(#gStar)" stroke="#b7791f" stroke-width="1" stroke-linejoin="round"/></svg>`; };
  const ART = {
    'rp-gold': () => ball('gGold', '<text x="20" y="32" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="7.2" transform="rotate(-8 20 31)" fill="#3a2a05">Retenza</text>'),
    'rp-purple': () => ball('gPurple', '<text x="20" y="32" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="7.2" transform="rotate(-8 20 31)" fill="#f5d36b">Retenza</text>'),
    'ball-blue': () => ball('gBlue'), 'ball-green': () => ball('gGreen'), 'ball-red': () => ball('gRed'),
    'ball-stripe': () => ball('gBlue', '<g clip-path="url(#cBall)" stroke="#e8edff" stroke-width="4" opacity=".8"><path d="M0 40 40 14M0 52 40 26M0 28 30 6"/></g>'),
    star,
    bow: () => '<svg viewBox="0 0 40 48"><path d="M20 24 3 12v24z" fill="#e11d48"/><path d="M20 24 37 12v24z" fill="#e11d48"/><path d="M20 26 12 44M20 26 28 44" stroke="#be123c" stroke-width="5" stroke-linecap="round"/><circle cx="20" cy="24" r="5.5" fill="#9f1239"/></svg>',
    snow: () => '<svg viewBox="0 0 40 48" fill="none" stroke="#ddd6fe" stroke-width="3" stroke-linecap="round"><g id="sf"><path d="M20 6v40M20 14l-5-4M20 14l5-4M20 38l-5 4M20 38l5 4"/></g><use href="#sf" transform="rotate(60 20 26)"/><use href="#sf" transform="rotate(120 20 26)"/></svg>',
    gift: () => '<svg viewBox="0 0 40 48"><rect x="5" y="22" width="30" height="22" rx="2" fill="#7c3aed"/><rect x="3" y="16" width="34" height="9" rx="2" fill="#8b5cf6"/><rect x="18" y="16" width="5" height="28" fill="#fbbf24"/><path d="M20 16c-8-10-14-2-6 0zM20 16c8-10 14-2 6 0z" fill="none" stroke="#fbbf24" stroke-width="3"/></svg>'
  };

  // ---------- the tree ----------
  const wavy = (y, n) => { let d = `M${200 - n} ${y}`; for (let i = 1; i <= 8; i++) d += ` Q${200 - n + i * n / 4 - n / 8} ${y + 12} ${200 - n + i * n / 4} ${y}`; return d; };
  function treeSvg() {
    const star = (cx, cy, R, r) => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; p += (cx + q * Math.cos(a)).toFixed(1) + ',' + (cy + q * Math.sin(a)).toFixed(1) + ' '; } return p; };
    const tiers = [[62, 168, 66], [112, 238, 98], [165, 306, 126], [222, 372, 150], [282, 436, 172]];
    // a tier with a scalloped lower edge, like fir branches
    const tier = ([t, bt, w], k) => {
      const n = 6, step = 2 * w / n; let d = `M200 ${t} L${200 - w} ${bt}`;
      for (let i = 0; i < n; i++) d += ` Q${200 - w + step * (i + .5)} ${bt + 22} ${200 - w + step * (i + 1)} ${bt}`;
      d += ' Z';
      return `<path d="${d}" fill="url(#gTree)"/><path d="${d}" fill="url(#gShade)"/>` +
        `<path d="M200 ${t + 6} L${200 - w + 6} ${bt - 2}" stroke="#6fd48f" stroke-width="2" opacity=".25" fill="none"/>` +
        `<path d="M${200 - w + 8} ${bt + 2}` + Array.from({ length: n }, (_, i) => ` Q${200 - w + step * (i + .5) + 4} ${bt + 22} ${200 - w + step * (i + 1) - 4} ${bt + 1}`).join('') + `" fill="none" stroke="#eaf2ff" stroke-width="5" stroke-linecap="round" opacity=".9"/>`;
    };
    let lights = ''; const cols = ['#fde68a', '#fb7185', '#7dd3fc', '#fde68a', '#c4b5fd'];
    tiers.slice(1).forEach(([t, bt, w], k) => { const sw = w * .86, y = bt - 16; for (let i = 0; i <= 12; i++) { const x = 200 - sw + i * sw / 6, yy = y + Math.sin(i / 12 * Math.PI) * 14 - Math.abs(i - 6) * .3; lights += `<circle cx="${x.toFixed(0)}" cy="${yy.toFixed(0)}" r="3.4" fill="${cols[(i + k) % 5]}" style="animation-delay:${(i * .21 + k * .37).toFixed(2)}s"/>`; } });
    const gift = (x, y, w, h, c1, c2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${c1}"/><rect x="${x - 3}" y="${y - 9}" width="${w + 6}" height="12" rx="3" fill="${c2}"/><rect x="${x + w / 2 - 4}" y="${y - 9}" width="8" height="${h + 9}" fill="#fbbf24"/><path d="M${x + w / 2} ${y - 9}c-14-14-24-2-9 0zM${x + w / 2} ${y - 9}c14-14 24-2 9 0z" fill="none" stroke="#fbbf24" stroke-width="3"/>`;
    return `<svg class="shape" viewBox="0 0 400 500">
      <circle cx="200" cy="260" r="215" fill="url(#gGlow)"/>
      <rect x="182" y="428" width="36" height="44" rx="4" fill="#6b4423"/><rect x="182" y="428" width="12" height="44" fill="#8a5a31" opacity=".6"/>
      ${tiers.map(tier).join('')}
      <g class="lights">${lights}</g>
      <circle cx="200" cy="52" r="34" fill="url(#gGlow)"/>
      <polygon points="${star(200, 52, 30, 12)}" fill="url(#gStar)" stroke="#b7791f" stroke-width="1.5" stroke-linejoin="round"/>
      <g class="sparkle" fill="#fff"><circle cx="150" cy="130" r="2"/><circle cx="262" cy="196" r="2.4"/><circle cx="120" cy="300" r="2"/><circle cx="290" cy="360" r="2.4"/></g>
      <ellipse cx="200" cy="486" rx="230" ry="26" fill="#d6dcff"/><path d="M0 500V484q100-24 200-8t200-8V500z" fill="#eef1ff"/>
      ${gift(26, 452, 54, 38, '#6d3fd1', '#8b5cf6')}${gift(86, 466, 40, 26, '#d82c3c', '#f05a69')}${gift(300, 455, 58, 36, '#1fa14f', '#34c76a')}${gift(272, 470, 34, 22, '#2f5fd0', '#5b86ea')}</svg>`;
  }
  // is the point (fractions of the tree picture) on the branches?
  const onTree = (fx, fy) => { const x = fx * 400, y = fy * 500; if (y < 100 || y > 430) return false; return Math.abs(x - 200) <= (y - 60) / 380 * 170 - 16; };
  const scaleFor = n => (0.8 + 0.2 * Math.min(1, n / 80)).toFixed(3);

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
          <div class="palette" id="palette">${TYPES.map(t => `<div class="pal" data-t="${t}">${ART[t]()}</div>`).join('')}</div>
          <div class="palNote">✦ ${esc(T('Every ornament helps the tree grow'))}</div></div>
      </div>
      <div class="treeCol"><div class="treeBox" id="treeBox"><div class="tree" id="tree">${treeSvg()}<div id="ornLayer"></div></div></div>    <div class="badgeBar"><b>${esc(T('The tree grows with our team'))} ✨</b><span id="cnt"></span></div></div>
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
    $('tree').style.transform = `scale(${scaleFor(data.orn.length)})`;
    const have = new Set([...document.querySelectorAll('#ornLayer .o')].map(e => e.dataset.id));
    data.orn.forEach(o => { if (!have.has(o.id)) { const d = document.createElement('div'); d.className = 'o'; d.dataset.id = o.id; d.style.left = o.x * 100 + '%'; d.style.top = o.y * 100 + '%'; d.title = o.name || ''; d.innerHTML = (ART[o.type] || ART['ball-red'])(); $('ornLayer').appendChild(d); } });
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
          if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) { moved = true; ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.innerHTML = ART[t](); document.body.appendChild(ghost); }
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
