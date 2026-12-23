// Dashboard part of "Колесо фортуни": open/close, how many of each prize, who won what.
// Uses api(), toast(), esc(), $() and copyText() from quizedit.js.
function wheelCardHtml(w) {
  const left = w.prizes.filter(p => !p.choice).reduce((a, p) => a + Math.max(0, p.left), 0);
  return `<div class="qrow2 card" style="margin-top:12px">
    <div class="qtitle">Wheel of Fortune<span class="badge ${w.active ? 'on' : 'off'}">${w.active ? 'Active' : 'Inactive'}</span></div>
    ${w.active && !w.auth ? '<div class="warnBox" style="margin:10px 0">Zoho sign-in is not set up: nobody can spin.</div>' : ''}
    <div class="qmeta">Everyone signs in with Zoho and spins once &middot; ${w.spins.length} spun &middot; ${left} prizes left</div>
    <div class="qbar">
      <label class="switch"><input type="checkbox" id="wToggle" ${w.active ? 'checked' : ''}><span class="sl"></span></label>
      <button id="wLink" class="btn-primary small">Copy link</button>
      <label class="muted" style="font-size:13px;display:inline-flex;gap:6px;align-items:center" title="With it, the wheel also has 'Next time' slices and a spin wins with (prizes left) / (people who have not spun), so it does not matter who spins first"><input type="checkbox" id="wFair" ${w.fair ? 'checked' : ''}> Equal chance for everyone</label>
      <span class="grow"></span>
      <button id="wOpen" class="btn-ghost small">Prizes &amp; winners</button></div></div>`;
}

function wireWheelCard(w, back) {
  $('wToggle').onchange = async e => { try { await api('POST', '/api/wheel/settings', { active: e.target.checked }); toast(e.target.checked ? 'The wheel is open' : 'The wheel is closed'); } catch (er) { toast(er.message, true); } back(); };
  $('wLink').onclick = async () => { const l = location.origin + '/wheel.html'; await copyText(l); toast('Link copied: ' + l); };
  $('wOpen').onclick = () => showWheelAdmin(back);
  $('wFair').onchange = async e => { try { await api('POST', '/api/wheel/settings', { fair: e.target.checked }); toast(e.target.checked ? 'Equal chance is on: the wheel has \'Next time\' slices' : 'Equal chance is off: every spin wins'); } catch (er) { toast(er.message, true); } back(); };
}

async function showWheelAdmin(back) {
  let w; try { w = await api('GET', '/api/wheel/admin'); } catch (e) { return toast(e.message, true); }
  const fmt = t => new Date(t).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
  $('app').innerHTML = `<div class="pageHead"><div><h1>Wheel of Fortune</h1><p class="muted">${w.spins.length} people spun &middot; ${w.spins.filter(x => !x.none).length} won${w.fair ? ` &middot; ${w.people - w.spun} of ${w.people} still to spin, ${w.free} prizes left` : ''}</p></div>
    <div class="qbar"><button id="wBack" class="btn-ghost small">&larr; Back</button><button id="wCsv" class="btn-ghost small">Download CSV</button><button id="wReset" class="btn-ghost small danger">Clear all spins</button></div></div>
    <div class="card" style="overflow:auto;margin-bottom:18px"><table class="rtab"><thead><tr><th>Prize</th><th>How many</th><th>Left</th></tr></thead><tbody>
      ${w.prizes.map(p => `<tr><td><b>${esc(p.name)}</b><div class="muted" style="font-size:12px">${esc(p.desc)}</div></td>
        <td style="width:110px"><input class="input small" type="number" min="0" max="1000" data-q="${p.id}" value="${p.qty}" style="width:80px;padding:6px 8px"></td>
        <td style="width:80px"><b style="color:${p.left > 0 ? '#34d399' : '#f87171'}">${Math.max(0, p.left)}</b></td></tr>`).join('')}</tbody></table>
      <div style="padding:12px 16px"><button id="wSave" class="btn-primary small">Save amounts</button> <span class="muted" style="font-size:12px">A prize whose amount is used up leaves the wheel. Set 0 to take a prize off.</span></div></div>
    <div class="card" style="overflow:auto">${w.spins.length ? `<table class="rtab"><thead><tr><th>Who</th><th>Prize</th><th>When</th><th></th></tr></thead><tbody>
      ${w.spins.map(x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.prize)}</td><td class="muted">${fmt(x.at)}</td><td><button class="btn-ghost small danger" data-del="${x.id}" data-who="${esc(x.name)}">Take back</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted" style="padding:16px">Nobody has spun yet.</p>'}</div>`;
  $('wBack').onclick = back;
  $('wSave').onclick = async () => {
    const qty = [...document.querySelectorAll('[data-q]')].map(i => ({ id: i.dataset.q, qty: i.value }));
    try { await api('POST', '/api/wheel/settings', { qty }); toast('Saved'); showWheelAdmin(back); } catch (e) { toast(e.message, true); }
  };
  $('wReset').onclick = async () => { if (!confirm('Clear all spins? Every prize goes back on the wheel and everybody can spin again.')) return;
    try { await api('POST', '/api/wheel/reset'); toast('Cleared'); showWheelAdmin(back); } catch (e) { toast(e.message, true); } };
  document.querySelectorAll('[data-del]').forEach(b => (b.onclick = async () => {
    if (!confirm(`Take back the spin of ${b.dataset.who}? The prize goes back on the wheel and they can spin again.`)) return;
    try { await api('DELETE', '/api/wheel/spins/' + b.dataset.del); toast('Taken back'); showWheelAdmin(back); } catch (e) { toast(e.message, true); }
  }));
  $('wCsv').onclick = () => {
    const q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const csv = ['Who,Prize,When'].concat(w.spins.map(x => [x.name, x.prize, fmt(x.at)].map(q).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = 'wheel-winners.csv'; a.click();
  };
}
