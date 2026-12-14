// 실행: node tools/follow-test.js [w04 w05 ...]   (local/에서 npm install을 먼저. 인자가 없으면 w00~w12 전부)
// 학습자가 글의 서버 상자를 "글 순서대로, 화면에 적힌 안내 그대로" local/server.js에 적용했을 때
// 서버가 켜지는지, 글이 약속한 결과가 나오는지, 판정이 통과하는지 확인한다.
// (local-test.js는 모범 답을 한꺼번에 LAB_REPLACE=1로 끼워 넣어서 이 문제를 못 본다.)
// local/server.js는 건드리지 않는다. 복사본 local/server.__follow.js만 쓰고 끝에 지운다.
// 종료 코드: 단정(assert)이 하나라도 실패하면 1.
const fs = require('fs');
const net = require('net');
const path = require('path');
const util = require('util');
const vm = require('vm');
const { Writable } = require('stream');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const LOCAL = path.join(ROOT, 'local');
const ORIG = fs.readFileSync(path.join(LOCAL, 'server.js'), 'utf8');
const WORK = 'server.__follow.js';
const WORK_PATH = path.join(LOCAL, WORK);
const WS = require(path.join(LOCAL, 'node_modules', 'ws'));
const { runCheck } = require(path.join(LOCAL, 'check.js'));

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PROBLEMS = [];   // { lesson, step, sev, kind, msg }   kind: ASSERT(실패 -> 종료 코드 1) | FLAG(안내 문제)
let cur = { lesson: '', step: '' };
const problem = (kind, sev, msg) => { PROBLEMS.push({ lesson: cur.lesson, step: cur.step, kind, sev, msg }); console.log('  !! [' + kind + ' ' + sev + '] ' + msg); };
const assert = (cond, msg, sev = 'HIGH') => { if (!cond) problem('ASSERT', sev, msg); return cond; };
const flag = (sev, msg) => problem('FLAG', sev, msg);

// ---------- 글에서 단계 뽑기 (lesson-run.js와 같은 정규식 + 줄 번호) ----------
function parseLesson(n) {
  const prefix = 'w' + String(n).padStart(2, '0') + '-';
  const file = fs.readdirSync(ROOT).find((f) => f.startsWith(prefix) && f.endsWith('.md'));
  const md = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
  const re = /```js\n((?:(?!\n```)[\s\S])*)\n```\n\{: \.(run|server)\}|<p class="lab-check" data-check="([^"]+)">|<p class="lab-reset">/g;
  const steps = []; let m;
  while ((m = re.exec(md))) {
    const line = md.slice(0, m.index).split('\n').length;
    if (m[2]) steps.push({ kind: m[2], code: m[1], line });
    else if (m[3]) steps.push({ kind: 'check', id: m[3], line });
    else steps.push({ kind: 'reset', line });
  }
  steps.forEach((s, i) => { s.n = i + 1; });
  return { file, md, steps };
}

// ---------- 코드 훑기: 문자열/주석/정규식/템플릿 밖의 글자만 돌려준다 ----------
function scanCode(src, start, cb) {
  let i = start, depth = 0, last = '';
  const tpl = []; // 템플릿 ${ } 안에 들어갈 때의 중괄호 깊이
  const skipStr = (q) => { i++; while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; } i++; };
  const skipTpl = () => { // 여는 ` 다음부터
    i++;
    while (i < src.length) {
      if (src[i] === '\\') { i += 2; continue; }
      if (src[i] === '`') { i++; return; }
      if (src[i] === '$' && src[i + 1] === '{') { tpl.push(depth); depth++; i += 2; return 'expr'; }
      i++;
    }
  };
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2); i = i < 0 ? src.length : i + 2; continue; }
    if (c === '"' || c === "'") { skipStr(c); last = 'x'; continue; }
    if (c === '`') { skipTpl(); last = 'x'; continue; }
    if (c === '/' && (last === '' || '(,=:[!&|?{};'.includes(last))) { // 정규식 글자
      i++; let cls = false;
      while (i < src.length && (src[i] !== '/' || cls)) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; }
      i++; last = 'x'; continue;
    }
    if (c === '}' && tpl.length && depth - 1 === tpl[tpl.length - 1]) { // 템플릿 ${ } 끝
      depth--; tpl.pop(); i++; if (skipTpl() === 'expr') { /* 중첩 */ } continue;
    }
    if (cb(c, i, depth) === false) return i;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return src.length;
}
// start에서 시작하는 문장 하나의 끝(줄 끝+줄바꿈 포함 위치). 못 찾으면 -1.
function statementEnd(src, start) {
  const head = src.slice(start, start + 40);
  const blockKw = /^(async\s+function|function|class|if|for|while|try)\b/.test(head.trimStart());
  let end = -1, opened = false;
  scanCode(src, start, (c, i, depth) => {
    if ('([{'.includes(c)) opened = true;
    if (c === ';' && depth === 0) { end = i + 1; return false; }
    if (c === '}' && depth === 1 && blockKw) {
      const rest = src.slice(i + 1, src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i));
      if (!/^\s*(\/\/.*)?$/.test(rest)) return; // else/catch/뒤에 더 있음
      end = i + 1; return false;
    }
  });
  if (end < 0) return -1;
  const nl = src.indexOf('\n', end);
  return nl < 0 ? src.length : nl + 1;
}
// 코드 덩어리의 최상위 문장 개수(주석 제외)
function topStatements(code) {
  const out = []; let i = 0;
  while (i < code.length) {
    while (i < code.length && /\s/.test(code[i])) i++;
    if (code.startsWith('//', i)) { i = code.indexOf('\n', i); if (i < 0) break; continue; }
    if (i >= code.length) break;
    const e = statementEnd(code, i);
    if (e < 0) { out.push(code.slice(i).split('\n')[0]); break; }
    out.push(code.slice(i, e).split('\n')[0]);
    i = e;
  }
  return out;
}

