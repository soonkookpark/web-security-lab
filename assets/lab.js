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
  var ICON = {
    play: 'M8 5v14l11-7z',
    check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
    cross: 'M18.3 5.7 12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7l-1.4-1.4L9.2 12 2.9 5.7l1.4-1.4 6.3 6.3 6.3-6.3z',
    upload: 'M5 20h14v-2H5v2zm7-18L5.3 8.7l1.4 1.4L11 5.8V16h2V5.8l4.3 4.3 1.4-1.4L12 2z',
    copy: 'M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z'
  };
  function icon(name) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', ICON[name]);
    svg.appendChild(p);
    return svg;
  }
  // 실습할 곳. 기본은 내 PC의 진짜 서버다. 고른 값은 이 브라우저에 저장한다.
  var MODE_KEY = 'wsl:mode';
  function getMode() { try { return localStorage.getItem(MODE_KEY) === 'page' ? 'page' : 'local'; } catch (e) { return 'local'; } }
  function setMode(m) { document.documentElement.setAttribute('data-lab-mode', m); try { localStorage.setItem(MODE_KEY, m); } catch (e) {} }
  function only(node, where) { node.classList.add('lab-only-' + where); return node; }
  // 복사: 결과는 버튼 글자로 알린다(1.5초). 실패도 숨기지 않는다.
  function copyButton(getText, label, onFail) {
    var timer = null;
    label = label || '복사';
    var b = button(label, false, function (btn) {
      var t = btn.querySelector('.lab-btntext');
      function flash(msg, ms) { t.textContent = msg; clearTimeout(timer); timer = setTimeout(function () { t.textContent = label; }, ms || 1500); }
      function fail() { flash('직접 복사해 주세요', 3000); if (onFail) onFail(); }
      if (!navigator.clipboard || !navigator.clipboard.writeText) { fail(); return; }
      navigator.clipboard.writeText(getText()).then(function () { flash('복사됨'); }, fail);
    }, 'copy');
    b.classList.add('lab-copy');
    b.querySelector('.lab-btntext').setAttribute('aria-live', 'polite');
    return b;
  }
  // 글자 사이에 `코드`를 섞어 쓴다
  function rich(tag, cls, text) {
    var e = el(tag, cls);
    text.split('`').forEach(function (part, i) { e.appendChild(i % 2 ? el('code', '', part) : document.createTextNode(part)); });
    return e;
  }
  // 붙여넣는 방법은 종류마다 페이지에서 처음 한 번만 펼쳐 보이고, 이후에는 접어 둔다
  var shownSteps = {};
  var firstCheck = true;
  function steps(lines, key) {
    var node;
    if (lines.length === 1) node = only(rich('p', 'lab-steps lab-steps-one', lines[0]), 'local');
    else {
      node = only(el('ol', 'lab-steps'), 'local');
      lines.forEach(function (t) { node.appendChild(rich('li', '', t)); });
    }
    if (!shownSteps[key]) { shownSteps[key] = true; return node; }
    var d = only(el('details', 'lab-local'), 'local');
    d.appendChild(el('summary', '', key === 'run' ? '붙여넣는 방법' : '고치는 방법'));
    d.appendChild(node);
    return d;
  }
  function makeModeBox() {
    var box = el('fieldset', 'lab-mode');
    box.appendChild(el('legend', '', '실습할 곳'));
    var seg = el('div', 'lab-seg');
    [['local', '내 PC 서버'], ['page', '이 페이지 안']].forEach(function (o) {
      var lab = el('label');
      var r = el('input');
      r.type = 'radio'; r.name = 'lab-mode'; r.value = o[0]; r.checked = getMode() === o[0];
      r.addEventListener('change', function () { setMode(o[0]); });
      lab.appendChild(r);
      lab.appendChild(el('span', '', o[1]));
      seg.appendChild(lab);
    });
    box.appendChild(seg);
    var local = only(el('details', 'lab-modehelp lab-modefold'), 'local');
    var HELP_KEY = 'wsl:modehelp';
    try { local.open = localStorage.getItem(HELP_KEY) !== 'closed'; } catch (e) { local.open = true; }
    local.addEventListener('toggle', function () { try { localStorage.setItem(HELP_KEY, local.open ? 'open' : 'closed'); } catch (e) {} });
    local.appendChild(el('summary', '', '내 PC 서버로 하는 순서'));
    local.appendChild(rich('p', '', '내 컴퓨터에서 서버를 직접 켜고 한다. 처음이면 아래 링크의 준비부터 한다. 코드 상자는 "2. 해 보기"부터 나오고, "1. 배우기"는 읽기만 하면 된다.'));
    var ol = el('ol');
    ['터미널에서 `local` 폴더로 가서 `node server.js`를 실행한다. "서버가 켜졌습니다"가 나오면 그 창은 그대로 둔다.',
      '브라우저에서 `http://localhost:3000`을 열고 `F12`를 누른 뒤 Console(콘솔) 탭을 고른다.',
      '글을 읽다 보면 어두운 코드 상자가 나온다. 왼쪽 위에 파란 "브라우저" 딱지가 붙은 상자는 브라우저가 서버로 보내는 요청이다. [복사]해서 콘솔에 붙여넣고 Enter를 누른다. 결과는 콘솔에 나온다.',
      '노란 "서버" 딱지가 붙은 상자는 서버 코드다. 콘솔에는 붙여넣지 않는다. 편집기로 `local/server.js` 파일을 열어 거기에 넣고 서버를 껐다 켠다. 상자마다 어디를 고치는지 적혀 있다.'
    ].forEach(function (t) { ol.appendChild(rich('li', '', t)); });
    local.appendChild(ol);
    local.appendChild(rich('p', '', 'Chrome이 붙여넣기를 막으면 콘솔에 `allow pasting`이라고 직접 치고 Enter를 누른 뒤 다시 붙여넣는다. 콘솔에 빨간 `favicon.ico 404`가 보여도 실습과 상관없으니 넘어간다.'));
    var a = el('a', '', '내 PC 서버 준비하기 (처음 한 번)');
    a.href = new URL('../w00-setup.html#local-server', script.src).href;
    var pa = el('p'); pa.appendChild(a); local.appendChild(pa);
    box.appendChild(local);
    box.appendChild(only(el('p', 'lab-modehelp', '설치 없이 이 페이지 안의 가짜 서버로 한다. 블록의 버튼을 누르면 바로 실행되고 결과가 그 아래에 나온다. 인터넷으로는 아무 요청도 나가지 않는다.'), 'page'));
    content.insertBefore(box, content.firstChild);
  }
  // 서버 코드에서 고칠 자리(라우트)를 찾아 낸다: app.get('/api/orders/:id'
  function routesOf(code) {
    return (code.match(/app\.(?:get|post|put|patch|delete)\(\s*['"][^'"]+['"]/g) || []).filter(function (r, i, a) { return a.indexOf(r) === i; });
  }

  // 이 서버 상자가 "지금 server.js에 처음 들어 있던 코드"인가: 같은 절 안의 정답(details.answer)에 서버 상자가 또 있으면 그렇다
  function isStarter(div) {
    if (div.closest('details.answer')) return false;
    for (var n = div.nextElementSibling; n; n = n.nextElementSibling) {
      if (/^H[1-4]$/.test(n.tagName)) return false;
      if (n.tagName === 'DETAILS' && n.classList.contains('answer') && n.querySelector('div.highlighter-rouge.server, section.lab-server')) return true;
    }
    return false;
  }
  // 바로 위 글이 "읽기만 한다"고 한 상자인가 (붙여넣지 않는다)
  function isReadOnly(div) {
    for (var n = div.previousElementSibling; n; n = n.previousElementSibling) {
      if (/^H[1-4]$/.test(n.tagName)) return false;
      if (n.tagName === 'P' && n.textContent.indexOf('읽기만 한다') >= 0) return true;
    }
    return false;
  }

  function allButtons() { return content.querySelectorAll('.lab-btn'); }

  // 작업 하나 실행: 버튼 잠금 -> Worker -> 결과 처리 -> DB 표 갱신
  async function job(btn, busyLabel, msg, done) {
    if (busy) return;
    busy = true;
    var span = btn.querySelector('.lab-btntext');
    var label = span.textContent;
    Array.prototype.forEach.call(allButtons(), function (b) { b.setAttribute('aria-disabled', 'true'); });
    span.textContent = busyLabel;
    btn.setAttribute('aria-busy', 'true');
    var r = await send(msg);
    busy = false;
    span.textContent = label;
    btn.removeAttribute('aria-busy');
    Array.prototype.forEach.call(allButtons(), function (b) { b.removeAttribute('aria-disabled'); });
    if (r.timeout) {
      done({ timeout: true });
      r = await send({ type: 'db' });
    } else done(r);
    if (r.dbs) updateDbs(r.dbs);
  }

  function button(text, primary, onclick, iconName) {
    var b = el('button', 'lab-btn' + (primary ? ' lab-primary' : ''));
    b.type = 'button';
    if (iconName) b.appendChild(icon(iconName));
    b.appendChild(el('span', 'lab-btntext', text));
    b.addEventListener('click', function () { if (b.getAttribute('aria-disabled') !== 'true') onclick(b); });
    return b;
  }

  // ---- 출력 ----
  var DEAD_MSG = '서버가 멈췄습니다. 글 맨 위의 [실습 서버 초기화]를 누르면 다시 켜집니다.';
  var TIMEOUT_TEXT = '5초 안에 끝나지 않아 멈췄습니다. 실습 서버는 처음 상태로 되돌렸습니다. 끝나지 않는 반복문이 없는지 보세요.';

  function line(box, kind, text) { box.appendChild(el('div', 'lab-line lab-k-' + kind, text)); }
  function renderFrame(box, html) {
    var w = el('div', 'lab-render');
    w.appendChild(el('div', 'lab-render-label', '화면에 그려진 모습 (스크립트는 실행되지 않습니다)'));
    var f = el('iframe');
    f.setAttribute('sandbox', '');
    f.title = '미리보기';
    f.srcdoc = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">' + html;
    w.appendChild(f);
    box.appendChild(w);
  }
  function setLog(details, lines) {
    var body = details.querySelector('.lab-logtext');
    body.textContent = (lines && lines.length) ? lines.join('\n') : '서버에 도착한 요청이 없습니다.';
    details.querySelector('summary').textContent = '서버가 남긴 기록 ' + (lines ? lines.length : 0) + '줄';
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
    var head = el('div', 'lab-head');
    head.appendChild(el('span', 'lab-role', isRun ? '브라우저' : '서버'));
    head.appendChild(el('span', 'lab-title', isRun ? '요청 보내기' : '코드 고치기'));
    head.appendChild(only(el('span', 'lab-where', isRun ? 'localhost:3000의 콘솔에서' : 'local/server.js에서'), 'local'));
    var kbd = el('span', 'lab-kbd', 'Ctrl + Enter');
    kbd.setAttribute('aria-hidden', 'true');
    head.appendChild(only(kbd, 'page'));
    sec.appendChild(head);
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
    logs.appendChild(el('summary', '', '서버가 남긴 기록'));
    logs.appendChild(el('div', 'lab-logtext', '아직 없습니다.'));
    var EMPTY = isRun ? '아직 실행하지 않았습니다. 코드를 고쳐도 됩니다.' : '아직 적용하지 않았습니다. 위 코드를 고친 뒤 적용하세요.';
    line(out, 'muted', EMPTY);

    var main = button(isRun ? '실행' : '서버에 적용', true, function (b) {
      job(b, isRun ? '실행 중…' : '적용 중…', { type: isRun ? 'run' : 'apply', code: ta.value }, function (r) {
        out.textContent = '';
        if (r.timeout || r.fatal) { showFatal(out, r); return; }
        if (isRun) {
          r.out.forEach(function (o) { if (o.kind === 'render') renderFrame(out, o.html); else line(out, o.kind, o.text); });
          if (!r.out.length) line(out, 'muted', '출력이 없습니다. console.log(...)로 결과를 찍어 보세요.');
        } else line(out, r.ok ? 'ok' : 'error', r.ok ? '적용했습니다. 이제 위쪽 요청을 다시 실행해 달라진 응답을 보세요.' : r.error);
        if (r.dead) line(out, 'error', DEAD_MSG);
        setLog(logs, r.serverLog);
      });
    }, isRun ? 'play' : 'upload');
    // 처음 코드로 되돌린 뒤에도 방금 쓴 코드를 한 번은 되살릴 수 있다
    var saved = null;
    var reset = button('처음 코드로', false, function (b) {
      var t = b.querySelector('.lab-btntext');
      if (saved !== null) { ta.value = saved; saved = null; t.textContent = '처음 코드로'; }
      else if (ta.value !== original) { saved = ta.value; ta.value = original; t.textContent = '방금 코드 되살리기'; }
      autosize(ta);
    });
    ta.addEventListener('input', function () { if (saved !== null) { saved = null; reset.querySelector('.lab-btntext').textContent = '처음 코드로'; } });
    var actions = el('div', 'lab-actions');
    actions.appendChild(only(main, 'page'));
    actions.appendChild(only(reset, 'page'));
    var copyFail = function () { ta.focus(); ta.select(); };
    actions.appendChild(only(copyButton(function () { return ta.value; }, '복사', copyFail), 'page'));
    head.appendChild(only(copyButton(function () { return ta.value; }, '복사', copyFail), 'local'));
    var routes = isRun ? [] : routesOf(original);
    var find = routes.length
      ? '`Ctrl+F`로 ' + routes.map(function (r) { return '`' + r + '`'; }).join(', ') + ' 를 찾는다.'
      : '아래 코드의 첫 줄과 같은 줄을 `Ctrl+F`로 찾는다.';
    var RESTART = '저장한다. 터미널에서 `Ctrl+C`로 서버를 끄고 `node server.js`로 다시 켠다. "서버가 켜졌습니다"가 다시 나오면 반영된 것이다. 다시 켜면 데이터와 로그인은 처음 상태가 된다.';
    sec.appendChild(steps(isRun ? [
      '[복사]해서 `localhost:3000` 탭의 콘솔(`F12` → Console)에 붙여넣고 Enter를 누른다. 결과는 콘솔에 나온다.'
    ] : isReadOnly(div) ? [
      '이 상자는 읽기만 한다. 같은 코드가 `local/server.js`에 이미 들어 있으니 붙여넣지 않는다. 브라우저 콘솔에도 붙여넣지 않는다.'
    ] : isStarter(div) ? [
      '이 상자는 `local/server.js`에 처음 들어 있던 코드다. 브라우저 콘솔에는 붙여넣지 않는다. 편집기(메모장이나 VS Code)로 `local/server.js` 파일을 연다.',
      find + ' 그 자리에서 글의 "할 일"대로 직접 고친다. 막히면 힌트와 정답을 본다. 앞 주의 수정 때문에 모양이 조금 달라도 괜찮다. 찾아도 없으면 새로 만드는 코드이니 `start();` 줄 바로 위에 넣는다.',
      RESTART
    ] : [
      '이 상자는 서버 코드다. 브라우저 콘솔에는 붙여넣지 않는다. 편집기(메모장이나 VS Code)로 `local/server.js` 파일을 연다.',
      find + ' 그 줄부터 짝이 맞는 `});`까지가 예전 코드다(한 줄짜리면 그 줄 하나다).',
      '예전 코드를 지우고 [복사]한 코드를 그 자리에 붙여넣는다. 찾아도 없으면 새로 만드는 코드다. 파일 맨 아래에 이미 있는 `start();` 줄 바로 위에 붙여넣는다. `start();`는 새로 쓰지 않는다.',
      RESTART
    ], isRun ? 'run' : isReadOnly(div) ? 'readonly' : isStarter(div) ? 'starter' : 'replace'));
    sec.appendChild(actions);
    var outwrap = el('div', 'lab-outwrap');
    outwrap.appendChild(el('span', 'lab-outlabel', isRun ? '출력' : '적용 결과'));
    outwrap.appendChild(out);
    sec.appendChild(only(outwrap, 'page'));
    sec.appendChild(only(logs, 'page'));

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
        p.classList.remove('is-pass', 'is-fail');
        if (r.timeout || r.fatal) { res.classList.add('lab-fail'); res.appendChild(icon('cross')); res.appendChild(el('span', 'lab-reason', r.timeout ? TIMEOUT_TEXT : r.fatal)); return; }
        res.classList.add(r.pass ? 'lab-pass' : 'lab-fail');
        p.classList.add(r.pass ? 'is-pass' : 'is-fail');
        btn.querySelector('.lab-btntext').textContent = '다시 판정';
        // 진행 표시(site.js)가 듣는 이벤트
        document.dispatchEvent(new CustomEvent('lab:check', { detail: { id: id, pass: !!r.pass } }));
        res.appendChild(icon(r.pass ? 'check' : 'cross'));
        var msg = el('span');
        msg.appendChild(el('strong', '', r.pass ? '통과' : '아직 취약'));
        msg.appendChild(el('span', 'lab-reason', ' ' + r.reason + (r.pass ? '' : ' 3번 막기로 돌아가 코드를 고치고 다시 눌러 보세요.')));
        res.appendChild(msg);
      });
    });
    p.appendChild(only(b, 'page'));
    p.appendChild(only(res, 'page'));
    var cmd = 'node check.js ' + id;
    var lo = only(el('div', 'lab-checklocal'), 'local');
    if (firstCheck) lo.appendChild(rich('p', '', '서버를 켜 둔 채 터미널을 하나 더 열고 `local` 폴더에서 아래 명령을 실행한다. "통과"가 나오면 막은 것이고, "아직 취약"이 나오면 3번 막기로 돌아간다.'));
    firstCheck = false;
    var row = el('div', 'lab-cmdrow');
    row.appendChild(el('code', 'lab-cmd', cmd));
    row.appendChild(copyButton(function () { return cmd; }, '명령 복사'));
    var doneT = el('span', 'lab-result');
    doneT.setAttribute('role', 'status');
    row.appendChild(button('통과했다고 표시', false, function () {
      document.dispatchEvent(new CustomEvent('lab:check', { detail: { id: id, pass: true } }));
      doneT.textContent = '진행 상황에 기록했습니다.';
    }));
    row.appendChild(doneT);
    lo.appendChild(row);
    p.appendChild(lo);
  }

  // DB 보기
  function makeDb(p) {
    var table = p.getAttribute('data-table');
    p.classList.add('lab-dbbox');
    var head = el('div', 'lab-dbhead');
    var name = el('span', 'lab-dbname', '서버 DB');
    name.appendChild(el('code', '', table));
    head.appendChild(name);
    head.appendChild(button('새로 고침', false, function (b) { job(b, '불러오는 중…', { type: 'db' }, function () {}); }));
    var wrap = el('div', 'lab-dbwrap');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', table + ' 표');
    wrap.appendChild(el('span', 'lab-muted', '불러오는 중…'));
    p.appendChild(only(head, 'page'));
    p.appendChild(only(wrap, 'page'));
    var q = "console.table(await lab.db('" + table + "'));";
    var dl = only(el('div', 'lab-checklocal'), 'local');
    dl.appendChild(rich('p', '', '서버 DB의 `' + table + '` 표를 보려면 `localhost:3000` 콘솔에 아래 한 줄을 붙여넣는다.'));
    var drow = el('div', 'lab-cmdrow');
    drow.appendChild(el('code', 'lab-cmd', q));
    drow.appendChild(copyButton(function () { return q; }));
    dl.appendChild(drow);
    p.appendChild(dl);
    dbViews.push({ table: table, wrap: wrap, prev: null });
  }
  function cell(v) { return v === undefined ? '' : (typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)); }
  function updateDbs(dbs) {
    dbViews.forEach(function (v) {
      var rows = dbs[v.table];
      v.wrap.textContent = '';
      if (!rows) { v.wrap.appendChild(el('span', 'lab-muted', '표를 불러오지 못했습니다. [새로 고침]을 눌러 보세요.')); return; }
      var prev = v.prev; v.prev = {};
      rows.forEach(function (r) { v.prev[r.id] = r; });
      if (!rows.length) { v.wrap.appendChild(el('span', 'lab-muted', '아직 한 줄도 없습니다. 요청을 보내면 여기에 쌓입니다.')); return; }
      var changed = 0;
      var cols = [];
      rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
      var t = el('table', 'lab-table');
      var tr = el('tr');
      cols.forEach(function (c) { tr.appendChild(el('th', '', c)); });
      t.appendChild(el('thead')).appendChild(tr);
      var tb = el('tbody');
      rows.forEach(function (r) {
        var row = el('tr');
        cols.forEach(function (c) {
          var td = el('td', '', cell(r[c]));
          // 직전에 본 값과 다르거나 새로 생긴 줄이면 표시한다
          if (prev && (!prev[r.id] || cell(prev[r.id][c]) !== cell(r[c]))) { td.className = 'lab-changed'; if (!td.textContent) td.textContent = '(없음)'; td.appendChild(el('span', 'lab-sr', ' (바뀜)')); changed++; }
          row.appendChild(td);
        });
        tb.appendChild(row);
      });
      t.appendChild(tb);
      v.wrap.appendChild(t);
      if (changed) v.wrap.appendChild(el('p', 'lab-dbnote', '● 표시는 방금 바뀐 칸입니다.'));
    });
  }

  // 서버 초기화
  function makeReset(p) {
    p.classList.add('lab-resetbox');
    var st = el('span', 'lab-result');
    st.setAttribute('role', 'status');
    st.setAttribute('aria-live', 'polite');
    p.appendChild(only(rich('span', 'lab-resetlocal', '처음 상태로 되돌리려면 서버 터미널에서 `Ctrl+C`를 누르고 `node server.js`를 다시 실행한다.'), 'local'));
    p.appendChild(only(st, 'page'));
    p.insertBefore(only(button('실습 서버 초기화', false, function (b) {
      job(b, '초기화 중…', { type: 'reset' }, function (r) {
        st.className = 'lab-result';
        st.textContent = (r.timeout || r.fatal) ? (r.timeout ? TIMEOUT_TEXT : r.fatal) : '처음 상태로 되돌렸습니다. 데이터, 서버 코드, 로그인 쿠키가 모두 처음과 같습니다.';
      });
    }), 'page'), p.firstChild);
  }

  // ---- 시작 ----
  setMode(getMode());
  makeModeBox();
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
