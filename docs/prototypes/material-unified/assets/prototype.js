(function () {
  'use strict';

  var THEME_KEY = 'mdview-unified-theme';
  var doc = document;
  var root = doc.documentElement;
  try { if (window.self !== window.top) root.classList.add('is-embedded'); } catch (error) { root.classList.add('is-embedded'); }

  function storedTheme() {
    try {
      var value = localStorage.getItem(THEME_KEY);
      return value === 'light' || value === 'dark' ? value : 'system';
    } catch (error) { return 'system'; }
  }
  function systemDark() {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function effectiveTheme() {
    var theme = storedTheme();
    return theme === 'system' ? (systemDark() ? 'dark' : 'light') : theme;
  }
  function themeLabel(theme) {
    return theme === 'dark' ? '深色' : theme === 'light' ? '浅色' : '跟随系统';
  }
  function updateThemeUi() {
    var theme = storedTheme();
    var opts = doc.querySelectorAll('[data-theme-opt]');
    for (var i = 0; i < opts.length; i += 1) {
      var selected = opts[i].getAttribute('data-theme-opt') === theme;
      opts[i].setAttribute('aria-checked', selected ? 'true' : 'false');
      opts[i].classList.toggle('is-selected', selected);
      var check = opts[i].querySelector('[data-check]');
      if (check) check.textContent = selected ? 'radio_button_checked' : 'radio_button_unchecked';
    }
    var status = doc.getElementById('appearance-status');
    if (status) status.textContent = '当前：' + themeLabel(theme);
    var dark = effectiveTheme() === 'dark';
    var toggles = doc.querySelectorAll('[data-proto-toggle-theme], [data-viewer-theme]');
    for (var j = 0; j < toggles.length; j += 1) {
      var icon = toggles[j].querySelector('.icon');
      if (icon) icon.textContent = dark ? 'light_mode' : 'dark_mode';
      toggles[j].setAttribute('aria-label', dark ? '切换到浅色' : '切换到深色');
    }
  }
  function applyTheme(theme, notify) {
    if (theme !== 'light' && theme !== 'dark' && theme !== 'system') theme = 'system';
    try {
      if (theme === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, theme);
    } catch (error) { /* ignore */ }
    if (theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    updateThemeUi();
    if (notify !== false) notifyViewerFrame();
  }
  function notifyViewerFrame() {
    var frame = doc.getElementById('viewer-frame');
    if (frame && frame.contentWindow) {
      try { frame.contentWindow.postMessage({ type: 'unified-theme', theme: storedTheme() }, '*'); } catch (error) { /* ignore */ }
    }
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
      var onChange = function () { if (storedTheme() === 'system') updateThemeUi(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
    doc.addEventListener('click', function (event) {
      var opt = event.target.closest ? event.target.closest('[data-theme-opt]') : null;
      if (opt) { applyTheme(opt.getAttribute('data-theme-opt')); return; }
      var toggle = event.target.closest ? event.target.closest('[data-proto-toggle-theme], [data-viewer-theme]') : null;
      if (toggle) applyTheme(effectiveTheme() === 'dark' ? 'light' : 'dark');
    });
    window.addEventListener('message', function (event) {
      if (event.data && event.data.type === 'unified-theme') applyTheme(event.data.theme, false);
    });
  }

  /* ---- Snackbar ---- */
  var snackbarTimer = 0;
  function showSnackbar(message) {
    var old = doc.querySelector('.md-snackbar');
    if (old) old.remove();
    var node = doc.createElement('div');
    node.className = 'md-snackbar';
    node.setAttribute('role', 'status');
    node.textContent = message;
    doc.body.appendChild(node);
    window.clearTimeout(snackbarTimer);
    snackbarTimer = window.setTimeout(function () {
      node.classList.add('is-leaving');
      window.setTimeout(function () { node.remove(); }, 220);
    }, 2200);
  }

  /* ---- Popovers ---- */
  function closePopovers(except) {
    var nodes = doc.querySelectorAll('.search-pop, .appearance-pop, .more-panel, .menu-panel');
    for (var i = 0; i < nodes.length; i += 1) {
      if (nodes[i] === except) continue;
      nodes[i].hidden = true;
    }
    var expanded = doc.querySelectorAll('[aria-expanded="true"]');
    for (var j = 0; j < expanded.length; j += 1) {
      if (expanded[j].classList.contains('nav-group-toggle')) continue;
      if (except && except.parentElement && expanded[j].parentElement === except.parentElement && expanded[j].getAttribute('aria-expanded') === 'true') {
        if (except.matches && except.matches('.menu-panel, .more-panel')) continue;
      }
      expanded[j].setAttribute('aria-expanded', 'false');
      expanded[j].classList.remove('is-selected');
    }
  }
  function togglePopover(button, panel) {
    var willOpen = panel.hidden;
    closePopovers(panel);
    panel.hidden = !willOpen;
    button.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    button.classList.toggle('is-selected', willOpen);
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
          if (!sp.hidden) { var si = doc.getElementById('search-input'); if (si) si.focus(); }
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
        if (em) { event.stopPropagation(); togglePopover(exportBtn, em); }
        return;
      }
      var moreBtn = target.closest ? target.closest('.row-more .more-btn') : null;
      if (moreBtn) {
        event.stopPropagation();
        var panel = moreBtn.parentElement.querySelector('.more-panel');
        if (panel) togglePopover(moreBtn, panel);
        return;
      }
      if (!(target.closest && target.closest('.search-pop, .appearance-pop, .more-panel, .menu-panel'))) closePopovers(null);
    });
    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closePopovers(null);
    });
  }

  /* ---- Navigation drawer ---- */
  function setNav(open) {
    if (open) root.setAttribute('data-nav-open', '1');
    else root.removeAttribute('data-nav-open');
    var toggle = doc.getElementById('nav-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    var panel = doc.getElementById('nav-panel');
    if (panel) panel.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
  function initNav() {
    var toggle = doc.getElementById('nav-toggle');
    var scrim = doc.getElementById('nav-scrim');
    var navClose = doc.getElementById('nav-close');
    if (toggle) toggle.addEventListener('click', function () { setNav(root.getAttribute('data-nav-open') !== '1'); });
    if (navClose) navClose.addEventListener('click', function () { setNav(false); });
    if (scrim) scrim.addEventListener('click', function () { setNav(false); });
    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && root.getAttribute('data-nav-open') === '1') setNav(false);
    });
    var groups = doc.querySelectorAll('.nav-group-toggle');
    for (var i = 0; i < groups.length; i += 1) {
      groups[i].addEventListener('click', function () {
        var btn = this;
        var expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        var children = btn.parentElement.querySelector('.nav-children');
        if (children) children.hidden = expanded;
        var icon = btn.querySelector('.icon');
        if (icon) icon.textContent = expanded ? 'folder' : 'folder_open';
      });
    }
    var navInput = doc.querySelector('.nav-search-field input');
    if (navInput) {
      navInput.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        var link = navInput.closest('.nav-search-field');
        var href = link ? link.getAttribute('data-search-href') : null;
        if (href) window.location.href = href;
      });
    }
  }

  /* ---- Ripple ---- */
  function initRipple() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var selector = '.btn, .icon-btn, .chip, .menu-item, .nav-item, .segmented button, .dl, .toc-link, .result-head, .hit, .proto-btn, .proto-home, .icon-tile, .gallery-option';
    doc.addEventListener('pointerdown', function (event) {
      var target = event.target.closest ? event.target.closest(selector) : null;
      if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
      var rect = target.getBoundingClientRect();
      var size = Math.max(rect.width, rect.height) * 1.6;
      var ripple = doc.createElement('span');
      ripple.className = 'md-ripple';
      ripple.style.width = size + 'px';
      ripple.style.height = size + 'px';
      ripple.style.left = (event.clientX - rect.left - size / 2) + 'px';
      ripple.style.top = (event.clientY - rect.top - size / 2) + 'px';
      target.appendChild(ripple);
      window.setTimeout(function () { ripple.remove(); }, 560);
    });
  }

  /* ---- Copy ---- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
    }
    fallbackCopy(text);
    return Promise.resolve();
  }
  function fallbackCopy(text) {
    var area = doc.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    doc.body.appendChild(area);
    area.select();
    try { doc.execCommand('copy'); } catch (error) { /* ignore */ }
    area.remove();
  }
  function initCopy() {
    doc.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('[data-copy]') : null;
      if (!button) return;
      var value = button.getAttribute('data-copy');
      if (value === 'auto') {
        var codeBlock = button.closest ? button.closest('.code-block') : null;
        var code = codeBlock ? codeBlock.querySelector('pre code') : null;
        if (code) value = code.textContent || '';
        else {
          var source = doc.querySelector('[data-copy-source]');
          value = source ? (source.textContent || '') : (button.getAttribute('aria-label') || '已复制');
        }
      }
      copyText(value);
      var message = button.getAttribute('data-copy-message') || '已复制';
      if (message === '已复制') message += ' · ' + (value.length > 24 ? value.slice(0, 24) + '…' : value);
      showSnackbar(message);
      if (button.hasAttribute('data-copy-icon')) {
        var icon = button.querySelector('.icon');
        if (icon) {
          var old = icon.textContent;
          icon.textContent = 'check';
          window.setTimeout(function () { icon.textContent = old; }, 1200);
        }
      }
    });
  }

  /* ---- Find panel ---- */
  function clearFindMarks() {
    var marks = doc.querySelectorAll('mark.find-hit');
    for (var i = 0; i < marks.length; i += 1) {
      var mark = marks[i];
      var parent = mark.parentNode;
      if (!parent) continue;
      parent.replaceChild(doc.createTextNode(mark.textContent || ''), mark);
      parent.normalize();
    }
  }
  function runFind(rootEl, needle) {
    clearFindMarks();
    if (!needle) return 0;
    var lower = needle.toLowerCase();
    var walker = doc.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [];
    while (walker.nextNode()) {
      var node = walker.currentNode;
      if (!node.nodeValue || node.nodeValue.toLowerCase().indexOf(lower) < 0) continue;
      var parent = node.parentElement;
      if (parent && parent.closest('.find-panel, .code-bar, script, style, .md-snackbar')) continue;
      nodes.push(node);
    }
    var count = 0;
    for (var n = 0; n < nodes.length; n += 1) {
      var textNode = nodes[n];
      var text = textNode.nodeValue || '';
      var folded = text.toLowerCase();
      var frag = doc.createDocumentFragment();
      var cursor = 0;
      var index = folded.indexOf(lower);
      while (index >= 0 && count < 200) {
        if (index > cursor) frag.appendChild(doc.createTextNode(text.slice(cursor, index)));
        var mark = doc.createElement('mark');
        mark.className = 'find-hit';
        mark.textContent = text.slice(index, index + needle.length);
        frag.appendChild(mark);
        count += 1;
        cursor = index + needle.length;
        index = folded.indexOf(lower, cursor);
      }
      if (index >= 0 || count >= 200) {
        if (cursor < text.length) frag.appendChild(doc.createTextNode(text.slice(cursor)));
        textNode.parentNode.replaceChild(frag, textNode);
        continue;
      }
      if (count > 0 || cursor > 0) {
        if (cursor < text.length) frag.appendChild(doc.createTextNode(text.slice(cursor)));
        textNode.parentNode.replaceChild(frag, textNode);
      }
    }
    return count;
  }
  function initFind() {
    var panel = doc.getElementById('find-panel');
    if (!panel) return;
    var input = doc.getElementById('find-input');
    var count = doc.getElementById('find-count');
    var rootEl = doc.querySelector('[data-find-root]') || doc.querySelector('.markdown-body') || doc.querySelector('.source-code');
    var toggle = doc.querySelector('[data-find-toggle]');
    var timer = 0;
    function update() {
      var total = rootEl ? runFind(rootEl, input ? input.value.trim() : '') : 0;
      if (count) count.textContent = total > 0 ? '1/' + total : '0/0';
      var gutter = doc.querySelectorAll('.source-gutter span');
      if (gutter.length) {
        for (var i = 0; i < gutter.length; i += 1) gutter[i].classList.remove('is-target');
        if (total > 0) gutter[Math.min(6, gutter.length - 1)].classList.add('is-target');
      }
    }
    function open() {
      panel.hidden = false;
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
      if (input) { input.focus(); input.select(); if (input.value) update(); }
    }
    function close() {
      panel.hidden = true;
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
      clearFindMarks();
      if (count) count.textContent = '0/0';
    }
    if (toggle) toggle.addEventListener('click', function () { if (panel.hidden) open(); else close(); });
    var closeBtn = panel.querySelector('[data-find-close]');
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (input) {
      input.addEventListener('input', function () {
        window.clearTimeout(timer);
        timer = window.setTimeout(update, 80);
      });
      input.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { event.preventDefault(); close(); }
      });
    }
    doc.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !panel.hidden) close();
    });
    var markStyle = doc.createElement('style');
    markStyle.textContent = 'mark.find-hit { padding: 0 2px; border-radius: 3px; background: var(--md-sys-color-warning-container); color: var(--md-sys-color-on-warning-container); } mark.find-hit.is-active { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }';
    doc.head.appendChild(markStyle);
  }

  /* ---- Media dialog ---- */
  function initMedia() {
    var dialog = doc.getElementById('media-dialog');
    if (!dialog) return;
    var stageImg = dialog.querySelector('.media-stage img');
    var title = dialog.querySelector('.media-title');
    var scaleLabel = dialog.querySelector('.media-scale');
    var zoomed = false;
    function setScale() {
      if (stageImg) stageImg.style.transform = zoomed ? 'scale(1.8)' : 'scale(1)';
      if (scaleLabel) scaleLabel.textContent = zoomed ? '180%' : '100%';
    }
    function open(src, label) {
      if (stageImg) stageImg.setAttribute('src', src);
      if (title) title.textContent = label || '图片预览';
      zoomed = false;
      setScale();
      if (typeof dialog.showModal === 'function') {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }
    function close() {
      if (typeof dialog.close === 'function') {
        if (dialog.open) dialog.close();
      } else dialog.removeAttribute('open');
    }
    doc.addEventListener('click', function (event) {
      var trigger = event.target.closest ? event.target.closest('a.zoom, [data-media-open]') : null;
      if (!trigger) return;
      event.preventDefault();
      var src = trigger.getAttribute('href') || trigger.getAttribute('data-src') || '';
      var img = trigger.querySelector ? trigger.querySelector('img') : null;
      var label = trigger.getAttribute('data-title') || (img && img.alt) || trigger.getAttribute('aria-label') || '图片预览';
      open(src, label);
    });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) close();
    });
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); close(); });
    dialog.addEventListener('click', function (event) {
      var target = event.target.closest ? event.target.closest('[data-media-action]') : null;
      if (!target) return;
      var action = target.getAttribute('data-media-action');
      if (action === 'close') close();
      else if (action === 'zoom') { zoomed = !zoomed; setScale(); }
      else if (action === 'reset') { zoomed = false; setScale(); }
    });
  }

  /* ---- Segmented buttons ---- */
  function initSegmented() {
    doc.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('.segmented button') : null;
      if (!button) return;
      var group = button.parentElement;
      var buttons = group.querySelectorAll('button');
      for (var i = 0; i < buttons.length; i += 1) {
        buttons[i].setAttribute('aria-pressed', buttons[i] === button ? 'true' : 'false');
      }
      var target = button.getAttribute('data-segment');
      var panels = doc.querySelectorAll('[data-segment-panel]');
      for (var j = 0; j < panels.length; j += 1) panels[j].hidden = panels[j].getAttribute('data-segment-panel') !== target;
    });
  }

  /* ---- TOC scroll spy + top buttons ---- */
  function initToc() {
    var links = doc.querySelectorAll('.toc-island .toc-link, .toc-inline .toc-link');
    if (!links.length) return;
    var headings = [];
    for (var i = 0; i < links.length; i += 1) {
      var id = (links[i].getAttribute('href') || '').replace(/^#/, '');
      var el = doc.getElementById(id);
      if (el) headings.push({ id: id, el: el });
    }
    function update() {
      var scroller = doc.querySelector('.content-card');
      var inner = scroller && getComputedStyle(scroller).overflowY === 'auto';
      var offset = inner ? scroller.getBoundingClientRect().top + 76 : 96;
      var active = headings.length ? headings[0].id : '';
      for (var h = 0; h < headings.length; h += 1) {
        if (headings[h].el.getBoundingClientRect().top <= offset) active = headings[h].id;
        else break;
      }
      if (!active) return;
      for (var k = 0; k < links.length; k += 1) {
        links[k].classList.toggle('active', links[k].getAttribute('href') === '#' + active);
      }
      var ticks = doc.querySelectorAll('.toc-tick');
      for (var t = 0; t < ticks.length; t += 1) {
        ticks[t].classList.toggle('is-active', ticks[t].getAttribute('data-target') === active);
      }
    }
    var scroller = doc.querySelector('.content-card');
    if (scroller) scroller.addEventListener('scroll', update, { passive: true });
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    doc.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('.totop-btn, .totop-fab') : null;
      if (!button) return;
      var card = doc.querySelector('.content-card');
      if (card && getComputedStyle(card).overflowY === 'auto') card.scrollTop = 0;
      else window.scrollTo(0, 0);
    });
    update();
  }

  /* ---- Icon catalog ---- */
  function initIcons() {
    var grid = doc.getElementById('icon-grid');
    if (!grid || !window.MDVIEW_ICON_NAMES) return;
    var all = window.MDVIEW_ICON_NAMES;
    var count = doc.getElementById('icon-count');
    var input = doc.getElementById('icon-search');
    var INITIAL = 180;
    function render(names) {
      var fragment = doc.createDocumentFragment();
      var limit = Math.min(names.length, all.length > INITIAL && names.length === all.length ? INITIAL : 240);
      for (var i = 0; i < limit; i += 1) {
        var tile = doc.createElement('button');
        tile.type = 'button';
        tile.className = 'icon-tile';
        tile.setAttribute('data-copy', names[i]);
        tile.setAttribute('data-copy-message', '已复制图标名');
        var icon = doc.createElement('span');
        icon.className = 'icon icon-24';
        icon.textContent = names[i];
        var label = doc.createElement('span');
        label.textContent = names[i];
        tile.appendChild(icon);
        tile.appendChild(label);
        fragment.appendChild(tile);
      }
      grid.textContent = '';
      grid.appendChild(fragment);
      if (count) count.textContent = '显示 ' + limit + ' / ' + names.length + ' 个图标（共 ' + all.length + '）';
    }
    render(all);
    if (input) {
      input.addEventListener('input', function () {
        var query = input.value.trim().toLowerCase();
        if (!query) { render(all); return; }
        var filtered = [];
        for (var i = 0; i < all.length && filtered.length < 240; i += 1) {
          if (all[i].toLowerCase().indexOf(query) >= 0) filtered.push(all[i]);
        }
        render(filtered);
      });
    }
  }

  /* ---- Viewer page ---- */
  function initViewer() {
    var frame = doc.getElementById('viewer-frame');
    if (!frame) return;
    var params = new URLSearchParams(window.location.search);
    var src = params.get('src') || 'pages/doc.html';
    var width = params.get('w') || '390';
    var title = params.get('title') || '页面预览';
    var titleEl = doc.getElementById('viewer-title');
    if (titleEl) titleEl.textContent = title + (width === '390' ? ' · 390px' : ' · 桌面');
    frame.className = width === '390' || width === 'mobile' ? 'viewer-frame-mobile' : 'viewer-frame-desktop';
    frame.setAttribute('title', title + ' 原型预览');
    frame.setAttribute('src', src + '?theme=' + storedTheme());
    var open = doc.getElementById('viewer-open');
    if (open) open.setAttribute('href', src);
    var mobile = doc.getElementById('viewer-mobile');
    var desktop = doc.getElementById('viewer-desktop');
    function setWidth(next) {
      var isMobile = next === 'mobile';
      frame.className = isMobile ? 'viewer-frame-mobile' : 'viewer-frame-desktop';
      var nextParams = new URLSearchParams(window.location.search);
      nextParams.set('w', isMobile ? '390' : 'desktop');
      history.replaceState(null, '', '?' + nextParams.toString());
      if (titleEl) titleEl.textContent = title + (isMobile ? ' · 390px' : ' · 桌面');
    }
    if (mobile) mobile.addEventListener('click', function (event) { event.preventDefault(); setWidth('mobile'); });
    if (desktop) desktop.addEventListener('click', function (event) { event.preventDefault(); setWidth('desktop'); });
    frame.addEventListener('load', notifyViewerFrame);
    setTimeout(notifyViewerFrame, 400);
  }

  initTheme();
  initPopovers();
  initNav();
  initRipple();
  initCopy();
  initFind();
  initMedia();
  initSegmented();
  initToc();
  initIcons();
  initViewer();
})();
