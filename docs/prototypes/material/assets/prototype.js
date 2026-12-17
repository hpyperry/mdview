(function () {
  'use strict';

  var THEME_KEY = 'mdview-proto-theme';
  var doc = document;
  var root = doc.documentElement;
  try { if (window.self !== window.top) root.classList.add('is-embedded'); } catch (error) { root.classList.add('is-embedded'); }

  function storedTheme() {
    try {
      var value = localStorage.getItem(THEME_KEY);
      return value === 'light' || value === 'dark' ? value : 'system';
    } catch (error) {
      return 'system';
    }
  }

  function systemDark() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function effectiveTheme() {
    var theme = storedTheme();
    if (theme === 'system') return systemDark() ? 'dark' : 'light';
    return theme;
  }

  function themeLabel(theme) {
    return theme === 'dark' ? '深色' : theme === 'light' ? '浅色' : '跟随系统';
  }

  function updateThemeUi() {
    var theme = storedTheme();
    var opts = doc.querySelectorAll('[data-theme-opt]');
    for (var i = 0; i < opts.length; i += 1) {
      opts[i].setAttribute('aria-checked', opts[i].getAttribute('data-theme-opt') === theme ? 'true' : 'false');
    }
    var status = doc.getElementById('appearance-status');
    if (status) status.textContent = '当前：' + themeLabel(theme) + ' · 风格：Material 3';
    var toggles = doc.querySelectorAll('[data-proto-toggle-theme]');
    for (var j = 0; j < toggles.length; j += 1) {
      var button = toggles[j];
      var dark = effectiveTheme() === 'dark';
      var icon = button.querySelector('.material-symbols-rounded');
      if (icon) icon.textContent = dark ? 'light_mode' : 'dark_mode';
      button.setAttribute('aria-label', dark ? '切换到浅色' : '切换到深色');
      button.setAttribute('title', dark ? '切换到浅色' : '切换到深色');
    }
    var viewerTheme = doc.querySelector('[data-viewer-theme]');
    if (viewerTheme) {
      var vDark = effectiveTheme() === 'dark';
      var vIcon = viewerTheme.querySelector('.material-symbols-rounded');
      if (vIcon) vIcon.textContent = vDark ? 'light_mode' : 'dark_mode';
    }
  }

  function applyTheme(theme) {
    if (theme !== 'light' && theme !== 'dark' && theme !== 'system') theme = 'system';
    try {
      if (theme === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, theme);
    } catch (error) { /* storage unavailable */ }
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    updateThemeUi();
  }

  function initTheme() {
    var urlTheme = null;
    try { urlTheme = new URLSearchParams(window.location.search).get('theme'); } catch (error) { urlTheme = null; }
    if (urlTheme === 'light' || urlTheme === 'dark' || urlTheme === 'system') {
      try {
        if (urlTheme === 'system') localStorage.removeItem(THEME_KEY);
        else localStorage.setItem(THEME_KEY, urlTheme);
      } catch (error) { /* ignore */ }
    }
    var theme = storedTheme();
    if (theme !== 'system') root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
    updateThemeUi();
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () {
        if (storedTheme() === 'system') updateThemeUi();
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
    doc.addEventListener('click', function (event) {
      var opt = event.target.closest ? event.target.closest('[data-theme-opt]') : null;
      if (opt) {
        applyTheme(opt.getAttribute('data-theme-opt'));
        return;
      }
      var toggle = event.target.closest ? event.target.closest('[data-proto-toggle-theme]') : null;
      if (toggle) {
        applyTheme(effectiveTheme() === 'dark' ? 'light' : 'dark');
      }
    });
    window.addEventListener('message', function (event) {
      if (event.data && event.data.type === 'proto-theme') applyTheme(event.data.theme);
    });
  }

  /* ---- 浮层开关 ---- */
  function closeAllPopovers(except) {
    var nodes = doc.querySelectorAll('.search-pop, .appearance-pop, .export-menu, .more-panel');
    for (var i = 0; i < nodes.length; i += 1) {
      if (nodes[i] === except) continue;
      if (nodes[i].classList.contains('more-panel') && nodes[i].parentElement && nodes[i].parentElement.parentElement && nodes[i].parentElement.parentElement.classList.contains('row-more')) {
        /* 仅当所在行的更多菜单关闭 */
      }
      nodes[i].hidden = true;
    }
    var expanded = doc.querySelectorAll('[aria-expanded="true"]');
    for (var j = 0; j < expanded.length; j += 1) {
      if (except && except.parentElement && expanded[j].parentElement === except.parentElement) continue;
      if (expanded[j].classList.contains('proto-home') || expanded[j].classList.contains('proto-btn')) continue;
      expanded[j].setAttribute('aria-expanded', 'false');
    }
  }

  function togglePopover(button, popover) {
    var willOpen = popover.hidden;
    closeAllPopovers(popover);
    popover.hidden = !willOpen;
    button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
  }

  function initPopovers() {
    doc.addEventListener('click', function (event) {
      var target = event.target;
      var searchBtn = target.closest ? target.closest('#search-open') : null;
      if (searchBtn) {
        event.preventDefault();
        var sp = doc.getElementById('search-pop');
        if (sp) {
          togglePopover(searchBtn, sp);
          if (!sp.hidden) {
            var si = doc.getElementById('search-input');
            if (si) si.focus();
          }
        }
        return;
      }
      var appearanceBtn = target.closest ? target.closest('#appearance-toggle') : null;
      if (appearanceBtn) {
        var ap = doc.getElementById('appearance-pop');
        if (ap) togglePopover(appearanceBtn, ap);
        return;
      }
      var exportBtn = target.closest ? target.closest('[data-export-toggle]') : null;
      if (exportBtn) {
        var em = doc.getElementById('export-menu');
        if (em) {
          event.stopPropagation();
          togglePopover(exportBtn, em);
        }
        return;
      }
      var moreBtn = target.closest ? target.closest('.more-btn') : null;
      if (moreBtn) {
        var host = moreBtn.closest('.more-menu, .row-more');
        var panel = host ? host.querySelector('.more-panel') : null;
        if (panel) {
          event.preventDefault();
          event.stopPropagation();
          var willOpen = panel.hidden;
          var allPanels = doc.querySelectorAll('.more-panel');
          for (var i = 0; i < allPanels.length; i += 1) allPanels[i].hidden = true;
          var allMore = doc.querySelectorAll('.more-btn');
          for (var k = 0; k < allMore.length; k += 1) allMore[k].setAttribute('aria-expanded', 'false');
          panel.hidden = !willOpen;
          moreBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        }
        return;
      }
      if (!target.closest || (!target.closest('.search-pop') && !target.closest('.appearance-pop') && !target.closest('.export-menu') && !target.closest('.more-panel'))) {
        closeAllPopovers(null);
      }
      var navToggle = target.closest ? target.closest('#nav-toggle') : null;
      if (navToggle) {
        var open = root.getAttribute('data-nav-open') === '1';
        if (open) root.removeAttribute('data-nav-open');
        else root.setAttribute('data-nav-open', '1');
        navToggle.setAttribute('aria-expanded', open ? 'false' : 'true');
        return;
      }
      if (target.id === 'nav-scrim' || (target.closest && target.closest('[data-nav-close]'))) {
        root.removeAttribute('data-nav-open');
        var nt = doc.getElementById('nav-toggle');
        if (nt) nt.setAttribute('aria-expanded', 'false');
        return;
      }
      var groupToggle = target.closest ? target.closest('.nav-group-toggle') : null;
      if (groupToggle) {
        var expanded = groupToggle.getAttribute('aria-expanded') === 'true';
        groupToggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        var group = groupToggle.closest('.nav-group');
        var children = group ? group.querySelector('.nav-children') : null;
        if (children) children.hidden = expanded;
      }
    });
    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        closeAllPopovers(null);
        root.removeAttribute('data-nav-open');
        var nt = doc.getElementById('nav-toggle');
        if (nt) nt.setAttribute('aria-expanded', 'false');
        var scrim = doc.getElementById('media-scrim');
        if (scrim && !scrim.hidden) scrim.hidden = true;
      }
    });
  }

  /* ---- 文件查找面板（功能演示） ---- */
  function initFind() {
    var toggle = doc.querySelector('[data-find-toggle]');
    var panel = doc.getElementById('find-panel');
    if (!toggle || !panel) return;
    var input = doc.getElementById('find-input');
    var count = doc.getElementById('find-count');
    var lines = doc.querySelectorAll('.source-line');
    var matched = [];
    var index = 0;
    function clearHighlight() {
      for (var i = 0; i < lines.length; i += 1) lines[i].classList.remove('is-target');
    }
    function update() {
      clearHighlight();
      matched = [];
      index = 0;
      var query = input.value.trim().toLowerCase();
      if (!query) {
        count.textContent = '0/0';
        return;
      }
      for (var i = 0; i < lines.length; i += 1) {
        var text = lines[i].textContent.toLowerCase();
        if (text.indexOf(query) !== -1) matched.push(lines[i]);
      }
      count.textContent = matched.length ? '1/' + matched.length : '0/0';
      if (matched.length) {
        matched[0].classList.add('is-target');
        if (matched[0].scrollIntoView) matched[0].scrollIntoView({ block: 'center' });
      }
    }
    function step(delta) {
      if (!matched.length) return;
      clearHighlight();
      index = (index + delta + matched.length) % matched.length;
      matched[index].classList.add('is-target');
      if (matched[index].scrollIntoView) matched[index].scrollIntoView({ block: 'center' });
      count.textContent = (index + 1) + '/' + matched.length;
    }
    toggle.addEventListener('click', function () {
      var open = panel.hidden;
      panel.hidden = !open;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        input.focus();
        input.select();
        update();
      } else {
        clearHighlight();
      }
    });
    input.addEventListener('input', update);
    var prev = panel.querySelector('.find-prev');
    var next = panel.querySelector('.find-next');
    var close = panel.querySelector('.find-close');
    if (prev) prev.addEventListener('click', function () { step(-1); });
    if (next) next.addEventListener('click', function () { step(1); });
    if (close) close.addEventListener('click', function () {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      clearHighlight();
    });
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        step(event.shiftKey ? -1 : 1);
      }
    });
  }

  /* ---- 媒体预览 / 图片缩放 ---- */
  function initMedia() {
    var scrim = doc.getElementById('media-scrim');
    if (!scrim) return;
    var target = scrim.querySelector('.media-zoom-target');
    var scale = 1;
    function reset() {
      scale = 1;
      if (target) target.style.transform = '';
    }
    doc.addEventListener('click', function (event) {
      var opener = event.target.closest ? event.target.closest('[data-open-media]') : null;
      if (opener) {
        event.preventDefault();
        reset();
        scrim.hidden = false;
        return;
      }
      var close = event.target.closest ? event.target.closest('[data-close-media]') : null;
      if (close) {
        scrim.hidden = true;
        return;
      }
      if (event.target === scrim) {
        scrim.hidden = true;
        return;
      }
      var zoomIn = event.target.closest ? event.target.closest('[data-zoom-in]') : null;
      if (zoomIn && target) {
        scale = Math.min(2, scale + 0.25);
        target.style.transform = 'scale(' + scale + ')';
        target.style.transition = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)';
        return;
      }
      var zoomOut = event.target.closest ? event.target.closest('[data-zoom-out]') : null;
      if (zoomOut && target) {
        scale = Math.max(0.75, scale - 0.25);
        target.style.transform = 'scale(' + scale + ')';
        target.style.transition = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)';
        return;
      }
      var zoomReset = event.target.closest ? event.target.closest('[data-zoom-reset]') : null;
      if (zoomReset && target) {
        reset();
        target.style.transition = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)';
        return;
      }
      if (event.target.closest && event.target.closest('[data-zoom-full]') && target) {
        scale = 1.5;
        target.style.transform = 'scale(' + scale + ')';
        target.style.transition = 'transform 200ms cubic-bezier(0.2, 0, 0, 1)';
      }
    });
  }

  /* ---- Snackbar 与复制 ---- */
  var snackTimer = null;
  function showSnackbar(message) {
    var old = doc.querySelector('.md-snackbar');
    if (old) old.remove();
    var bar = doc.createElement('div');
    bar.className = 'md-snackbar';
    bar.setAttribute('role', 'status');
    bar.textContent = message;
    var action = doc.createElement('button');
    action.type = 'button';
    action.textContent = '好的';
    action.addEventListener('click', function () { bar.remove(); });
    bar.appendChild(action);
    doc.body.appendChild(bar);
    if (snackTimer) window.clearTimeout(snackTimer);
    snackTimer = window.setTimeout(function () {
      if (bar.parentElement) bar.remove();
    }, 2400);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var area = doc.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    doc.body.appendChild(area);
    area.select();
    try { doc.execCommand('copy'); } catch (error) { /* ignore */ }
    area.remove();
  }

  function initCopy() {
    doc.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('[data-copy]') : null;
      if (!button) return;
      event.preventDefault();
      var text = button.getAttribute('data-copy');
      if (!text || text === 'auto') {
        var source = button.closest('.code-block, .source-card, .content-card');
        var code = source ? source.querySelector('pre code, .source-lines') : null;
        text = code ? code.textContent : (button.getAttribute('title') || '已复制');
      }
      copyText(text).then(function () {
        showSnackbar('已复制' + (text.length > 28 ? '到剪贴板' : ' ' + text));
        var icon = button.querySelector('.material-symbols-rounded');
        if (icon && button.hasAttribute('data-copy-icon')) {
          var old = icon.textContent;
          icon.textContent = 'check';
          window.setTimeout(function () { icon.textContent = old; }, 1500);
        }
      });
    });
  }

  /* ---- Material ripple ---- */
  var rippleSelector = [
    '.md-btn', '.md-icon-btn', '.md-chip', '.md-menu-item', '.md-nav-item', '.md-segment',
    '.dir-row .dl', '.toc-link', '.appearance-opt', '.totop-btn', '.totop-fab', '.icon-tile',
    '.proto-bar .proto-btn', '.proto-bar .proto-home'
  ].join(',');

  function initRipple() {
    if (!window.matchMedia || !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      doc.addEventListener('pointerdown', function (event) {
        var host = event.target.closest ? event.target.closest(rippleSelector) : null;
        if (!host || host.disabled) return;
        var rect = host.getBoundingClientRect();
        var size = Math.max(rect.width, rect.height) * 2.1;
        var ripple = doc.createElement('span');
        ripple.className = 'md-ripple';
        ripple.style.width = size + 'px';
        ripple.style.height = size + 'px';
        ripple.style.left = (event.clientX - rect.left - size / 2) + 'px';
        ripple.style.top = (event.clientY - rect.top - size / 2) + 'px';
        host.appendChild(ripple);
        var remove = function () { if (ripple.parentElement) ripple.remove(); };
        ripple.addEventListener('animationend', remove);
        window.setTimeout(remove, 700);
      });
    }
  }

  /* ---- 图标目录 ---- */
  function initIcons() {
    var grid = doc.getElementById('icon-grid');
    if (!grid) return;
    var names = Array.isArray(window.MDVIEW_ICON_NAMES) ? window.MDVIEW_ICON_NAMES : [];
    var search = doc.getElementById('icon-search');
    var count = doc.getElementById('icon-count');
    var moreWrap = doc.getElementById('icon-more-wrap');
    var moreBtn = doc.getElementById('icon-more');
    var BATCH = 180;
    var filtered = names;
    var rendered = 0;

    function renderBatch() {
      var slice = filtered.slice(rendered, rendered + BATCH);
      var frag = doc.createDocumentFragment();
      for (var i = 0; i < slice.length; i += 1) {
        var name = slice[i];
        var tile = doc.createElement('button');
        tile.type = 'button';
        tile.className = 'icon-tile';
        tile.setAttribute('data-icon-name', name);
        tile.setAttribute('title', '点击复制图标名 ' + name);
        var glyph = doc.createElement('span');
        glyph.className = 'material-symbols-rounded glyph';
        glyph.setAttribute('aria-hidden', 'true');
        glyph.textContent = name;
        var label = doc.createElement('span');
        label.className = 'name';
        label.textContent = name;
        tile.appendChild(glyph);
        tile.appendChild(label);
        frag.appendChild(tile);
      }
      grid.appendChild(frag);
      rendered += slice.length;
      if (count) count.textContent = '显示 ' + rendered + ' / ' + filtered.length + ' 个图标（共 ' + names.length + '）';
      if (moreWrap) moreWrap.hidden = rendered >= filtered.length;
    }
    function reset() {
      grid.innerHTML = '';
      rendered = 0;
      var scrollHost = grid.closest('.content-card');
      if (scrollHost) scrollHost.scrollTop = 0;
      renderBatch();
    }
    if (search) {
      search.addEventListener('input', function () {
        var q = search.value.trim().toLowerCase();
        filtered = q ? names.filter(function (name) { return name.indexOf(q) !== -1; }) : names;
        reset();
      });
    }
    if (moreBtn) {
      moreBtn.addEventListener('click', renderBatch);
    }
    var scrollHost = grid.closest('.content-card');
    if (scrollHost) {
      scrollHost.addEventListener('scroll', function () {
        if (scrollHost.scrollTop + scrollHost.clientHeight >= scrollHost.scrollHeight - 240 && rendered < filtered.length) {
          renderBatch();
        }
      });
    }
    doc.addEventListener('click', function (event) {
      var tile = event.target.closest ? event.target.closest('.icon-tile') : null;
      if (!tile) return;
      var name = tile.getAttribute('data-icon-name');
      copyText(name).then(function () { showSnackbar('已复制图标名 ' + name); });
    });
    renderBatch();
  }

  /* ---- 390px 预览器 ---- */
  function initViewer() {
    var frame = doc.getElementById('viewer-frame');
    if (!frame) return;
    var params = new URLSearchParams(window.location.search);
    var src = params.get('src') || 'pages/directory.html';
    var width = params.get('w') || '390';
    var title = params.get('title') || src.replace(/^pages\//, '').replace(/\.html$/, '');
    frame.src = src;
    frame.className = width === 'mobile' || width === '390' ? 'viewer-frame-mobile' : 'viewer-frame-desktop';
    var label = doc.getElementById('viewer-title');
    if (label) label.textContent = title + (frame.className === 'viewer-frame-mobile' ? ' · 390px' : ' · 桌面');
    var open = doc.getElementById('viewer-open');
    if (open) open.setAttribute('href', src);
    var desktop = doc.getElementById('viewer-desktop');
    if (desktop) desktop.setAttribute('href', 'viewer.html?src=' + encodeURIComponent(src) + '&w=desktop&title=' + encodeURIComponent(title));
    var mobile = doc.getElementById('viewer-mobile');
    if (mobile) mobile.setAttribute('href', 'viewer.html?src=' + encodeURIComponent(src) + '&w=390&title=' + encodeURIComponent(title));
    var themeBtn = doc.querySelector('[data-viewer-theme]');
    if (themeBtn) {
      themeBtn.addEventListener('click', function () {
        var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { frame.contentWindow.postMessage({ type: 'proto-theme', theme: next }, '*'); } catch (error) { /* ignore */ }
        window.setTimeout(function () {
          try { frame.contentWindow.postMessage({ type: 'proto-theme', theme: next }, '*'); } catch (error) { /* ignore */ }
        }, 120);
      });
    }
  }

  initTheme();
  initPopovers();
  initFind();
  initMedia();
  initCopy();
  initRipple();
  initIcons();
  initViewer();
})();
