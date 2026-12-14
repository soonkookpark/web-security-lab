// 실습용 부품. server.js가 쓰는 app, db, sessions, wss 등을 만든다. 보통은 고치지 않는다.
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const express = require('express');
const { WebSocketServer } = require('ws');
const { Table, seed } = require('../assets/lab-core.js');

const log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const same = (a, b) => String(a) === String(b);

// ---- 메모리 DB (서버를 끄면 처음 데이터로 돌아간다) ----
const db = {};
Object.keys(seed()).forEach((n) => { db[n] = new Table([]); });
function resetData() {
  const s = seed();
  Object.keys(s).forEach((n) => db[n].reset(s[n]));
  sessions.clear();
}
// 방 멤버만 글을 쓸 수 있다
db.rooms.canPost = async (userId, roomId) => {
  const r = db.rooms._rows.find((x) => same(x.id, roomId));
  return !!r && r.members.some((m) => same(m, userId));
};

// ---- 세션 ----
const smap = new Map();
const sessions = {
  create(userId) { const id = crypto.randomBytes(8).toString('hex'); smap.set(id, { id, userId }); return id; },
  get(sid) { return smap.get(sid) || null; },
  destroy(sid) { return smap.delete(sid); },
  clear() { smap.clear(); }
};
resetData();

function parseCookies(h) {
  const o = {};
  String(h || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i <= 0) return;
    const v = p.slice(i + 1).trim();
    try { o[p.slice(0, i).trim()] = decodeURIComponent(v); } catch { o[p.slice(0, i).trim()] = v; }
  });
  return o;
}

