// Winter scene behind the Christmas Tree page: night sky, snowy fir forest, glowing bokeh and snow drifts (drawn once on a canvas).
(function () {
  const bg = document.createElement('canvas'), fg = document.createElement('canvas');
  bg.id = 'sceneBg'; fg.id = 'sceneFg';
  document.body.prepend(bg); document.body.appendChild(fg);
  let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function fir(c, x, base, h, col, snow, lights) {
    const w = h * 0.36, tiers = 7;
    c.fillStyle = col; c.beginPath(); c.rect(x - h * .018, base - h * .1, h * .036, h * .12); c.fill();
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, y0 = base - h * .08 - t * h * .9, y1 = y0 - h * (.9 / tiers) * 1.9, ww = w * (1 - t * .86) * .5;
      c.fillStyle = col; c.beginPath(); c.moveTo(x, y1); c.lineTo(x + ww, y0); c.quadraticCurveTo(x, y0 + h * .03, x - ww, y0); c.closePath(); c.fill();
      if (snow) { c.fillStyle = snow; c.beginPath(); c.moveTo(x, y1); c.lineTo(x + ww * .62, y1 + (y0 - y1) * .55); c.quadraticCurveTo(x + ww * .2, y1 + (y0 - y1) * .4, x, y1 + (y0 - y1) * .5); c.quadraticCurveTo(x - ww * .2, y1 + (y0 - y1) * .4, x - ww * .62, y1 + (y0 - y1) * .55); c.closePath(); c.fill(); }
      if (lights) for (let k = 0; k < 2; k++) { const lx = x + (R() - .5) * ww * 1.5, ly = y0 - R() * (y0 - y1) * .6; const g = c.createRadialGradient(lx, ly, 0, lx, ly, h * .035); g.addColorStop(0, 'rgba(255,214,130,.95)'); g.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = g; c.beginPath(); c.arc(lx, ly, h * .035, 0, 7); c.fill(); }
    }
  }
  function hills(c, W, H, top, amp, col0, col1, seedOff, step) {
    const g = c.createLinearGradient(0, top - amp, 0, H); g.addColorStop(0, col0); g.addColorStop(1, col1);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + step; x += step) { const y = top - amp * (.5 + .5 * Math.sin(x / W * 5.2 + seedOff) * .7 + .3 * Math.sin(x / W * 11 + seedOff * 2)); c.lineTo(x, y); }
    c.lineTo(W, H); c.closePath(); c.fill();
  }
  function paint() {
    const W = innerWidth, H = innerHeight, d = 1, s = Math.min(W / 1648, H / 928);
    for (const cv of [bg, fg]) { cv.width = W * d; cv.height = H * d; cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
    seed = 11;
    let c = bg.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0b1230'); sky.addColorStop(.55, '#17265a'); sky.addColorStop(1, '#2a3a78'); c.fillStyle = sky; c.fillRect(0, 0, W, H);
    const gl = c.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, W * .5); gl.addColorStop(0, 'rgba(120,140,230,.22)'); gl.addColorStop(1, 'rgba(120,140,230,0)'); c.fillStyle = gl; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) { const x = R() * W, y = R() * H * .7, r = R() * 1.3 + .3; c.fillStyle = `rgba(255,255,255,${.25 + R() * .6})`; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    const base = H - 120 * s;
    // far forest (soft), then near trees at both sides
    c.save(); c.filter = 'blur(2.5px)';
    for (let x = -20; x < W + 40; x += 38 * s * (.8 + R() * .6)) fir(c, x, base - 10 * s, (170 + R() * 120) * s, '#1b2a5c', 'rgba(150,170,230,.35)', false);
    c.restore();
    for (const side of [0, 1]) for (let i = 0; i < 6; i++) {
      const x = side ? W - (R() * .2 + i * .028) * W : (R() * .2 + i * .028) * W, h = (260 + R() * 220) * s;
      c.save(); c.filter = i % 2 ? 'blur(1px)' : 'none'; fir(c, x, base + 20 * s, h, i % 2 ? '#101c46' : '#0c1637', 'rgba(170,190,245,.55)', true); c.restore();
    }
    hills(c, W, H, H - 100 * s, 34 * s, '#6f82c4', '#aab8e6', 1.3, 12);
    hills(c, W, H, H - 62 * s, 30 * s, '#c5d0f2', '#eaf0ff', 3.1, 10);
    // foreground drifts, drawn above the scene so the tree, gifts and board legs stand in the snow
    c = fg.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    hills(c, W, H, H - 12 * s, 14 * s, '#f4f7ff', '#cfd9f7', .6, 8);
    c.fillStyle = 'rgba(80,100,170,.28)';
    for (const [cx, w] of [[W * .5, 360 * s]]) { const g = c.createRadialGradient(cx, H - 70 * s, 0, cx, H - 70 * s, w); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.save(); c.translate(0, 0); c.beginPath(); c.ellipse(cx, H - 60 * s, w, 46 * s, 0, 0, 7); c.fill(); c.restore(); }
  }
  // only phones show this picture (the wide scene uses img/bg.jpg); painting it costs a lot without graphics acceleration,
  // so it is painted only when the narrow layout is actually on screen
  const narrow = matchMedia('(max-width: 900px)');
  const maybe = () => { if (narrow.matches) paint(); };
  maybe(); let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(maybe, 120); });
})();
