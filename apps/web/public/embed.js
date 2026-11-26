/* Zero-dependency Zhen provenance widget for TapeOut marketplaces and listings.
 * Usage: <script src="https://usezhen.xyz/embed.js" data-zhen="1056.2.323" async></script>
 */
;(function () {
  var scripts = document.querySelectorAll('script[data-zhen]')
  var COLORS = {
    clear: { bg: '#F4F4F5', border: '#D4D4D8', pill: '#18181B', pillText: '#FFFFFF', label: 'No issues found' },
    caution: { bg: '#FFF7ED', border: '#FDBA74', pill: '#FF5B32', pillText: '#000000', label: 'Worth a closer look' },
    danger: { bg: '#FEF2F2', border: '#FCA5A5', pill: '#B31D00', pillText: '#FFFFFF', label: 'Issues found' },
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]
    })
  }

  function mount(el) {
    if (el.dataset.zhenMounted) return
    el.dataset.zhenMounted = '1'
    var q = (el.getAttribute('data-zhen') || '').trim()
    if (!q) return
    var origin = (el.getAttribute('data-origin') || 'https://usezhen.xyz').replace(/\/+$/, '')

    var box = document.createElement('div')
    box.style.cssText =
      'font-family:system-ui,-apple-system,sans-serif;font-size:13px;line-height:1.45;padding:12px 14px;border-radius:10px;border:1px solid #E4E4E7;background:#FFFFFF;color:#000000;max-width:440px;box-sizing:border-box;'
    box.textContent = 'Checking Zhen provenance...'
    el.parentNode.insertBefore(box, el.nextSibling)

    var param = /^0x[0-9a-fA-F]{40}$/.test(q)
      ? 'processor=' + encodeURIComponent(q)
      : /^0x[0-9a-fA-F]{64}$/.test(q)
        ? 'netlistId=' + encodeURIComponent(q)
        : 'name=' + encodeURIComponent(q)

    fetch(origin + '/api/v1/check?' + param)
      .then(function (r) {
        return r.json()
      })
      .then(function (data) {
        if (!data || !data.ok || !data.verdict) {
          box.textContent = (data && data.error) || 'Zhen check unavailable'
          return
        }
        var v = data.verdict
        var theme = COLORS[v.level] || COLORS.clear
        var first = v.findings && v.findings[0]
        var link =
          v.subject.kind === 'circuit'
            ? origin + '/c/' + v.subject.processor + '/' + v.subject.id
            : v.subject.kind === 'processor'
              ? origin + '/processors/' + v.subject.address
              : origin + '/n/' + v.subject.netlistId

        box.style.background = theme.bg
        box.style.borderColor = theme.border
        box.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">' +
          '<strong style="font-size:12px;letter-spacing:.04em;text-transform:uppercase">Zhen Provenance</strong>' +
          '<span style="background:' +
          theme.pill +
          ';color:' +
          theme.pillText +
          ';padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600">' +
          esc(theme.label) +
          '</span></div>' +
          (first ? '<div style="font-weight:600;margin-bottom:2px">' + esc(first.title) + '</div><div style="color:#3F3F46;font-size:12px">' + esc(first.detail) + '</div>' : '') +
          '<div style="margin-top:8px;font-size:11px;color:#52525B;display:flex;justify-content:space-between;gap:8px">' +
          '<span>Block ' +
          Number(v.checkedAtBlock).toLocaleString('en-US') +
          '</span>' +
          '<a href="' +
          esc(link) +
          '" target="_blank" rel="noopener noreferrer" style="color:#000000;font-weight:600;text-decoration:underline">Full verdict -></a></div>'
      })
      .catch(function () {
        box.textContent = 'Could not reach Zhen API'
      })
  }

  for (var i = 0; i < scripts.length; i++) mount(scripts[i])
})()
