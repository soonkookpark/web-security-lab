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

  // 단계 표시: 과정 글의 h2 (2~6개)
  var steps = [];
  var stepsNav = null;
  if (document.body.dataset.group === 'course' && heads.length >= 2 && heads.length <= 6) {
    stepsNav = document.createElement('nav');
    stepsNav.className = 'steps';
    stepsNav.setAttribute('aria-label', '이 주의 단계');
    var sol = document.createElement('ol');
    heads.forEach(function (h, i) {
      if (!h.id) h.id = 'sec-' + (i + 1);
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = '#' + h.id;
      var n = document.createElement('span');
      n.className = 'step-no';
      n.textContent = (i + 1) + '.';
      a.appendChild(n);
      // 제목에 이미 "1. "이 있으면 번호가 두 번 나오지 않게 뗀다
      a.appendChild(document.createTextNode(h.textContent.replace(/^\d+\.\s*/, '')));
      li.appendChild(a);
      sol.appendChild(li);
      steps.push(a);
    });
    stepsNav.appendChild(sol);
    content.insertBefore(stepsNav, content.firstChild);
  }
  var lastStep = -1;

  var top = document.querySelector('.to-top');
  var ticking = false;
  function update() {
    ticking = false;
    var y = window.scrollY;
    if (top) top.hidden = y < 600;
    if (!links.length && !steps.length) return;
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
    steps.forEach(function (a, i) {
      if (i === cur) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
    if (steps.length && cur !== lastStep) {
      lastStep = cur;
      // 현재 단계가 가로 스크롤 안에서 보이게 (페이지는 움직이지 않음)
      var box = stepsNav.firstChild, a = steps[cur];
      if (a.offsetLeft < box.scrollLeft) box.scrollLeft = a.offsetLeft;
      else if (a.offsetLeft + a.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = a.offsetLeft + a.offsetWidth - box.clientWidth;
    }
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
    if (pre.closest('.lab-block')) return;
    pre.tabIndex = 0;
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
    if (t.closest('.lab-block')) return;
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

  // 떠올려 쓰기: 내 답을 저장·복원, 비어 있으면 모범 답 summary에 안내 (열기는 막지 않음)
  content.querySelectorAll('p.recall').forEach(function (q, i) {
    var key = 'wsl:recall:' + location.pathname + ':' + i;
    var ta = document.createElement('textarea');
    ta.className = 'recall-input';
    ta.rows = 3;
    ta.setAttribute('aria-label', '내 답 적기');
    ta.placeholder = '보지 않고 먼저 적어 보세요';
    var saved = store(function (s) { return s.getItem(key); });
    if (saved) ta.value = saved;
    q.parentNode.insertBefore(ta, q.nextSibling);
    var ans = ta.nextElementSibling;
    var sum = ans && ans.matches('details.answer') ? ans.querySelector('summary') : null;
    var note = null;
    if (sum) {
      note = document.createElement('span');
      note.className = 'recall-hint';
      note.textContent = '(먼저 내 답을 적어 보세요)';
      sum.appendChild(note);
    }
    function sync() {
      if (note) note.hidden = ta.value.trim() !== '';
    }
    ta.addEventListener('input', function () {
      store(function (s) { ta.value ? s.setItem(key, ta.value) : s.removeItem(key); });
      sync();
    });
    sync();
  });
})();

// 진행 표시: lab:check 판정(wsl:pass:<id>)을 저장하고 칩으로 보여 줌
(function () {
  'use strict';
  function store(fn) { try { return fn(window.localStorage); } catch (e) { return null; } }
  function split(v) { return (v || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  function passed(id) { return store(function (s) { return s.getItem('wsl:pass:' + id); }) === '1'; }
  function chip(el, cls, ids, label) {
    var n = ids.filter(passed).length;
    var done = n === ids.length;
    el.className = cls + (done ? ' is-done' : '');
    el.textContent = label(n, done);
    el.setAttribute('aria-label', done ? '판정 ' + ids.length + '개 모두 통과' : '판정 ' + ids.length + '개 중 ' + n + '개 통과');
  }
  var linkChips = [];
  document.querySelectorAll('a[data-checks]').forEach(function (a) {
    var ids = split(a.dataset.checks);
    if (!ids.length) return;
    var c = document.createElement('span');
    c.setAttribute('role', 'img');
    a.appendChild(c);
    linkChips.push({ el: c, ids: ids });
  });
  var all = split(document.body.dataset.allChecks);
  all = all.filter(function (id, i) { return all.indexOf(id) === i; });
  var total = null;
  if (all.length) {
    total = document.createElement('span');
    total.setAttribute('role', 'img');
    var gh = document.querySelector('.site-header .gh-link');
    if (gh) gh.parentNode.insertBefore(total, gh);
    else document.querySelector('.site-header').appendChild(total);
  }
  function render() {
    linkChips.forEach(function (c) {
      chip(c.el, 'progress-chip', c.ids, function (n, done) { return done ? '완료' : n + '/' + c.ids.length; });
    });
    if (total) chip(total, 'progress-chip progress-total', all, function (n) { return '판정 ' + n + '/' + all.length + ' 통과'; });
    home();
    weekDone();
  }

  // 홈: 전체 진행 막대와 "이어서 하기"
  function home() {
    var box = document.getElementById('hero-progress');
    if (!box || !all.length) return;
    var n = all.filter(passed).length;
    var bar = box.querySelector('.pbar');
    bar.setAttribute('aria-valuemax', all.length);
    bar.setAttribute('aria-valuenow', n);
    bar.firstElementChild.style.width = (n / all.length * 100) + '%';
    box.querySelector('.pbar-text').textContent = n === all.length ? '판정 ' + all.length + '개를 모두 통과했습니다.' : '판정 ' + all.length + '개 중 ' + n + '개 통과 (이 브라우저에 저장됩니다)';
    box.hidden = false;
    var next = null;
    document.querySelectorAll('.weeks a').forEach(function (a) {
      a.classList.remove('is-next');
      var ids = split(a.dataset.checks);
      if (!next && ids.length && ids.filter(passed).length < ids.length) next = a;
    });
    var cta = document.getElementById('resume');
    if (n > 0 && next && cta) {
      next.classList.add('is-next');
      cta.href = next.href;
      cta.textContent = '이어서 하기 · ' + next.dataset.week + ' ' + next.dataset.topic;
    }
  }

  // 과정 글 끝: 이번 주 판정이 남았는지 알려 준다
  function weekDone() {
    var box = document.getElementById('week-done');
    if (!box) return;
    var ids = split(box.dataset.checks);
    var n = ids.filter(passed).length, done = n === ids.length;
    box.className = 'week-done' + (done ? ' is-done' : '');
    box.textContent = '';
    var p = document.createElement('p');
    var st = document.createElement('strong');
    st.textContent = done ? '이번 주 판정 ' + ids.length + '개를 모두 통과했습니다' : '이번 주 판정 ' + ids.length + '개 중 ' + n + '개 통과';
    p.appendChild(st);
    p.appendChild(document.createTextNode(done ? '떠올려 쓰기까지 마쳤다면 다음 주로 넘어갑니다.' : '남은 판정을 통과한 뒤 다음 주로 넘어가는 것을 권합니다.'));
    box.appendChild(p);
    if (!done) {
      var h = Array.prototype.filter.call(document.querySelectorAll('.content h2'), function (x) { return /판정/.test(x.textContent); })[0];
      if (h && h.id) { var a = document.createElement('a'); a.className = 'btn'; a.href = '#' + h.id; a.textContent = '판정으로 돌아가기'; box.appendChild(a); }
    }
    box.hidden = false;
  }
  document.addEventListener('lab:check', function (e) {
    var d = e.detail || {};
    if (!d.id) return;
    store(function (s) { d.pass ? s.setItem('wsl:pass:' + d.id, '1') : s.removeItem('wsl:pass:' + d.id); });
    render();
  });
  render();
})();
