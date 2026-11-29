/* Small page-level helpers loaded on every page: tap-to-copy for hashes and addresses (the copy buttons themselves are
   rendered by the page, so this script never changes server-rendered markup), and phone bars that slide away while
   reading down the page. Plain script (no module). */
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

  var CHECK = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';

  /** Click a copy button, or a shortened hash in a facts list, to copy the full value. The button shows a check and "Copied". */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.copy-ic');
    var dd = btn ? btn.parentElement : e.target.closest && e.target.closest('.vx-facts dd[title^="0x"]');
    if (!dd || (!btn && e.target.closest('a'))) return;
    var full = btn ? btn.getAttribute('data-copy') : dd.getAttribute('title');
    if (!full) return;
    e.preventDefault();
    copyText(full).then(function (ok) {
      if (!ok) return;
      var el = btn || dd;
      if (el.hasAttribute('data-copied')) return;
      var html = btn ? btn.innerHTML : null;
      el.setAttribute('data-copied', '');
      if (btn) btn.innerHTML = CHECK;
      setTimeout(function () {
        el.removeAttribute('data-copied');
        if (btn && html !== null) btn.innerHTML = html;
      }, 1400);
    });
  });

  // Phone and tablet: the header and bottom bar slide away on scroll down and return on the first scroll up.
  function start() {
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
