/* Small page-level helpers loaded on every page: copy icons for hashes and addresses, tap-to-copy, and phone bars that
   slide away while reading down the page. Plain script (no module), safe to run before or after hydration. */
(function () {
  'use strict';

  /** Copy text; falls back to a hidden textarea when the async clipboard is blocked. Resolves true when copied. */
  function copyText(text) {
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (err) { return false; }
    };
    try { return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); }); }
    catch (err) { return Promise.resolve(fallback()); }
  }

  /** Tap or click a shortened hash in a facts list, or its copy icon, to copy the full value. */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.copy-ic');
    var dd = btn ? btn.parentElement : e.target.closest && e.target.closest('.vx-facts dd[title^="0x"]');
    if (!dd || (!btn && e.target.closest('a'))) return;
    var full = btn ? btn.getAttribute('data-copy') : dd.getAttribute('title');
    if (!full) return;
    e.preventDefault();
    copyText(full).then(function (ok) {
      if (!ok) return;
      dd.setAttribute('data-copied', '');
      setTimeout(function () { dd.removeAttribute('data-copied'); }, 1400);
    });
  });

  var HEX = /0x[0-9a-fA-F]{40,64}/;
  var ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/></svg>';

  /** A small copy icon after every address or hash in a facts list. Runs again when streamed panels arrive. */
  function addCopyIcons() {
    document.querySelectorAll('.vx-facts dd').forEach(function (dd) {
      if (dd.querySelector('.copy-ic')) return;
      var a = dd.querySelector('a[href]');
      var m = (a && ((a.getAttribute('title') || '').match(HEX) || (a.getAttribute('href') || '').match(HEX))) || (dd.getAttribute('title') || '').match(HEX);
      if (!m) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'copy-ic'; b.setAttribute('data-copy', m[0]);
      b.setAttribute('aria-label', 'Copy full value'); b.title = 'Copy'; b.innerHTML = ICON;
      dd.appendChild(b);
    });
  }

  function start() {
    try {
      var timer = 0;
      new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(addCopyIcons, 250); }).observe(document.body, { childList: true, subtree: true });
      addCopyIcons();
    } catch (err) { /* icons are optional */ }

    // Phone and tablet: the header and bottom bar slide away on scroll down and return on the first scroll up.
    try {
      if (!window.matchMedia('(max-width: 1023px)').matches) return;
      var last = window.scrollY, busy = false;
      window.addEventListener('scroll', function () {
        if (busy) return; busy = true;
        requestAnimationFrame(function () {
          var y = window.scrollY, d = y - last;
          var bars = document.querySelectorAll('.nav, .as__top, .as__tabs');
          var open = document.querySelector('.nav.is-open, .as__toggle:checked');
          bars.forEach(function (el) {
            if (open || y < 80 || d < -6) el.removeAttribute('data-hide');
            else if (d > 8) el.setAttribute('data-hide', '');
          });
          last = y; busy = false;
        });
      }, { passive: true });
    } catch (err) { /* bars simply stay put */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