// ---------- 학습자 동작 흉내: lab.js의 안내문 그대로 ----------
const routesOf = (code) => (code.match(/app\.(?:get|post|put|patch|delete)\(\s*['"][^'"]+['"]/g) || []).filter((r, i, a) => a.indexOf(r) === i);

function lineStarts(src) { const a = [0]; for (let i = 0; i < src.length; i++) if (src[i] === '\n') a.push(i + 1); return a; }
function startLineIdx(src) { const m = [...src.matchAll(/^start\(\);/gm)]; return m.length ? m[m.length - 1].index : src.length; }

function applyServerBox(W, code) {
  const notes = [], flags = []; // flags: [sev, msg]
  const routes = routesOf(code);
  let out;
  if (routes.length) {
    const regions = []; const missing = [];
    for (const sig of routes) {
      const hits = []; let from = 0, idx;
      while ((idx = W.indexOf(sig, from)) >= 0) { hits.push(idx); from = idx + 1; }
      const ls = W.lastIndexOf('\n', hits[0] - 1) + 1;
      const atLineStart = hits.filter((h) => W.slice(W.lastIndexOf('\n', h - 1) + 1, h).trim() === '');
      if (!hits.length) { missing.push(sig); continue; }
      if (!atLineStart.length) { flags.push(['MEDIUM', sig + ' 는 줄 맨 앞이 아닌 곳(주석 등)에서만 찾아진다']); missing.push(sig); continue; }
      if (atLineStart.length > 1) flags.push(['HIGH', sig + ' 가 server.js에 ' + atLineStart.length + '번 있다. Ctrl+F는 첫 번째만 보여 준다']);
      if (hits.length > atLineStart.length) flags.push(['LOW', sig + ' 가 주석 등 다른 곳에도 나온다 (Ctrl+F가 먼저 거기를 보여 줄 수 있다)']);
      const s = W.lastIndexOf('\n', atLineStart[0] - 1) + 1;
      const e = statementEnd(W, s);
      const mm = /^\}\);.*$/m.exec(W.slice(W.indexOf('\n', s) + 1));
      const naiveEnd = mm ? W.indexOf('\n', s) + 1 + mm.index + mm[0].length + 1 : -1;
      if (e < 0) { flags.push(['BLOCKER', sig + ' 의 짝 맞는 끝을 찾지 못함']); missing.push(sig); continue; }
      if (naiveEnd !== e) flags.push(['MEDIUM', sig + ' 첫 `});`(줄 맨 앞)에서 끊으면 짝 맞는 끝과 다르다: 순진하게 자르면 ' + (naiveEnd < 0 ? '끝을 못 찾음' : '"' + W.slice(s, naiveEnd).split('\n').length + '줄" vs 실제 "' + W.slice(s, e).split('\n').length + '줄"')]);
      regions.push({ sig, s, e });
    }
    if (routes.length > 1) flags.push(['MEDIUM', '상자에 라우트가 ' + routes.length + '개(' + routes.join(', ') + '). 안내문은 "각각 찾아 예전 코드를 지우라"고만 하고 어디에 붙일지는 말하지 않는다. 여기서는 첫 번째 자리에 붙였다고 가정']);
    if (regions.length && missing.length) flags.push(['MEDIUM', '일부 라우트만 찾아짐. 찾은 것: ' + regions.map((r) => r.sig).join(', ') + ' / 못 찾은 것: ' + missing.join(', ')]);
    if (regions.length) {
      regions.sort((a, b) => a.s - b.s);
      let r = W;
      for (const g of regions.slice().reverse()) {
        notes.push('지움: ' + g.sig + ' (' + W.slice(g.s, g.e).trimEnd().split('\n').length + '줄)');
        r = r.slice(0, g.s) + (g === regions[0] ? code.trimEnd() + '\n' : '') + r.slice(g.e);
      }
      // 지운 뒤 빈 줄이 겹치는 것은 학습자도 신경 안 쓴다
      out = r;
      notes.push('붙임: 첫 라우트 자리(' + regions[0].sig + ')');
    } else {
      const at = startLineIdx(W);
      out = W.slice(0, at) + code.trimEnd() + '\n\n' + W.slice(at);
      notes.push('예전 코드 없음 -> start(); 위에 붙임');
    }
  } else {
    const first = code.split('\n')[0];
    const lines = W.split('\n'); const ls = lineStarts(W);
    const hit = lines.findIndex((l) => l.trim() === first.trim());
    const nTop = topStatements(code).length;
    if (first.trim().startsWith('//')) flags.push(['MEDIUM', '첫 줄이 주석(' + first.trim().slice(0, 30) + '…)이라 Ctrl+F로 찾을 코드가 아니다. 찾아지지 않으면 새 코드로 취급됨']);
    if (hit >= 0) {
      let s = ls[hit];
      // 첫 줄이 주석이면 그 아래 첫 코드 문장
      let p = s; while (W.startsWith('//', p) || /^\s*\n/.test(W.slice(p))) { p = W.indexOf('\n', p) + 1; }
      const e = statementEnd(W, p);
      if (e < 0) { flags.push(['BLOCKER', '첫 줄을 찾았지만 덩어리의 끝을 못 찾음']); out = W; }
      else {
        // 첫 문장 말고 다른 최상위 문장이 예전 파일에도 있으면 안내문(첫 덩어리만 지움)으로는 그 줄이 남는다
        const extra = topStatements(code).slice(1).filter((t) => lines.some((l) => l.trim() === t.trim()));
        if (extra.length) flags.push(['HIGH', '상자의 첫 문장 말고 예전 파일에도 있는 문장이 있다(' + extra[0].slice(0, 30) + '…). 안내문은 첫 덩어리만 지우라고 하므로 그 줄이 남는다']);
        notes.push('첫 줄을 찾음 -> 지움(' + W.slice(s, e).trimEnd().split('\n').length + '줄), 그 자리에 붙임');
        out = W.slice(0, s) + code.trimEnd() + '\n' + W.slice(e);
      }
    } else {
      const at = startLineIdx(W);
      out = W.slice(0, at) + code.trimEnd() + '\n\n' + W.slice(at);
      notes.push('첫 줄을 못 찾음 -> 새 코드로 보고 start(); 위에 붙임');
    }
  }
  // 결과 점검
  const startCount = (out.match(/^start\(\);/gm) || []).length;
  if (startCount !== 1) flags.push(['BLOCKER', 'start(); 가 ' + startCount + '개']);
  if (out.slice(out.lastIndexOf('start();') + 8).trim()) flags.push(['BLOCKER', 'start(); 뒤에 코드가 있다']);
  const conn = (out.match(/^wss\.on\('connection'/gm) || []).length;
  if (conn > 1) flags.push(['HIGH', "wss.on('connection') 가 " + conn + "번 있다 (kit.js는 마지막 것만 쓴다)"]);
  for (const sig of routes) { const c = out.split(sig).length - 1; if (c > 1) flags.push(['HIGH', sig + ' 가 파일에 ' + c + '번 있다 (같은 경로 두 번 등록)']); }
  const decl = {};
  for (const m of out.matchAll(/^(?:async\s+)?(?:const|let|function|class)\s+([A-Za-z_$][\w$]*)/gm)) decl[m[1]] = (decl[m[1]] || 0) + 1;
  for (const k of Object.keys(decl)) if (decl[k] > 1) flags.push(['BLOCKER', '`' + k + '` 가 최상위에 ' + decl[k] + '번 선언된다']);
  return { out, notes, flags };
}

