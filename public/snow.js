// Falling snow (decorative). Skipped for people who prefer reduced motion.
(function () {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var box = document.createElement('div'); box.className = 'snow'; box.setAttribute('aria-hidden', 'true');
  var n = innerWidth < 700 ? 24 : 48;
  for (var i = 0; i < n; i++) {
    var f = document.createElement('i'), b = document.createElement('b');
    b.textContent = '❄';
    f.style.left = Math.random() * 100 + '%';
    f.style.fontSize = (8 + Math.random() * 16) + 'px';
    f.style.opacity = (0.25 + Math.random() * 0.55).toFixed(2);
    f.style.animationDuration = (9 + Math.random() * 13) + 's';
    f.style.animationDelay = (-Math.random() * 22) + 's';
    b.style.animationDuration = (3 + Math.random() * 4) + 's';
    b.style.animationDelay = (-Math.random() * 6) + 's';
    f.appendChild(b); box.appendChild(f);
  }
  document.body.appendChild(box);
})();
