// 진짜 서버에 진짜 HTTP/WebSocket으로 판정을 돌린다.
// 사용: node check.js (목록) / node check.js w4-idor / node check.js all
const http = require('http');
const net = require('net');
const WebSocket = require('ws');
const { createClient } = require('../assets/lab-core.js');
const { checks } = require('../assets/lab-checks.js');

const DOWN = '서버가 응답하지 않습니다. 다른 터미널에서 node server.js 로 켜세요.';

function parseSetCookie(line) {
  const [nv, ...attrs] = line.split(';').map((s) => s.trim());
  const i = nv.indexOf('=');
  const c = { name: nv.slice(0, i), value: decodeURIComponent(nv.slice(i + 1)), httpOnly: false, sameSite: '', secure: false };
  for (const a of attrs) {
    const [k, v = ''] = a.split('=');
    const key = k.toLowerCase();
    if (key === 'httponly') c.httpOnly = true;
    else if (key === 'secure') c.secure = true;
    else if (key === 'samesite') c.sameSite = v;
    else if (key === 'max-age') c.maxAge = Number(v) * 1000;
    else if (key === 'expires' && c.maxAge === undefined && Date.parse(v) <= Date.now()) c.clear = true;
  }
  return c;
}

// 가짜 서버 대신 진짜 서버로 보내는 전송 어댑터. st.dead는 서버가 죽은 것 같으면 true.
function transport(base, st) {
  const u = new URL(base);
  const S = {};

  S.handle = (m) => new Promise((resolve, reject) => {
    const headers = { ...m.headers };
    delete headers.host;
    let p = m.pathname;
    const q = new URLSearchParams(m.query).toString();
    if (q) p += '?' + q;
    if (m.rawBody !== undefined) headers['content-length'] = Buffer.byteLength(m.rawBody);
    const req = http.request({ hostname: u.hostname, port: u.port, method: m.method, path: p, headers, agent: false, timeout: 5000 }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const setCookies = (res.headers['set-cookie'] || []).map(parseSetCookie);
        const h = { ...res.headers };
        if (h['set-cookie']) h['set-cookie'] = h['set-cookie'].join(', ');
        resolve({ status: res.statusCode, headers: h, setCookies, body: Buffer.concat(chunks).toString() });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => { if (e.message !== 'timeout') st.dead = true; reject(new TypeError('Failed to fetch')); });
    if (m.rawBody !== undefined) req.write(m.rawBody);
    req.end();
  });

  S.connect = (pathname, headers, cb) => {
    const opts = { headers: headers.cookie ? { cookie: headers.cookie } : {} };
    if (headers.origin) opts.origin = headers.origin;
    const w = new WebSocket('ws://' + u.host + pathname, opts);
    let opened = false;
    const sw = {
      _ws: w,
      _finish(code, reason) {
        try { w.close(code, reason); } catch { w.terminate(); }
      }
    };
    w.on('open', () => { opened = true; cb.open(sw); });
    w.on('message', (d) => cb.message(d.toString()));
    w.on('error', (e) => { if (e.code === 'ECONNREFUSED') st.dead = true; cb.error(); });
    w.on('close', (code, reason) => {
      if (opened && code === 1006) st.dead = true; // 열려 있던 연결이 갑자기 끊김
      cb.close(code, reason.toString());
    });
    return sw;
  };

  S.receive = (sw, data) => { sw._ws.send(data); };
  return S;
}

async function runCheck(id, base = process.env.LAB_URL || 'http://localhost:3000') {
  const chk = checks.find((c) => c.id === id);
  if (!chk) return { pass: false, reason: '알 수 없는 판정입니다: ' + id };
  const st = { dead: false };
  const S = transport(base, st);
  const lab = (method, pathname) => S.handle({ method, pathname, query: {}, headers: { 'x-lab': '1' } });
  const made = [];
  const ctx = {
    client(origin) { const c = createClient(S); if (origin) c.origin = origin; made.push(c); return c; },
    db: async (t) => JSON.parse((await lab('GET', '/__lab/db/' + t)).body),
    isDead: () => st.dead
  };
  try { await lab('POST', '/__lab/reset'); } catch { return { pass: false, down: true, reason: DOWN }; }

  const u = new URL(base);
  const probe = setInterval(() => {
    net.connect(Number(u.port) || 80, u.hostname).on('connect', function () { this.destroy(); }).on('error', () => { st.dead = true; });
  }, 20);
  let res;
  try { res = await chk.run(ctx); }
  catch (e) { res = { pass: false, reason: e instanceof TypeError ? '서버가 응답하지 않습니다 (중단된 것으로 보입니다).' : '판정 중 오류: ' + e }; }
  clearInterval(probe);
  made.forEach((c) => c.closeAll());
  if (st.dead) return { pass: !!res.pass, dead: true, reason: res.reason + ' (판정 중 서버가 중단됐습니다. 터미널의 오류를 확인하고 node server.js 로 다시 켜세요.)' };
  try { await lab('POST', '/__lab/reset'); } catch { /* 무시 */ }
  return { pass: !!res.pass, reason: res.reason };
}

async function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.log('사용: node check.js <판정 이름> 또는 node check.js all\n');
    checks.forEach((c) => console.log('  ' + c.id.padEnd(16) + c.title));
    return 0;
  }
  const list = arg === 'all' ? checks : checks.filter((c) => c.id === arg);
  if (!list.length) { console.log('알 수 없는 판정입니다: ' + arg + ' (목록은 node check.js)'); return 1; }
  let fail = 0;
  for (const c of list) {
    const r = await runCheck(c.id);
    if (r.down) { console.log(r.reason); return 1; }
    console.log(`[${c.id}] ${c.title}\n  ${r.pass ? '통과' : '아직 취약'} — ${r.reason}`);
    if (!r.pass) fail++;
    if (r.dead) { console.log('서버가 중단돼 나머지 판정을 멈춥니다.'); return 1; }
  }
  if (list.length > 1) console.log(`\n${list.length - fail}/${list.length} 통과`);
  return fail ? 1 : 0;
}

module.exports = { runCheck, ids: checks.map((c) => c.id) };
if (require.main === module) main().then((c) => process.exit(c));