// ---- express 앱 ----
const app = express();
app.use((req, res, next) => {
  res.on('finish', () => { if (!req.path.startsWith('/__lab/')) log(`${req.method} ${req.path} → ${res.statusCode}`); });
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use((req, res, next) => {
  req.body = req.body || {};
  req.cookies = parseCookies(req.headers.cookie);
  req.session = sessions.get(req.cookies.sid);
  next();
});
app.get('/favicon.ico', (req, res) => res.status(204).end());   // 브라우저가 알아서 찾는 탭 아이콘. 없다고 답해 콘솔 404를 없앤다
app.use(express.static(path.join(__dirname, 'public')));

// 실습 전용 들여다보기 창. 실제 서비스에는 절대 두지 않는다.
const labOnly = (req, res, next) => (req.get('x-lab') === '1' ? next() : res.status(404).json({ error: 'not_found' }));
app.get('/__lab/db/:table', labOnly, (req, res) => {
  const t = db[req.params.table];
  if (!t) return res.status(404).json({ error: 'unknown_table' });
  res.json(t._rows);
});
app.post('/__lab/reset', labOnly, (req, res) => { resetData(); res.json({ ok: true }); });

// 같은 메서드+경로가 또 등록되면 경고한다 (LAB_REPLACE=1이면 나중 것이 앞의 것을 대체: 테스트 전용)
const seen = new Set();
['get', 'post', 'patch', 'delete'].forEach((m) => {
  const orig = app[m].bind(app);
  app[m] = (p, ...hs) => {
    if (!hs.length) return orig(p); // app.get('설정이름') 같은 조회
    const key = m.toUpperCase() + ' ' + p;
    if (seen.has(key)) {
      if (process.env.LAB_REPLACE === '1') {
        const st = app.router.stack;
        const i = st.findIndex((l) => l.route && l.route.path === p && l.route.methods[m]);
        if (i >= 0) st.splice(i, 1);
      } else {
        console.warn(`같은 경로가 두 번 등록됐습니다: ${key} — 위쪽 코드가 먼저 실행됩니다. 예전 코드를 지우세요.`);
      }
    }
    seen.add(key);
    return orig(p, ...hs);
  };
});

// ---- WebSocket (/ws) ----
let onConnection = null;
const clients = [];
const wss = {
  on(ev, fn) { if (ev === 'connection') onConnection = fn; },
  get clients() { return clients; },
  verifyOrigin: undefined, // 함수면 연결 때 Origin으로 호출, false면 403
  maxPayload: undefined    // 숫자(바이트)면 넘는 메시지에 close 1009
};

const server = http.createServer(app);
server.on('upgrade', (req, socket, head) => {
  const refuse = (code, text, why) => {
    log('WebSocket 연결 거부: ' + why);
    socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\n\r\n`);
  };
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname !== '/ws') return refuse(404, 'Not Found', 'HTTP 404 (' + pathname + ')');
  if (typeof wss.verifyOrigin === 'function') {
    let ok = false;
    try { ok = wss.verifyOrigin(req.headers.origin); } catch (e) { log('[오류] verifyOrigin: ' + e.message); }
    if (!ok) return refuse(403, 'Forbidden', 'HTTP 403 (Origin ' + req.headers.origin + ')');
  }
  const inner = new WebSocketServer({
    noServer: true, clientTracking: false,
    ...(typeof wss.maxPayload === 'number' ? { maxPayload: wss.maxPayload } : {})
  });
  inner.handleUpgrade(req, socket, head, (ws) => {
    req.cookies = parseCookies(req.headers.cookie);
    req.session = sessions.get(req.cookies.sid);
    ws.userId = req.session ? req.session.userId : null;
    ws.sessionId = req.session ? req.session.id : null;
    // 메시지는 Buffer가 아니라 문자열로 넘긴다
    const on = ws.on.bind(ws);
    ws.on = (ev, fn) => on(ev, ev === 'message' ? (d) => fn(d.toString()) : fn);
    on('error', (e) => log('WebSocket 오류: ' + e.message)); // 너무 큰 메시지 등
    on('close', () => { const i = clients.indexOf(ws); if (i >= 0) clients.splice(i, 1); });
    clients.push(ws);
    log(`WebSocket 연결 user=${ws.userId} origin=${req.headers.origin}`);
    try { if (onConnection) onConnection(ws, req); }
    catch (e) { log('[오류] connection 핸들러: ' + e.message); ws.close(1011, 'error'); }
  });
});

// 방 멤버에게만 보낸다
function broadcast(roomId, obj) {
  const room = db.rooms._rows.find((r) => same(r.id, roomId));
  if (!room) return;
  clients.slice().forEach((ws) => {
    if (ws.readyState === 1 && room.members.some((m) => same(m, ws.userId))) ws.send(JSON.stringify(obj));
  });
}

// ---- 서버 켜기 ----
function start() {
  // 서버 코드는 켤 때 한 번만 읽는다. server.js를 고치고 다시 켜지 않은 실수를 터미널과 404 응답에서 알려 준다.
  const STALE = 'server.js를 고쳤지만 서버를 다시 켜지 않았습니다. 서버 터미널에서 Ctrl+C를 누르고 node server.js 를 다시 실행하세요.';
  let stale = false;
  if (require.main) {
    fs.watchFile(require.main.filename, { interval: 500 }, () => {
      if (!stale) console.warn('\n[알림] ' + STALE + '\n');
      stale = true;
    }).unref();
  }
  app.use((req, res) => res.status(404).json(stale ? { error: 'not_found', hint: STALE } : { error: 'not_found' }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid_json' });
    log('[오류] ' + req.method + ' ' + req.path + ': ' + (err && err.stack || err));
    res.status(500).json({ error: 'internal_error' });
  });
  const port = process.env.PORT || 3000;
  server.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? port + '번 포트를 다른 프로그램이 쓰고 있습니다. 그 프로그램(예: 먼저 켜 둔 node server.js)을 끄고 다시 실행하세요.' : '서버를 켤 수 없습니다: ' + e.message);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => log(`서버가 켜졌습니다: http://localhost:${port} (끄려면 Ctrl+C)`));
}

module.exports = { app, db, sessions, wss, broadcast, log, sleep, start };
