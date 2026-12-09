/* 실습 실행기 UI: 글 속 코드 블록을 편집·실행 가능한 블록으로 바꾼다. 서버는 Worker 안의 가짜 서버. */
(function () {
  'use strict';

  var content = document.querySelector('.content') || document.body;
  var els = content.querySelectorAll('div.highlighter-rouge.run, div.highlighter-rouge.server, p.lab-check, p.lab-db, p.lab-reset');
  if (!els.length) return;

  var script = document.currentScript || document.querySelector('script[src*="lab.js"]');
  var workerUrl = new URL('lab-worker.js', script.src).href;
  var TIMEOUT_MS = 5000;

  // ---- Worker 통신 (한 번에 한 작업) ----
  var worker = null, pending = null, seq = 0, busy = false, startError = '';
  var dbViews = [];

  function startWorker() {
    try {
      worker = new Worker(workerUrl);
      worker.onmessage = function (e) {
        if (pending && e.data.id === pending.id) { clearTimeout(pending.t); var p = pending; pending = null; p.resolve(e.data); }
      };
      worker.onerror = function (e) {
        if (pending) { clearTimeout(pending.t); var p = pending; pending = null; p.resolve({ fatal: 'Worker 오류: ' + (e.message || '알 수 없음') }); }
      };
    } catch (err) { worker = null; startError = String(err && err.message || err); }
  }

  function send(msg) {
    return new Promise(function (resolve) {
      if (!worker) { resolve({ fatal: '실습 서버를 시작할 수 없습니다: ' + startError }); return; }
      msg.id = ++seq;
      msg.tables = dbViews.map(function (v) { return v.table; }).filter(function (t, i, a) { return a.indexOf(t) === i; });
      var t = setTimeout(function () {
        // 무한 루프 등: Worker를 버리고 새로 만든다 (서버 상태는 기본값으로 돌아감)
        worker.terminate(); startWorker(); pending = null;
        resolve({ timeout: true });
      }, TIMEOUT_MS);
      pending = { id: msg.id, resolve: resolve, t: t };
      worker.postMessage(msg);
    });
  }

  // ---- 공통 ----
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function allButtons() { return content.querySelectorAll('.lab-btn'); }

  // 작업 하나 실행: 버튼 잠금 -> Worker -> 결과 처리 -> DB 표 갱신
  async function job(btn, busyLabel, msg, done) {
    if (busy) return;
    busy = true;
    var label = btn.textContent;
    Array.prototype.forEach.call(allButtons(), function (b) { b.setAttribute('aria-disabled', 'true'); });
    btn.textContent = busyLabel;
    var r = await send(msg);
    busy = false;
    btn.textContent = label;
    Array.prototype.forEach.call(allButtons(), function (b) { b.removeAttribute('aria-disabled'); });
    if (r.timeout) {
      done({ timeout: true });
      r = await send({ type: 'db' });
    } else done(r);
    if (r.dbs) updateDbs(r.dbs);
  }

  function button(text, primary, onclick) {
    var b = el('button', 'lab-btn' + (primary ? ' lab-primary' : ''), text);
    b.type = 'button';
    b.addEventListener('click', function () { if (b.getAttribute('aria-disabled') !== 'true') onclick(b); });
    return b;
  }

  // ---- 출력 ----
  var DEAD_MSG = '서버 프로세스가 중단됐습니다. [실습 서버 초기화]를 누르세요';
  var TIMEOUT_TEXT = '시간이 초과되어 실습 서버를 초기화했습니다';

  function line(box, kind, text) { box.appendChild(el('div', 'lab-line lab-k-' + kind, text)); }
  function renderFrame(box, html) {
    var w = el('div', 'lab-render');
    w.appendChild(el('div', 'lab-render-label', '미리보기 (스크립트 실행 안 됨)'));
    var f = el('iframe');
    f.setAttribute('sandbox', '');
    f.title = '미리보기';
    f.srcdoc = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">' + html;
    w.appendChild(f);
    box.appendChild(w);
  }
  function setLog(details, lines) {
    var body = details.querySelector('.lab-logtext');
    body.textContent = (lines && lines.length) ? lines.join('\n') : '(로그 없음)';
    details.querySelector('summary').textContent = '서버 로그 (' + (lines ? lines.length : 0) + '줄)';
  }
  function showFatal(box, r) { box.textContent = ''; line(box, 'error', r.timeout ? TIMEOUT_TEXT : r.fatal); }

  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; }

  // 코드 블록 -> 편집기 블록
  function sourceOf(div) {
    var code = div.querySelector('code') || div;
    return code.textContent.replace(/\n$/, '');
  }
  function makeBlock(div, kind) {
    var isRun = kind === 'run';
    var original = sourceOf(div);
    var sec = el('section', 'lab-block ' + (isRun ? 'lab-run' : 'lab-server'));
    sec.appendChild(el('p', 'lab-label', isRun ? '요청 보내기 — 내 브라우저 역할' : '서버 코드 — 고쳐 보는 곳'));
    var ta = el('textarea', 'lab-editor');
    ta.value = original;
    ta.spellcheck = false;
    ta.setAttribute('wrap', 'off');
    ta.setAttribute('autocapitalize', 'off');
    ta.setAttribute('autocomplete', 'off');
    ta.setAttribute('aria-label', isRun ? '요청 코드 (Ctrl+Enter로 실행)' : '서버 코드 (Ctrl+Enter로 적용)');
    ta.rows = Math.max(3, original.split('\n').length);
    ta.addEventListener('input', function () { autosize(ta); });
    sec.appendChild(ta);

    var out = el('div', 'lab-out');
    out.setAttribute('role', 'log');
    out.setAttribute('aria-live', 'polite');
    var logs = el('details', 'lab-log');
    logs.appendChild(el('summary', '', '서버 로그'));
    logs.appendChild(el('div', 'lab-logtext', '(로그 없음)'));

    var main = button(isRun ? '실행' : '서버에 적용', true, function (b) {
      job(b, isRun ? '실행 중…' : '적용 중…', { type: isRun ? 'run' : 'apply', code: ta.value }, function (r) {
        out.textContent = '';
        if (r.timeout || r.fatal) { showFatal(out, r); return; }
        if (isRun) {
          r.out.forEach(function (o) { if (o.kind === 'render') renderFrame(out, o.html); else line(out, o.kind, o.text); });
          if (!r.out.length) line(out, 'muted', '(출력 없음)');
        } else line(out, r.ok ? 'ok' : 'error', r.ok ? '적용됨' : r.error);
        if (r.dead) line(out, 'error', DEAD_MSG);
        setLog(logs, r.serverLog);
      });
    });
    var reset = button('처음 코드로', false, function () { ta.value = original; autosize(ta); });
    var actions = el('div', 'lab-actions');
    actions.appendChild(main);
    actions.appendChild(reset);
    sec.appendChild(actions);
    sec.appendChild(out);
    sec.appendChild(logs);

    // Tab은 가로채지 않는다(키보드 사용자가 갇히지 않게). Ctrl+Enter만 실행.
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); main.click(); }
    });
    div.replaceWith(sec);
    autosize(ta);
  }

  // 판정
  function makeCheck(p) {
    var id = p.getAttribute('data-check');
    p.classList.add('lab-checkbox');
    var res = el('span', 'lab-result');
    res.setAttribute('role', 'status');
    res.setAttribute('aria-live', 'polite');
    var b = button('판정하기', true, function (btn) {
      job(btn, '판정 중…', { type: 'check', checkId: id }, function (r) {
        res.className = 'lab-result';
        res.textContent = '';
        if (r.timeout || r.fatal) { res.classList.add('lab-fail'); res.textContent = r.timeout ? TIMEOUT_TEXT : r.fatal; return; }
        res.classList.add(r.pass ? 'lab-pass' : 'lab-fail');
        // 진행 표시(site.js)가 듣는 이벤트
        document.dispatchEvent(new CustomEvent('lab:check', { detail: { id: id, pass: !!r.pass } }));
        res.appendChild(el('strong', '', r.pass ? '통과' : '아직 취약'));
        res.appendChild(document.createTextNode(' — ' + r.reason));
      });
    });
    p.appendChild(b);
    p.appendChild(res);
  }

  // DB 보기
  function makeDb(p) {
    var table = p.getAttribute('data-table');
    p.classList.add('lab-dbbox');
    var head = el('div', 'lab-dbhead');
    head.appendChild(el('span', 'lab-dbname', 'DB 보기: ' + table));
    head.appendChild(button('새로 고침', false, function (b) { job(b, '불러오는 중…', { type: 'db' }, function () {}); }));
    var wrap = el('div', 'lab-dbwrap');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', table + ' 표');
    wrap.appendChild(el('span', 'lab-muted', '불러오는 중…'));
    p.appendChild(head);
    p.appendChild(wrap);
    dbViews.push({ table: table, wrap: wrap });
  }
  function cell(v) { return v === undefined ? '' : (typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)); }
  function updateDbs(dbs) {
    dbViews.forEach(function (v) {
      var rows = dbs[v.table];
      v.wrap.textContent = '';
      if (!rows) { v.wrap.appendChild(el('span', 'lab-muted', '표를 불러오지 못했습니다')); return; }
      if (!rows.length) { v.wrap.appendChild(el('span', 'lab-muted', '(비어 있음)')); return; }
      var cols = [];
      rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
      var t = el('table', 'lab-table');
      var tr = el('tr');
      cols.forEach(function (c) { tr.appendChild(el('th', '', c)); });
      t.appendChild(el('thead')).appendChild(tr);
      var tb = el('tbody');
      rows.forEach(function (r) {
        var row = el('tr');
        cols.forEach(function (c) { row.appendChild(el('td', '', cell(r[c]))); });
        tb.appendChild(row);
      });
      t.appendChild(tb);
      v.wrap.appendChild(t);
    });
  }

  // 서버 초기화
  function makeReset(p) {
    p.classList.add('lab-resetbox');
    var st = el('span', 'lab-result');
    st.setAttribute('role', 'status');
    st.setAttribute('aria-live', 'polite');
    p.appendChild(button('실습 서버 초기화', false, function (b) {
      job(b, '초기화 중…', { type: 'reset' }, function (r) {
        st.className = 'lab-result';
        st.textContent = (r.timeout || r.fatal) ? (r.timeout ? TIMEOUT_TEXT : r.fatal) : '초기화했습니다. 데이터, 서버 코드, 쿠키가 기본 상태입니다.';
      });
    }));
    p.appendChild(st);
  }

  // ---- 시작 ----
  startWorker();
  Array.prototype.forEach.call(els, function (e) {
    if (e.tagName === 'DIV') makeBlock(e, e.classList.contains('server') ? 'server' : 'run');
    else if (e.classList.contains('lab-check')) makeCheck(e);
    else if (e.classList.contains('lab-db')) makeDb(e);
    else makeReset(e);
  });
  if (dbViews.length) {
    busy = true;
    send({ type: 'db' }).then(function (r) { busy = false; if (r.dbs) updateDbs(r.dbs); });
  }
})();
