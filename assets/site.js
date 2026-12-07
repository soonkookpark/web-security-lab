(function () {
  'use strict';
  var content = document.querySelector('.content');
  if (!content) return;

  // 앵커 내비게이션 + 스크롤 스파이
  var heads = Array.prototype.slice.call(content.querySelectorAll('h2'));
  var toc = document.querySelector('.toc');
  var links = [];
  if (toc && heads.length >= 2) {
    var ol = toc.querySelector('ol');
    heads.forEach(function (h, i) {
      if (!h.id) h.id = 'sec-' + (i + 1);
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.textContent;
      li.appendChild(a);
      ol.appendChild(li);
      links.push(a);
    });
    toc.hidden = false;
  }

  var top = document.querySelector('.to-top');
  var ticking = false;
  function update() {
    ticking = false;
    var y = window.scrollY;
    if (top) top.hidden = y < 600;
    if (!links.length) return;
    var cur = 0;
    var atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 2;
    if (atEnd) {
      cur = heads.length - 1;
    } else {
      heads.forEach(function (h, i) {
        if (h.getBoundingClientRect().top <= 100) cur = i;
      });
    }
    links.forEach(function (a, i) {
      if (i === cur) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  window.addEventListener('resize', update);
  update();

  if (top) top.addEventListener('click', function () {
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });

  // 코드 블록 복사 버튼
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    return ok;
  }
  content.querySelectorAll('pre').forEach(function (pre) {
    var wrap = document.createElement('div');
    wrap.className = 'code-wrap';
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.textContent = '복사';
    btn.setAttribute('aria-live', 'polite');
    wrap.appendChild(btn);
    var timer;
    function show(msg) {
      btn.textContent = msg;
      clearTimeout(timer);
      timer = setTimeout(function () { btn.textContent = '복사'; }, 1500);
    }
    btn.addEventListener('click', function () {
      var text = pre.innerText.replace(/\n$/, '');
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(
          function () { show('복사됨'); },
          function () { show(legacyCopy(text) ? '복사됨' : '직접 복사해 주세요'); }
        );
      } else {
        show(legacyCopy(text) ? '복사됨' : '직접 복사해 주세요');
      }
    });
  });

  // 표 가로 스크롤
  content.querySelectorAll('table').forEach(function (t) {
    var w = document.createElement('div');
    w.className = 'table-wrap';
    w.tabIndex = 0;
    w.setAttribute('role', 'region');
    w.setAttribute('aria-label', '표');
    t.parentNode.insertBefore(w, t);
    w.appendChild(t);
  });

  // 체크리스트 (상태는 localStorage에 저장, 실패해도 동작)
  function store(fn) { try { return fn(window.localStorage); } catch (e) { return null; } }
  var boxes = Array.prototype.slice.call(content.querySelectorAll('input.task-list-item-checkbox'));
  var lists = [];
  boxes.forEach(function (box, i) {
    var key = 'wsl:' + location.pathname + ':' + i;
    box.disabled = false;
    if (store(function (s) { return s.getItem(key); }) === '1') box.checked = true;
    box.addEventListener('change', function () {
      store(function (s) { box.checked ? s.setItem(key, '1') : s.removeItem(key); });
      count();
    });
    var list = box.closest('ul, ol');
    if (list && lists.indexOf(list) < 0) lists.push(list);
  });
  var counters = lists.map(function (list) {
    var p = document.createElement('p');
    p.className = 'task-count';
    list.parentNode.insertBefore(p, list);
    return { list: list, el: p };
  });
  function count() {
    counters.forEach(function (c) {
      var all = c.list.querySelectorAll('input.task-list-item-checkbox');
      var done = c.list.querySelectorAll('input.task-list-item-checkbox:checked');
      c.el.textContent = all.length + '개 중 ' + done.length + '개 완료';
    });
  }
  count();
})();