// ---------- 서버 프로세스 ----------
const ALL = [];
class Srv {
  constructor(port) { this.port = port; this.child = null; this.log = ''; this.mark = 0; ALL.push(this); }
  up() { return new Promise((r) => net.connect(this.port, '127.0.0.1').on('connect', function () { this.destroy(); r(true); }).on('error', () => r(false))); }
  async stop() {
    if (this.child && this.child.exitCode === null) { const c = this.child; c.kill(); await new Promise((r) => c.once('exit', r)); }
    this.child = null;
  }
  async start() {
    await this.stop();
    this.log = ''; this.mark = 0;
    const c = spawn(process.execPath, [WORK], { cwd: LOCAL, env: { ...process.env, PORT: String(this.port), LAB_REPLACE: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
    this.child = c;
    c.stdout.on('data', (d) => { this.log += d; });
    c.stderr.on('data', (d) => { this.log += d; });
    for (let i = 0; i < 100; i++) {
      if (c.exitCode !== null) break;
      if (this.log.includes('서버가 켜졌습니다') && await this.up()) return { ok: true, log: this.log };
      await wait(50);
    }
    return { ok: false, log: this.log, exited: c.exitCode !== null };
  }
  get alive() { return !!this.child && this.child.exitCode === null; }
  newLog() { const s = this.log.slice(this.mark); this.mark = this.log.length; return s; }
}
// 요청 로그("GET /x → 200")는 빼고 나머지만 보여 준다
const interesting = (s) => s.split('\n').filter((l) => l.trim() && !/^(GET|POST|PATCH|PUT|DELETE) \S+ → \d+$/.test(l)).join('\n');

// ---------- 브라우저 흉내 ----------
const PAGE_ORIGIN = 'http://localhost:3000';   // 글이 말하는 주소. 실제 서버는 다른 포트에서 켜진다
function makeBrowser(srv) {
  const jar = new Map(); // name -> { value, httpOnly }
  const cookieHeader = () => [...jar].map(([k, v]) => k + '=' + v.value).join('; ');
  const toWire = (u) => {
    if (u.startsWith('/')) return 'http://127.0.0.1:' + srv.port + u;
    const x = new URL(u);
    if (x.host === 'localhost:3000') { x.protocol = x.protocol === 'ws:' ? 'ws:' : 'http:'; x.host = '127.0.0.1:' + srv.port; return x.toString(); }
    throw new TypeError('Failed to fetch (실습 서버 밖: ' + x.origin + ')');
  };
  const absorb = (res) => {
    for (const line of res.headers.getSetCookie()) {
      const [nv, ...attrs] = line.split(';').map((s) => s.trim());
      const i = nv.indexOf('=');
      const name = nv.slice(0, i), value = nv.slice(i + 1);
      let httpOnly = false, kill = false;
      for (const a of attrs) {
        const [k, v = ''] = a.split('='); const key = k.toLowerCase();
        if (key === 'httponly') httpOnly = true;
        if (key === 'max-age' && Number(v) <= 0) kill = true;
        if (key === 'expires' && Date.parse(v) <= Date.now()) kill = true;
      }
      if (kill) jar.delete(name); else jar.set(name, { value, httpOnly });
    }
  };
  const bfetch = async (input, init = {}) => {
    const url = toWire(typeof input === 'string' ? input : input.url);
    const method = (init.method || 'GET').toUpperCase();
    const headers = new Headers(init.headers || {});
    if (init.credentials !== 'omit' && jar.size) headers.set('cookie', cookieHeader());
    if (method !== 'GET' && method !== 'HEAD') headers.set('origin', PAGE_ORIGIN);
    const res = await fetch(url, { ...init, headers });
    absorb(res);
    return res;
  };
  class BWebSocket extends WS {
    constructor(url, protocols) {
      super(toWire(String(url)).replace(/^http/, 'ws'), protocols, { headers: jar.size ? { cookie: cookieHeader() } : {}, origin: PAGE_ORIGIN });
    }
  }
  const visibleCookies = () => [...jar].filter(([, v]) => !v.httpOnly);
  const rendered = [];
  const cons = { c: console };
  const lab = {
    cookies() {
      cons.c.info('HttpOnly 쿠키는 여기서 안 보입니다. 개발자 도구의 Application 탭에서 보세요.');
      return visibleCookies().map(([name, v]) => ({ name, value: v.value }));
    },
    setCookie(n, v) { jar.set(encodeURIComponent(n), { value: encodeURIComponent(v), httpOnly: false }); },
    clearCookies() { for (const [k] of visibleCookies()) jar.delete(k); },
    db(t) { return bfetch('/__lab/db/' + t, { headers: { 'x-lab': '1' } }).then((r) => r.json()); },
    render(html) { rendered.push(['html', html]); cons.c.log('[lab.render -> innerHTML] ' + html); },
    renderText(t) { rendered.push(['text', t]); cons.c.log('[lab.renderText -> textContent] ' + t); },
    get origin() { return PAGE_ORIGIN; },
    set origin(v) { cons.c.warn('진짜 브라우저는 출처를 속일 수 없습니다. 터미널에서 node check.js w10-csrf 로 확인하세요'); }
  };
  const document = {
    get cookie() { return visibleCookies().map(([k, v]) => k + '=' + v.value).join('; '); },
    set cookie(s) {
      const [nv, ...attrs] = String(s).split(';').map((x) => x.trim()); const i = nv.indexOf('=');
      const k = nv.slice(0, i);
      if (attrs.some((a) => /^max-age=(0|-)/i.test(a))) { if (!(jar.get(k) || {}).httpOnly) jar.delete(k); } else if (!(jar.get(k) || {}).httpOnly) jar.set(k, { value: nv.slice(i + 1), httpOnly: false });
    },
    getElementById: () => null, createElement: () => ({}), body: {}
  };
  const location = { origin: PAGE_ORIGIN, host: 'localhost:3000', hostname: 'localhost', protocol: 'http:', href: PAGE_ORIGIN + '/' };
  return { cons, jar, fetch: bfetch, WebSocket: BWebSocket, lab, document, location, rendered, closeSockets() {} };
}

// DevTools 콘솔에서는 맨 앞 const/let/function이 다음 상자에도 남는다. 같은 효과를 내도록 최상위 선언을 전역 대입으로 바꾼다.
function consoleify(code) {
  let c = code;
  const fnNames = [];
  c = c.replace(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm, (m, n) => { fnNames.push(n); return m; });
  // let a = 0, b;  ->  a = 0; b = undefined;   (선언만 있는 이름도 DevTools처럼 전역으로 남긴다)
  c = c.replace(/^(?:const|let|var)\s+([^;\n]*,[^;\n]*);$/gm, (m, list) => {
    const one = /^[A-Za-z_$][\w$]*(\s*=\s*[^,()[\]{}'"`]+)?$/;
    const parts = list.split(',').map((s) => s.trim());
    return parts.every((p) => one.test(p)) ? parts.map((p) => (p.includes('=') ? p : p + ' = undefined')).join('; ') + ';' : m;
  });
  c = c.replace(/^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/gm, '$1 =');
  // 구조 분해: const { a, b } = expr;  ->  ({ a, b } = expr);
  let guard = 0, m;
  const re = /^(?:const|let|var)\s+([{[][^=]*?[}\]])\s*=/m;
  while ((m = re.exec(c)) && guard++ < 20) {
    const s = m.index, afterEq = s + m[0].length;
    const e = statementEnd(c, afterEq);
    const endIdx = e < 0 ? c.length : e;
    const stmt = c.slice(afterEq, endIdx).replace(/;\s*$/, '');
    c = c.slice(0, s) + ';(' + m[1] + ' =' + stmt + ');\n' + c.slice(endIdx);
  }
  return (fnNames.length ? fnNames.map((n) => 'globalThis.' + n + ' = ' + n + ';').join('') + '\n' : '') + c;
}

function makeConsole(sink) {
  const mk = (prefix) => new Writable({ write(chunk, _e, cb) { sink.push(...String(chunk).replace(/\n$/, '').split('\n').map((l) => prefix + l)); cb(); } });
  const out = mk(''), err = mk('[경고/오류] ');
  return new console.Console({ stdout: out, stderr: err, inspectOptions: { depth: 6, breakLength: 100, colors: false } });
}

async function runBrowserBox(B, ctx, code, timeoutMs = 30000) {
  const out = []; let error = null, timedOut = false;
  const cons = makeConsole(out);
  ctx.console = cons; B.cons.c = cons;
  const prog = '(async () => {\n' + consoleify(code) + '\n})()';
  let timer;
  try {
    const p = vm.runInContext(prog, ctx);
    await Promise.race([p, new Promise((_, rej) => { timer = setTimeout(() => { timedOut = true; rej(new Error('시간 초과 ' + timeoutMs + 'ms')); }, timeoutMs); })]);
  } catch (e) { error = e; }
  clearTimeout(timer);
  await wait(30); // 마지막 출력이 stream에 들어갈 시간
  return { out, error, timedOut };
}

function newContext(B) {
  const sandbox = { fetch: B.fetch, WebSocket: B.WebSocket, sleep: (ms) => new Promise((r) => setTimeout(r, ms)), lab: B.lab, document: B.document, location: B.location, setTimeout, clearTimeout, setInterval, clearInterval, JSON, Promise, URL, URLSearchParams, Headers, Response, Request, TextEncoder, TextDecoder, structuredClone, performance, Date, Math, encodeURIComponent, decodeURIComponent, btoa, atob, AbortController };
  sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
  return vm.createContext(sandbox);
}

// ---------- 글이 약속한 결과(읽어서 정한 것). 키 "lesson:step" ----------
// shouldError: 그 상자는 오류가 나는 것이 맞다. expect: 콘솔 출력에 이 정규식이 있어야 한다.
const PROMISE = require('./follow-promises.js');

// ---------- 레슨 실행 ----------
async function runLesson(n, port) {
  const { file, md, steps } = parseLesson(n);
  const lname = file.replace('.md', '');
  cur = { lesson: lname, step: '' };
  console.log('\n' + '='.repeat(78) + '\n' + file + '  (단계 ' + steps.length + '개, 포트 ' + port + ')\n' + '='.repeat(78));
  fs.writeFileSync(WORK_PATH, ORIG);
  let W = ORIG;
  const srv = new Srv(port);
  const B = makeBrowser(srv);
  const ctx = newContext(B);
  let serverSeen = 0, ok = true;
  const startServer = async (why) => {
    const r = await srv.start();
    const il = interesting(r.log);
    console.log('   서버 시작(' + why + '): ' + (r.ok ? '켜짐' : '실패') + (il ? '\n' + il.split('\n').map((l) => '     | ' + l).join('\n') : ''));
    if (!r.ok) { assert(false, '서버가 켜지지 않는다 (' + why + ')\n' + r.log.slice(0, 600), 'BLOCKER'); ok = false; }
    if (r.log.includes('같은 경로가 두 번 등록됐습니다')) assert(false, '같은 경로 두 번 등록 경고: ' + (r.log.match(/같은 경로가[^\n]*/) || [''])[0], 'HIGH');
    if (/SyntaxError|ReferenceError|TypeError|Cannot find/.test(r.log)) assert(false, '시작 시 오류: ' + (r.log.match(/\w*Error[^\n]*/) || [''])[0], 'BLOCKER');
    return r.ok;
  };

  if (n === 0) await w00Extras(srv, B, ctx, startServer);
  else await startServer('글 시작');

  for (const s of steps) {
    cur.step = '#' + s.n + ' ' + s.kind + (s.id ? ':' + s.id : '') + ' (줄 ' + s.line + ')';
    const key = n + ':' + s.n;
    const P = PROMISE[key] || {};
    if (s.kind === 'reset') {
      console.log('\n#' + s.n + ' [초기화] (줄 ' + s.line + ') -> 서버 껐다 켜기');
      await startServer('초기화');
    } else if (s.kind === 'server') {
      serverSeen++;
      const first = s.code.split('\n')[0];
      console.log('\n#' + s.n + ' [서버 상자] (줄 ' + s.line + ') ' + first);
      console.log('   안내문이 찾으라는 것: ' + (routesOf(s.code).join(', ') || '(라우트 없음 -> 첫 줄 "' + first.slice(0, 50) + '")'));
      await srv.stop();
      const r = applyServerBox(W, s.code);
      r.notes.forEach((x) => console.log('   · ' + x));
      r.flags.forEach(([sev, m]) => flag(sev, m));
      W = r.out; fs.writeFileSync(WORK_PATH, W);
      const chk = spawnSync(process.execPath, ['--check', WORK], { cwd: LOCAL, encoding: 'utf8' });
      if (chk.status !== 0) console.log('   node --check 실패: ' + (chk.stderr.split('\n').find((l) => /Error/.test(l)) || ''));
      await startServer('적용 후');
    } else if (s.kind === 'run') {
      console.log('\n#' + s.n + ' [브라우저 상자] (줄 ' + s.line + ') ' + s.code.split('\n')[0]);
      if (!srv.alive) { console.log('   (서버가 꺼져 있어 다시 켬)'); await startServer('중단 후 재시작'); }
      srv.newLog();
      // 상자 바로 위 글이 "서버를 일부러 꺼 버린다"고 예고했으면 꺼지는 것이 맞다
      const before = md.split('\n').slice(Math.max(0, s.line - 15), s.line).join('\n');
      const crash = P.crash || /서버를 일부러 (꺼|멈추)/.test(before);
      const r = await runBrowserBox(B, ctx, s.code);
      r.out.forEach((l) => console.log('   > ' + l));
      if (r.error) console.log('   !! 던져진 오류: ' + (r.error && r.error.stack ? r.error.stack.split('\n').slice(0, 2).join(' / ') : r.error));
      const sl = interesting(srv.newLog());
      if (sl) console.log('   (서버 로그)\n' + sl.split('\n').map((l) => '     | ' + l).join('\n'));
      await wait(60);
      if (!srv.alive) {
        console.log('   ** 서버가 이 상자 때문에 꺼졌다 **');
        if (!crash) assert(false, '서버가 예고 없이 꺼졌다', 'HIGH');
        await startServer('죽은 서버 다시 켜기');
      } else if (crash) assert(false, '글은 서버가 꺼진다고 하는데 서버가 살아 있다', 'HIGH');
      const text = r.out.join('\n');
      if (r.timedOut) assert(false, '상자가 멈춰서 끝나지 않는다 (시간 초과)', 'HIGH');
      else if (r.error && !P.shouldError) assert(false, '글이 오류를 예고하지 않았는데 오류: ' + r.error, 'HIGH');
      if (P.shouldError && !r.error) assert(false, '글은 오류가 난다고 하는데 오류가 없다', 'HIGH');
      for (const [re, msg] of [].concat(P.expect || [])) assert(re.test(text), '글의 약속과 다름: ' + msg + '\n       실제 출력: ' + text.replace(/\n/g, ' / ').slice(0, 300), P.sev || 'HIGH');
      for (const [re, msg] of [].concat(P.notExpect || [])) assert(!re.test(text), '글의 약속과 다름: ' + msg + '\n       실제 출력: ' + text.replace(/\n/g, ' / ').slice(0, 300), P.sev || 'HIGH');
    } else if (s.kind === 'check') {
      console.log('\n#' + s.n + ' [판정 ' + s.id + '] (줄 ' + s.line + ')');
      if (!srv.alive) await startServer('판정 전 재시작');
      const r = await runCheck(s.id, 'http://localhost:' + port);
      const want = P.checkFail ? false : serverSeen > 0;
      console.log('   ' + (r.pass ? '통과' : '아직 취약') + ' — ' + r.reason + (r.dead ? ' [서버 중단됨]' : ''));
      assert(r.pass === want, '판정 ' + s.id + ' 기대 ' + (want ? '통과' : '아직 취약') + ' / 실제 ' + (r.pass ? '통과' : '아직 취약') + ' — ' + r.reason, 'BLOCKER');
      if (r.dead || !srv.alive) await startServer('판정 중 죽음 -> 재시작');
    }
  }
  await srv.stop();
  return { W };
}

// ---------- w00: 4번(첫 요청 401) · 5번 절은 일반 단계로 돌고, 여기서는 4번만 따로 ----------
async function w00Extras(srv, B, ctx, startServer) {
  cur.step = '준비 3~4 (서버 켜기, 401 한 줄)';
  console.log('\n[w00 4번 절] 원본 server.js 그대로 켜기');
  const r = await srv.start();
  const il = interesting(r.log);
  console.log('   켜짐=' + r.ok + '  출력: ' + il.replace(/\n/g, ' | '));
  assert(r.ok, '원본 서버가 켜지지 않는다', 'BLOCKER');
  assert(/서버가 켜졌습니다: http:\/\/localhost:\d+/.test(r.log), '"서버가 켜졌습니다: http://localhost:…" 문구가 없다', 'MEDIUM');
  const md = fs.readFileSync(path.join(ROOT, 'w00-setup.md'), 'utf8').replace(/\r\n/g, '\n');
  const line = (md.match(/```text\n\s*(console\.log\(\(await fetch\('\/api\/me'\)\)\.status\))\n\s*```/) || [])[1];
  assert(line, 'w00 4번 절의 console.log 한 줄을 못 찾음');
  const res = await runBrowserBox(B, ctx, line);
  console.log('   콘솔에 붙인 한 줄 -> ' + res.out.join(' / ') + (res.error ? ' 오류:' + res.error : ''));
  assert(res.out.join('').trim() === '401', '준비 4: 글은 401이 나온다고 하는데 실제 ' + res.out.join('/'), 'BLOCKER');
  // 첫 화면과 favicon
  const home = await fetch('http://127.0.0.1:' + srv.port + '/');
  const html = await home.text();
  assert(home.status === 200 && html.includes('웹 보안 실습 서버'), '준비 4: 첫 화면에 "웹 보안 실습 서버"가 없다', 'HIGH');
  const fav = await fetch('http://127.0.0.1:' + srv.port + '/favicon.ico');
  console.log('   / -> ' + home.status + ', /favicon.ico -> ' + fav.status);
  // 표 이름 6개
  const tables = ['users', 'orders', 'products', 'rooms', 'comments', 'pointGrants'];
  for (const t of tables) { const x = await (await B.fetch('/__lab/db/' + t, { headers: { 'x-lab': '1' } })).json(); console.log('   표 ' + t + ': ' + x.length + '행'); assert(Array.isArray(x), '5-4: 표 ' + t + ' 없음'); }
  const bad = await B.fetch('/__lab/db/nothere', { headers: { 'x-lab': '1' } });
  assert(bad.status === 404, '5-4: 없는 표는 404', 'LOW');
  // 계정 3개
  for (const [u, p] of [['alice', 'alice-pass'], ['bob', 'bob-pass'], ['carol', 'carol-pass']]) {
    const lr = await fetch('http://127.0.0.1:' + srv.port + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
    assert(lr.status === 200, '계정표: ' + u + '/' + p + ' 로그인이 안 된다 (' + lr.status + ')', 'HIGH');
  }
  const users = await (await B.fetch('/__lab/db/users', { headers: { 'x-lab': '1' } })).json();
  console.log('   역할: ' + users.map((x) => x.username + '=' + x.role).join(', '));
  assert(users.find((x) => x.username === 'carol').role === 'admin' && users.find((x) => x.username === 'alice').role === 'user', '계정표의 역할이 다르다');
  // check.js 목록, 포트 충돌 문구
  const ls = spawnSync(process.execPath, ['check.js'], { cwd: LOCAL, encoding: 'utf8' });
  assert(/w4-idor/.test(ls.stdout), 'node check.js 목록에 w4-idor가 없다', 'MEDIUM');
  // 같은 포트에 또 켜면 안내 문구
  const dup = spawnSync(process.execPath, [WORK], { cwd: LOCAL, encoding: 'utf8', env: { ...process.env, PORT: String(srv.port) }, timeout: 5000 });
  assert(/번 포트를 다른 프로그램이 쓰고 있습니다/.test(dup.stderr + dup.stdout), '"3000번 포트를 다른 프로그램이…" 안내가 안 나온다', 'MEDIUM');
  console.log('   포트 충돌 안내: ' + (dup.stderr + dup.stdout).trim().slice(0, 80));
  await srv.start();
}

(async function main() {
  process.on('unhandledRejection', (e) => console.log('   (처리 안 된 거부: ' + (e && e.message || e) + ')'));
  process.on('uncaughtException', (e) => console.log('   (처리 안 된 예외: ' + (e && e.message || e) + ')'));
  const want = process.argv.slice(2).map((a) => Number(a.replace(/\D/g, '')));
  const lessons = want.length ? want : [...Array(13).keys()];
  const nothing = [];
  try {
    for (const n of lessons) {
      const before = PROBLEMS.length;
      await runLesson(n, 3100 + n);
      const mine = PROBLEMS.filter((p, i) => i >= before);
      if (!mine.length) nothing.push('w' + String(n).padStart(2, '0'));
    }
  } finally {
    ALL.forEach((x) => x.child && x.child.kill());
    try { fs.unlinkSync(WORK_PATH); } catch { /* */ }
  }
  console.log('\n' + '='.repeat(78) + '\nPROBLEMS (' + PROBLEMS.length + ')\n' + '='.repeat(78));
  PROBLEMS.forEach((p) => console.log('[' + p.kind + ' ' + p.sev + '] ' + p.lesson + ' ' + p.step + '\n    ' + p.msg.replace(/\n/g, '\n    ')));
  console.log('\n문제 없음: ' + (nothing.join(', ') || '(없음)'));
  const asserts = PROBLEMS.filter((p) => p.kind === 'ASSERT').length;
  console.log('단정 실패 ' + asserts + '건, 안내 문제(FLAG) ' + PROBLEMS.filter((p) => p.kind === 'FLAG').length + '건');
  process.exit(asserts ? 1 : 0);
})().catch((e) => { console.log('스크립트 오류', e); try { fs.unlinkSync(WORK_PATH); } catch { /* */ } process.exit(2); });
