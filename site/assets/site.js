// The docs shell. A page ships one empty element per region and this file fills them, so the
// page itself carries only its article. A page declares where it is in `data-page` and how
// deep it sits in `data-root`; every link is built from those two, never from the URL.
//
// No framework, no bundler, no build step: this file is served as it is written.
(function () {
  var html = document.documentElement;
  var root = html.dataset.root || '.';
  var page = html.dataset.page || '';
  var at = function (href) { return root + '/' + href; };

  var ICON = {
    menu: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    system: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>'
  };

  // ---------- theme ----------
  // The choice is stored under one key and applied by a two-line script in <head>, before the
  // body paints, so a stored theme never flashes the other one on load.
  var KEY = 'rqa-theme';
  function stored() {
    try { return localStorage.getItem(KEY) || 'system'; } catch (e) { return 'system'; }
  }
  function apply(choice) {
    try { localStorage.setItem(KEY, choice); } catch (e) { /* private mode: keep the page usable */ }
    if (choice === 'system') html.removeAttribute('data-theme');
    else html.setAttribute('data-theme', choice);
    paintTheme();
  }
  function paintTheme() {
    var seg = document.getElementById('theme-seg');
    if (!seg) return;
    var now = stored();
    var btns = seg.querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-theme') === now ? 'true' : 'false');
    }
  }

  // ---------- header ----------
  function header() {
    var el = document.getElementById('site-header');
    if (!el) return;
    el.innerHTML =
      '<div class="wrap bar">' +
        '<button class="navbtn" type="button" id="navtoggle" aria-expanded="false" aria-controls="sidebar" aria-label="Open navigation">' + ICON.menu + '</button>' +
        '<a class="brand" href="' + at('index.html') + '">' +
          '<img class="mark-light" src="' + at('assets/brand/mark.svg') + '" alt="">' +
          '<img class="mark-dark" src="' + at('assets/brand/mark-dark.svg') + '" alt="">' +
          'RoboTest QA Agents<span class="tag">docs</span>' +
        '</a>' +
        '<span class="spacer"></span>' +
        '<div class="search"><input id="q" type="search" placeholder="Search docs" aria-label="Search the documentation" autocomplete="off"><div id="hits"></div></div>' +
        '<div class="seg" id="theme-seg" role="group" aria-label="Theme">' +
          '<button type="button" data-theme="light" title="Light" aria-label="Light theme">' + ICON.sun + '</button>' +
          '<button type="button" data-theme="dark" title="Dark" aria-label="Dark theme">' + ICON.moon + '</button>' +
          '<button type="button" data-theme="system" title="Follow system" aria-label="Follow system theme">' + ICON.system + '</button>' +
        '</div>' +
      '</div>';
  }

  // ---------- sidebar ----------
  // One list of groups drives every page. A page is marked by comparing its own data-page
  // with the link's target, so nothing in the nav has to know which page is reading it.
  function sidebar() {
    var el = document.getElementById('sidebar');
    if (!el || !window.RQA_NAV) return;
    var out = '<div class="drawer-top"><span>Docs</span><button type="button" id="navclose" aria-label="Close navigation">&times;</button></div>';
    window.RQA_NAV.forEach(function (group) {
      out += '<div class="grp"><p class="lab">' + group.label + '</p>';
      group.links.forEach(function (link) {
        var current = link.slug === page ? ' aria-current="page"' : '';
        var num = link.n ? '<span class="n">' + link.n + '</span>' : '';
        out += '<a href="' + at(link.slug + '.html') + '"' + current + '>' + num + link.title + '</a>';
      });
      out += '</div>';
    });
    el.innerHTML = out;
  }

  // ---------- on this page ----------
  function toc() {
    var el = document.getElementById('toc');
    var main = document.getElementById('main');
    if (!el || !main) return;
    var heads = main.querySelectorAll('h2[id], h3[id]');
    if (heads.length < 2) return;
    var out = '<p class="lab">On this page</p>';
    for (var i = 0; i < heads.length; i++) {
      var h = heads[i];
      out += '<a class="l' + h.tagName.slice(1) + '" href="#' + h.id + '">' + h.textContent + '</a>';
    }
    el.innerHTML = out;
  }

  // ---------- footer ----------
  function footer() {
    var el = document.getElementById('site-footer');
    if (!el) return;
    el.innerHTML =
      '<div class="wrap row">' +
        '<span><img class="mark-light" src="' + at('assets/brand/mark.svg') + '" alt=""><img class="mark-dark" src="' + at('assets/brand/mark-dark.svg') + '" alt="">RoboTest QA Agents, MIT licensed</span>' +
        '<span>Built by the team at <a href="https://robotestai.com">RoboTest AI</a>, a suite that turns requirements into test cases, automation plans and scripts.</span>' +
        '<span class="spacer"></span>' +
        '<a href="' + at('index.html') + '">Docs index</a>' +
      '</div>';
  }

  // ---------- search ----------
  // The index is a separate file, loaded the first time the box is used, so a reader who never
  // searches never downloads it.
  var loading = false;
  function search() {
    var q = document.getElementById('q');
    var hits = document.getElementById('hits');
    if (!q || !hits) return;
    function run() {
      if (!window.RQA_SEARCH) return;
      var v = (q.value || '').toLowerCase().trim();
      hits.innerHTML = '';
      if (v.length < 2) { hits.className = ''; return; }
      var found = [];
      for (var i = 0; i < window.RQA_SEARCH.length && found.length < 6; i++) {
        var p = window.RQA_SEARCH[i];
        var j = p.b.toLowerCase().indexOf(v);
        if (j < 0) continue;
        var s = Math.max(0, j - 45);
        found.push('<a href="' + at(p.u) + '">' + p.t + '</a><p>' + (s > 0 ? '…' : '') +
          p.b.slice(s, j + 70).replace(/</g, '&lt;') + '…</p>');
      }
      hits.innerHTML = found.length ? found.join('') : '<div class="none">No page matches that.</div>';
      hits.className = 'on';
    }
    function load() {
      if (loading || window.RQA_SEARCH) return;
      loading = true;
      var s = document.createElement('script');
      s.src = at('assets/search.js');
      s.onload = run;
      document.body.appendChild(s);
    }
    q.addEventListener('focus', load);
    q.addEventListener('input', function () { load(); run(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== q) { e.preventDefault(); q.focus(); }
      if (e.key === 'Escape') { hits.innerHTML = ''; hits.className = ''; q.blur(); }
    });
    document.addEventListener('click', function (e) {
      if (!hits.contains(e.target) && e.target !== q) { hits.innerHTML = ''; hits.className = ''; }
    });
  }

  // ---------- phone drawer ----------
  function drawer() {
    var btn = document.getElementById('navtoggle');
    var nav = document.getElementById('sidebar');
    if (!btn || !nav) return;
    var scrim = document.createElement('div');
    scrim.className = 'scrim';
    document.body.appendChild(scrim);
    function set(open) {
      nav.classList.toggle('open', open);
      scrim.classList.toggle('on', open);
      document.body.classList.toggle('nav-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      // Focus lands on the page you are already on, not on the close button.
      if (open) { var f = nav.querySelector('a[aria-current="page"]') || nav.querySelector('a'); if (f) f.focus(); }
    }
    btn.addEventListener('click', function () { set(!nav.classList.contains('open')); });
    scrim.addEventListener('click', function () { set(false); });
    var close = document.getElementById('navclose');
    if (close) close.addEventListener('click', function () { set(false); btn.focus(); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) { set(false); btn.focus(); }
    });
  }

  // ---------- copy the install line ----------
  function copy() {
    var b = document.getElementById('copy');
    var c = document.getElementById('oneliner');
    if (!b || !c) return;
    b.addEventListener('click', function () {
      var done = function () {
        b.textContent = 'Copied'; b.dataset.done = '1';
        setTimeout(function () { b.textContent = 'Copy'; b.dataset.done = '0'; }, 1600);
      };
      var text = c.textContent.trim();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
      else {
        var r = document.createRange();
        r.selectNodeContents(c);
        var s = window.getSelection();
        s.removeAllRanges(); s.addRange(r);
        done();
      }
    });
  }

  header();
  sidebar();
  toc();
  footer();
  paintTheme();
  search();
  drawer();
  copy();
  var seg = document.getElementById('theme-seg');
  if (seg) {
    seg.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) apply(b.getAttribute('data-theme'));
    });
  }
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
      if (stored() === 'system') paintTheme();
    });
  }
})();
