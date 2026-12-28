/* 通用 UI：图标、轻提示、弹窗、确认框 */
(function () {
  var PG = window.PG = window.PG || {};

  var S = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  PG.icons = {
    home: S('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>'),
    study: S('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.8 1.8"/><path d="M9 2h6"/>'),
    class: S('<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M7 21h10"/><path d="M12 17v4"/><path d="M7 9.5h6"/><path d="M7 12.8h4"/>'),
    wrong: S('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v18H6.5A1.5 1.5 0 0 1 5 19.5z"/><path d="M9 8h6"/><path d="m9.2 15.2 5.6-5.6"/><path d="m14.8 15.2-5.6-5.6"/>'),
    exam: S('<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>'),
    plus: S('<path d="M12 5v14M5 12h14"/>'),
    close: S('<path d="M6 6l12 12M18 6 6 18"/>'),
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l12-7.2a1 1 0 0 0 0-1.72l-12-7.2A1 1 0 0 0 7 4.8z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>',
    check: S('<path d="m4.5 12.5 5 5 10-11"/>'),
    trash: S('<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>'),
    left: S('<path d="M15 5l-7 7 7 7"/>'),
    right: S('<path d="m9 5 7 7-7 7"/>'),
    volume: S('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    download: S('<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5L16.5 11"/><path d="M5 20h14"/>'),
    upload: S('<path d="M12 16V5"/><path d="m7.5 9 4.5-4.5L16.5 9"/><path d="M5 20h14"/>'),
    fire: S('<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2-4.5.4 1.6 1.4 2.3 2 2.5C11.3 8 11 5.5 12 3z"/>'),
    clock: S('<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>'),
    target: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>'),
    flag: S('<path d="M5 21V4"/><path d="M5 4.5h11l-2 3.5 2 3.5H5"/>'),
    book: S('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z"/>'),
    edit: S('<path d="M4 20h4l10.5-10.5-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
    more: S('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
    reset: S('<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v4.5h4.5"/>'),
    headphones: S('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13.5" width="4" height="6.5" rx="1.6"/><rect x="17" y="13.5" width="4" height="6.5" rx="1.6"/>'),
    send: S('<path d="M4 12 20 4l-6 16-3-7z"/><path d="m11 13 9-9"/>'),
    zoom: S('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    eye: S('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>')
  };
  PG.icon = function (name, cls) { return '<span class="ic ' + (cls || '') + '">' + (PG.icons[name] || '') + '</span>'; };

  /* ---------------- Toast ---------------- */
  PG.toast = function (msg, type) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.innerHTML = '<span class="toast-dot"></span><span>' + PG.util.esc(msg) + '</span>';
    root.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 320); }, 2600);
  };

  /* ---------------- Modal ---------------- */
  var stack = [];
  PG.openModal = function (html, opts) {
    opts = opts || {};
    var root = document.getElementById('modal-root');
    var wrap = document.createElement('div');
    wrap.className = 'modal-mask';
    wrap.innerHTML = '<div class="modal ' + (opts.cls || '') + '" role="dialog" aria-modal="true">' + html + '</div>';
    root.appendChild(wrap);
    requestAnimationFrame(function () { wrap.classList.add('show'); });
    function close() {
      wrap.classList.remove('show');
      document.removeEventListener('keydown', onKey);
      stack = stack.filter(function (x) { return x !== api; });
      setTimeout(function () { wrap.remove(); }, 220);
      opts.onClose && opts.onClose();
    }
    function onKey(e) { if (e.key === 'Escape' && stack[stack.length - 1] === api) { e.stopPropagation(); close(); } }
    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap && opts.maskClose !== false) close(); });
    document.addEventListener('keydown', onKey);
    var api = { el: wrap.querySelector('.modal'), close: close, mask: wrap };
    stack.push(api);
    wrap.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', close); });
    if (opts.onMount) opts.onMount(api.el, api);
    return api;
  };
  PG.isModalOpen = function () { return stack.length > 0; };

  PG.confirm = function (text, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var m = PG.openModal(
        '<div class="m-head"><h3>' + PG.util.esc(opts.title || '请确认') + '</h3></div>' +
        '<div class="m-body"><p class="confirm-text">' + PG.util.esc(text) + '</p></div>' +
        '<div class="m-foot"><button class="btn ghost" data-close>取消</button><button class="btn ' + (opts.danger ? 'danger' : 'primary') + '" data-ok>' + PG.util.esc(opts.okText || '确定') + '</button></div>',
        { cls: 'modal-sm', onClose: function () { resolve(false); } });
      m.el.querySelector('[data-ok]').addEventListener('click', function () { resolve(true); m.close(); });
    });
  };
})();
