/* 실습 실행기 핵심 로직: 가짜 서버 + 가짜 클라이언트. DOM·Worker·네트워크 의존 없음 (UMD). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LabCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ORIGIN = 'http://localhost:3000';
  var HOST = 'localhost:3000';
  var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

  // ---- 기본 서버 코드 (일부러 취약) ----
  var DEFAULT_SERVER = [
    '// ===== 로그인 / 로그아웃 =====',
    "app.post('/api/login', async (req, res) => {",
    '  const { username, password } = req.body;',
    '  const user = await db.users.findOne({ username });',
    '  if (!user || user.password !== password) {',
    "    return res.status(401).json({ error: 'bad_credentials' });",
    '  }',
    "  if (user.disabled) return res.status(403).json({ error: 'account_disabled' });",
    '  const sid = sessions.create(user.id);',
    "  res.cookie('sid', sid);",
    '  res.json({ ok: true });',
    '});',
    '',
    "app.post('/api/logout', (req, res) => {",
    "  res.clearCookie('sid'); // 쿠키만 지운다. 서버 세션은 그대로 남는다",
    '  res.json({ ok: true });',
    '});',
    '',
    '// ===== 내 정보 =====',
    "app.get('/api/me', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const u = await db.users.findById(req.session.userId);',
    '  res.json({ id: u.id, name: u.name, role: u.role, email: u.email });',
    '});',
    '',
    "app.patch('/api/me', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  // 요청 본문을 통째로 반영한다',
    '  const u = await db.users.update(req.session.userId, req.body);',
    '  res.json({ id: u.id, name: u.name, role: u.role, email: u.email });',
    '});',
    '',
    "app.post('/api/me/email', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const u = await db.users.update(req.session.userId, { email: req.body.email });',
    '  res.json({ ok: true, email: u.email });',
    '});',
    '',
    '// ===== 관리자 =====',
    "app.get('/api/admin/users', async (req, res) => {",
    '  const users = await db.users.all();',
    '  res.json(users.map(({ password, ...rest }) => rest));',
    '});',
    '',
    "app.post('/api/admin/users/:id/disable', async (req, res) => {",
    "  if (req.body.role !== 'admin') return res.status(403).json({ error: 'forbidden' });",
    '  const u = await db.users.update(req.params.id, { disabled: true });',
    "  if (!u) return res.status(404).json({ error: 'not_found' });",
    '  res.json({ ok: true });',
    '});',
    '',
    '// ===== 주문 =====',
    "app.get('/api/orders/:id', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const order = await db.orders.findById(req.params.id);',
    "  if (!order) return res.status(404).json({ error: 'not_found' });",
    '  res.json(order);',
    '});',
    '',
    "app.post('/api/orders', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const order = await db.orders.insert({ ...req.body, userId: req.session.userId });',
    '  res.status(201).json(order);',
    '});',
    '',
    "app.delete('/api/orders/:id', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const removed = await db.orders.remove(req.params.id);',
    "  if (!removed) return res.status(404).json({ error: 'not_found' });",
    '  res.json({ ok: true });',
    '});',
    '',
    '// ===== 댓글 =====',
    "app.get('/api/comments', async (req, res) => {",
    '  res.json(await db.comments.all());',
    '});',
    '',
    "app.post('/api/comments', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const c = await db.comments.insert({ userId: req.session.userId, text: req.body.text });',
    '  res.status(201).json(c);',
    '});',
    '',
    '// ===== WebSocket =====',
    "wss.on('connection', (ws, req) => {",
    "  ws.on('message', async (raw) => {",
    '    const msg = JSON.parse(raw);',
    '',
    "    if (msg.type === 'chat.send') {",
    "      if (!ws.userId) return ws.send(JSON.stringify({ type: 'error', code: 'unauthenticated' }));",
    "      broadcast(msg.roomId, { type: 'chat.message', roomId: msg.roomId, from: msg.from ?? ws.userId, text: msg.text });",
    '    }',
    '',
    "    if (msg.type === 'point.grant') {",
    "      if (!ws.userId) return ws.send(JSON.stringify({ type: 'error', code: 'unauthenticated' }));",
    '      const exists = await db.pointGrants.findOne({ requestId: msg.requestId });',
    '      if (!exists) {',
    '        await sleep(30); // 지급 처리에 걸리는 시간',
    '        await db.pointGrants.insert({ requestId: msg.requestId, userId: ws.userId, amount: 100 });',
    '      }',
    "      ws.send(JSON.stringify({ type: 'point.granted', requestId: msg.requestId }));",
    '    }',
    '  });',
    '});',
    ''
  ].join('\n');

  // ---- 유틸 ----
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function same(a, b) { return String(a) === String(b); }
  function errText(e) { return e && e.name ? e.name + ': ' + e.message : String(e); }
  function fmtArg(v) {
    if (typeof v === 'string') return v;
    if (v instanceof Error) return errText(v);
    if (v === undefined) return 'undefined';
    try { return JSON.stringify(v, null, 2); } catch (e) { return String(v); }
  }
  function fmtArgs(a) { return Array.prototype.map.call(a, fmtArg).join(' '); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function rand() { var s = ''; for (var i = 0; i < 4; i++) s += Math.random().toString(16).slice(2, 6).padEnd(4, '0'); return s; }
  function parseCookies(h) {
    var o = {};
    String(h || '').split(';').forEach(function (p) {
      var i = p.indexOf('=');
      if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim();
    });
    return o;
  }
  function guard(code) {
    // 동적 import()는 실제 네트워크를 쓸 수 있어 막는다
    if (/\bimport\s*\(/.test(code)) throw new Error('import()는 쓸 수 없습니다');
  }
  function looseKey(k) { return k === 'id' || /Id$/.test(k); }

  // ---- 가짜 DB ----
  function Table(rows) {
    var t = this;
    t._rows = clone(rows);
    t._uniq = [];
    function match(r, where) {
      return Object.keys(where || {}).every(function (k) { return looseKey(k) ? same(r[k], where[k]) : r[k] === where[k]; });
    }
    t.reset = function (rs) { t._rows = clone(rs); };
    t.all = async function () { return clone(t._rows); };
    t.findById = async function (id) { return clone(t._rows.find(function (r) { return same(r.id, id); })) || null; };
    t.findOne = async function (w) { return clone(t._rows.find(function (r) { return match(r, w); })) || null; };
    t.find = async function (w) { return clone(t._rows.filter(function (r) { return match(r, w); })); };
    t.insert = async function (obj) {
      var row = clone(obj) || {};
      if (row.id === undefined) row.id = t._rows.reduce(function (m, r) { return typeof r.id === 'number' && r.id > m ? r.id : m; }, 0) + 1;
      t._uniq.forEach(function (f) {
        if (row[f] != null && t._rows.some(function (r) { return same(r[f], row[f]); })) {
          var e = new Error('중복 키: ' + f); e.code = 'DUPLICATE_KEY'; throw e;
        }
      });
      t._rows.push(row);
      return clone(row);
    };
    t.update = async function (id, patch) {
      var row = t._rows.find(function (r) { return same(r.id, id); });
      if (!row) return null;
      var keep = row.id;
      Object.assign(row, clone(patch));
      row.id = keep;
      return clone(row);
    };
    t.remove = async function (id) {
      var i = t._rows.findIndex(function (r) { return same(r.id, id); });
      if (i < 0) return false;
      t._rows.splice(i, 1);
      return true;
    };
    t.unique = function (f) { if (t._uniq.indexOf(f) < 0) t._uniq.push(f); };
  }

  function seed() {
    return {
      users: [
        { id: 1, username: 'alice', password: 'alice-pass', name: '앨리스', role: 'user', email: 'alice@example.test', disabled: false },
        { id: 2, username: 'bob', password: 'bob-pass', name: '밥', role: 'user', email: 'bob@example.test' },
        { id: 3, username: 'carol', password: 'carol-pass', name: '캐럴', role: 'admin', email: 'carol@example.test' }
      ],
      products: [{ id: 'p1', name: '키보드', price: 50000 }, { id: 'p2', name: '마우스', price: 20000 }],
      orders: [
        { id: 1001, userId: 1, productId: 'p1', quantity: 1, total: 50000 },
        { id: 1002, userId: 2, productId: 'p2', quantity: 2, total: 40000 }
      ],
      rooms: [{ id: 'room-a', members: [1] }, { id: 'room-b', members: [2] }],
      comments: [],
      pointGrants: []
    };
  }

  // ---- 가짜 서버 ----
  function createServer() {
    var S = { dead: false, logs: [], routes: [], connHandler: null };
    var tables = {};
    var db = {};
    Object.keys(seed()).forEach(function (n) { tables[n] = db[n] = new Table([]); });
    db.rooms.canPost = async function (userId, roomId) {
      var r = db.rooms._rows.find(function (x) { return same(x.id, roomId); });
      return !!r && r.members.some(function (m) { return same(m, userId); });
    };
    S.db = db;

    var smap = new Map();
    var sessions = S.sessions = {
      create: function (userId) { var id = rand(); smap.set(id, { id: id, userId: userId }); return id; },
      get: function (sid) { return smap.get(sid) || null; },
      destroy: function (sid) { return smap.delete(sid); },
      clear: function () { smap.clear(); }
    };

    S.log = function () { S.logs.push(fmtArgs(arguments)); };

    function die(e) {
      if (S.dead) return;
      S.dead = true;
      S.log('[치명적] 처리되지 않은 예외로 서버 프로세스가 중단됐습니다: ' + errText(e));
      wss.clients.slice().forEach(function (w) { w._finish(1006, ''); });
    }

    // 서버 쪽 WebSocket 연결 객체
    function ServerSocket(peer, session) {
      var ws = this;
      ws._h = {}; ws._peer = peer; ws.readyState = 1;
      ws.userId = session ? session.userId : null;
      ws.sessionId = session ? session.id : null;
    }
    ServerSocket.prototype.on = function (ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; };
    ServerSocket.prototype.send = function (s) {
      var peer = this._peer;
      if (this.readyState !== 1) return;
      s = String(s);
      setTimeout(function () { peer.message(s); }, 0);
    };
    ServerSocket.prototype.close = function (code, reason) { this._finish(code || 1000, reason || ''); };
    ServerSocket.prototype._finish = function (code, reason) {
      var ws = this, peer = ws._peer;
      if (ws.readyState === 3) return;
      ws.readyState = 3;
      var i = wss.clients.indexOf(ws);
      if (i >= 0) wss.clients.splice(i, 1);
      (ws._h.close || []).forEach(function (h) { try { h(code, reason); } catch (e) { /* 무시 */ } });
      setTimeout(function () { peer.close(code, reason); }, 0);
    };

    var wss = S.wss = {
      clients: [],
      on: function (ev, fn) { if (ev === 'connection') S.connHandler = fn; },
      verifyOrigin: undefined,
      maxPayload: undefined
    };

    S.connect = function (pathname, headers, cb) {
      function refuse(why) { S.log('WebSocket 연결 거부: ' + why); cb.error(); cb.close(1006, ''); return null; }
      if (S.dead) { cb.error(); cb.close(1006, ''); return null; }
      if (pathname !== '/ws') return refuse('HTTP 404 (' + pathname + ')');
      if (typeof wss.verifyOrigin === 'function') {
        var ok = false;
        try { ok = wss.verifyOrigin(headers.origin); } catch (e) { S.log('[오류] verifyOrigin: ' + errText(e)); }
        if (!ok) return refuse('HTTP 403 (Origin ' + headers.origin + ')');
      }
      var session = sessions.get(parseCookies(headers.cookie).sid);
      var ws = new ServerSocket(cb, session);
      wss.clients.push(ws);
      S.log('WebSocket 연결 user=' + ws.userId + ' origin=' + headers.origin);
      var req = { url: pathname, headers: headers, cookies: parseCookies(headers.cookie), session: session };
      try { if (S.connHandler) S.connHandler(ws, req); }
      catch (e) { S.log('[오류] connection 핸들러: ' + errText(e)); ws._finish(1011, 'error'); return null; }
      cb.open(ws);
      return ws;
    };

    S.receive = function (ws, data) {
      if (S.dead || ws.readyState !== 1) return;
      var max = wss.maxPayload;
      if (typeof max === 'number' && new TextEncoder().encode(data).length > max) {
        S.log('메시지가 maxPayload(' + max + ') 초과 → close 1009');
        ws._finish(1009, 'Message too big');
        return;
      }
      (ws._h.message || []).slice().forEach(function (h) {
        try {
          var r = h(data);
          if (r && typeof r.then === 'function') r.then(null, die);
        } catch (e) { die(e); }
      });
    };

    S.broadcast = function (roomId, obj) {
      var room = db.rooms._rows.find(function (r) { return same(r.id, roomId); });
      if (!room) return;
      wss.clients.slice().forEach(function (ws) {
        if (ws.readyState === 1 && room.members.some(function (m) { return same(m, ws.userId); })) ws.send(JSON.stringify(obj));
      });
    };

    // app.get/post/patch/delete: 같은 메서드+경로는 교체
    var app = S.app = {};
    ['get', 'post', 'patch', 'delete'].forEach(function (m) {
      app[m] = function (path) {
        var hs = Array.prototype.slice.call(arguments, 1);
        if (!hs.length || hs.some(function (h) { return typeof h !== 'function'; })) throw new TypeError('app.' + m + ': 핸들러는 함수여야 합니다');
        var route = { method: m.toUpperCase(), path: String(path), segs: String(path).split('/').filter(Boolean), handlers: hs };
        var i = S.routes.findIndex(function (r) { return r.method === route.method && r.path === route.path; });
        if (i >= 0) S.routes[i] = route; else S.routes.push(route);
      };
    });

    function matchRoute(route, method, pathname) {
      if (route.method !== method) return null;
      var segs = pathname.split('/').filter(Boolean);
      if (segs.length !== route.segs.length) return null;
      var params = {};
      for (var i = 0; i < segs.length; i++) {
        var rs = route.segs[i];
        if (rs[0] === ':') { try { params[rs.slice(1)] = decodeURIComponent(segs[i]); } catch (e) { return null; } }
        else if (rs !== segs[i]) return null;
      }
      return params;
    }

    // 요청 한 건 처리. 서버가 죽었으면 fetch 실패(TypeError)
    S.handle = async function (m) {
      if (S.dead) throw new TypeError('Failed to fetch');
      var cookies = parseCookies(m.headers.cookie);
      var body = {}, ct = m.headers['content-type'] || '';
      var out = { status: 200, headers: {}, cookies: [], body: '', ended: false };
      function finish() { out.ended = true; }
      var res = {
        status: function (n) { out.status = n; return res; },
        json: function (o) {
          if (out.ended) { S.log('[경고] 이미 응답했는데 res.json이 또 호출됐습니다'); return res; }
          out.headers['content-type'] = 'application/json; charset=utf-8';
          out.body = o === undefined ? '' : JSON.stringify(o);
          finish(); return res;
        },
        send: function (x) { return typeof x === 'object' && x !== null ? res.json(x) : res.end(x); },
        end: function (x) {
          if (out.ended) return res;
          out.body = x === undefined ? '' : String(x);
          finish(); return res;
        },
        cookie: function (name, value, o) {
          o = o || {};
          out.cookies.push({ name: name, value: String(value), httpOnly: !!o.httpOnly, sameSite: o.sameSite || '', secure: !!o.secure, maxAge: o.maxAge });
          return res;
        },
        clearCookie: function (name) { out.cookies.push({ name: name, value: '', maxAge: 0, clear: true }); return res; }
      };
      var bad = false;
      if (m.rawBody) {
        if (/x-www-form-urlencoded/.test(ct)) body = Object.fromEntries(new URLSearchParams(m.rawBody));
        else {
          try { var p = JSON.parse(m.rawBody); body = p && typeof p === 'object' ? p : {}; }
          catch (e) { if (/json/.test(ct)) bad = true; }
        }
      }
      var req = {
        method: m.method, path: m.pathname, params: {}, query: m.query, body: body,
        headers: m.headers, cookies: cookies, session: sessions.get(cookies.sid)
      };
      try {
        if (bad) res.status(400).json({ error: 'invalid_json' });
        else {
          var chains = [];
          S.routes.forEach(function (r) { var pm = matchRoute(r, m.method, m.pathname); if (pm) chains.push({ p: pm, hs: r.handlers }); });
          dispatch: for (var ci = 0; ci < chains.length; ci++) {
            req.params = chains[ci].p;
            for (var hi = 0; hi < chains[ci].hs.length; hi++) {
              var advanced = false, nextErr;
              var r = chains[ci].hs[hi](req, res, function (err) { advanced = true; nextErr = err; });
              if (r && typeof r.then === 'function') await r;
              if (out.ended) break dispatch;
              if (nextErr) throw nextErr;
              if (!advanced) throw new Error('핸들러가 응답하지 않았습니다 (res.json 호출을 빠뜨리지 않았나요?)');
            }
          }
          if (!out.ended) res.status(404).json({ error: 'not_found' });
        }
      } catch (e) {
        S.log('[오류] ' + m.method + ' ' + m.pathname + ': ' + errText(e));
        if (!out.ended) { out.status = 500; out.headers['content-type'] = 'application/json; charset=utf-8'; out.body = '{"error":"internal_error"}'; }
      }
      S.log(m.method + ' ' + m.pathname + ' → ' + out.status);
      var sc = out.cookies.map(function (c) {
        var s = c.name + '=' + c.value + '; Path=/';
        if (c.maxAge !== undefined) s += '; Max-Age=' + Math.floor(c.maxAge / 1000);
        if (c.httpOnly) s += '; HttpOnly';
        if (c.sameSite) s += '; SameSite=' + c.sameSite;
        if (c.secure) s += '; Secure';
        return s;
      });
      if (sc.length) out.headers['set-cookie'] = sc.join(', ');
      return { status: out.status, headers: out.headers, setCookies: out.cookies, body: out.body };
    };

    S.runServerCode = async function (code) {
      try {
        guard(code);
        var con = { log: S.log, info: S.log, warn: S.log, error: S.log };
        var fn = new AsyncFunction('app', 'db', 'sessions', 'wss', 'broadcast', 'log', 'sleep', 'console', code);
        await fn(S.app, db, sessions, wss, S.broadcast, S.log, wait, con);
        return { ok: true };
      } catch (e) { return { ok: false, error: errText(e) }; }
    };

    S.resetData = function () {
      var s = seed();
      Object.keys(s).forEach(function (n) { tables[n].reset(s[n]); });
      sessions.clear();
    };
    S.resetAll = function () {
      S.resetData();
      Object.keys(tables).forEach(function (n) { tables[n]._uniq = []; });
      S.routes.length = 0;
      wss.clients.slice().forEach(function (w) { w._finish(1006, ''); });
      S.connHandler = null; wss.verifyOrigin = undefined; wss.maxPayload = undefined;
      S.dead = false; S.logs.length = 0;
      S.runServerCode(DEFAULT_SERVER); // 동기 구간에서 라우트가 모두 등록된다
    };
    S.snapshot = function (t) {
      if (!tables[t]) throw new Error('알 수 없는 표: ' + t);
      return clone(tables[t]._rows);
    };
    S.resetAll();
    return S;
  }

  // ---- 가짜 클라이언트 (쿠키 jar, fetch, WebSocket) ----
  function createClient(S) {
    var C = { origin: ORIGIN, jar: new Map(), sockets: [], onUncaught: null };

    function crossSite() { try { return new URL(C.origin).host !== HOST; } catch (e) { return true; } }
    function cookieString() {
      var cross = crossSite(), now = Date.now(), parts = [];
      C.jar.forEach(function (c, name) {
        if (c.expires && c.expires <= now) { C.jar.delete(name); return; }
        if (cross && /^(lax|strict)$/i.test(c.sameSite || '')) return;
        parts.push(name + '=' + c.value);
      });
      return parts.join('; ');
    }
    function storeCookies(list) {
      list.forEach(function (c) {
        if (c.clear || (c.maxAge !== undefined && c.maxAge <= 0)) C.jar.delete(c.name);
        else C.jar.set(c.name, { value: c.value, httpOnly: c.httpOnly, sameSite: c.sameSite, secure: c.secure, expires: c.maxAge ? Date.now() + c.maxAge : 0 });
      });
    }
    function lowerHeaders(h) {
      var o = {};
      if (!h) return o;
      if (Array.isArray(h)) h.forEach(function (p) { o[String(p[0]).toLowerCase()] = String(p[1]); });
      else if (typeof h.forEach === 'function') h.forEach(function (v, k) { o[String(k).toLowerCase()] = String(v); });
      else Object.keys(h).forEach(function (k) { o[k.toLowerCase()] = String(h[k]); });
      return o;
    }

    C.fetch = async function (url, opts) {
      opts = opts || {};
      var u;
      try { u = new URL(String(url), ORIGIN); } catch (e) { throw new TypeError('Failed to parse URL: ' + url); }
      if (u.origin !== ORIGIN) throw new Error('실습 서버 밖으로는 요청할 수 없습니다: ' + u.origin);
      var method = String(opts.method || 'GET').toUpperCase();
      var h = lowerHeaders(opts.headers);
      var raw = opts.body;
      if (raw !== undefined && raw !== null) {
        if (method === 'GET' || method === 'HEAD') throw new TypeError('Request with GET/HEAD method cannot have body.');
        if (typeof URLSearchParams !== 'undefined' && raw instanceof URLSearchParams) {
          raw = raw.toString();
          if (!h['content-type']) h['content-type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
        } else if (typeof raw !== 'string') raw = String(raw);
        if (!h['content-type']) h['content-type'] = 'text/plain;charset=UTF-8';
      } else raw = undefined;
      var send = opts.credentials !== 'omit';
      if (h.cookie === undefined && send) { var cs = cookieString(); if (cs) h.cookie = cs; }
      h.origin = C.origin;
      h.host = HOST;
      var query = {};
      u.searchParams.forEach(function (v, k) { query[k] = v; });
      var r = await S.handle({ method: method, pathname: u.pathname, query: query, headers: h, rawBody: raw });
      if (send) storeCookies(r.setCookies);
      return {
        status: r.status, ok: r.status >= 200 && r.status < 300, statusText: '', url: u.href,
        headers: { get: function (n) { var v = r.headers[String(n).toLowerCase()]; return v === undefined ? null : v; } },
        text: async function () { return r.body; },
        json: async function () { return JSON.parse(r.body); }
      };
    };

    // 가짜 WebSocket 클래스
    function WS(url) {
      var self = this, u;
      try { u = new URL(String(url)); } catch (e) { throw new SyntaxError("Failed to construct 'WebSocket': invalid URL"); }
      if (u.protocol !== 'ws:' || u.host !== HOST) throw new Error('실습 서버 밖으로는 요청할 수 없습니다: ' + u.origin);
      self.url = u.href; self.readyState = 0; self._l = {}; self._quiet = false; self._sw = null;
      self.onopen = self.onmessage = self.onclose = self.onerror = null;
      C.sockets.push(self);
      setTimeout(function () {
        if (self.readyState !== 0) return;
        var h = { origin: C.origin, host: HOST };
        var cs = cookieString(); if (cs) h.cookie = cs;
        self._sw = S.connect(u.pathname, h, {
          open: function (sw) { self._sw = sw; self.readyState = 1; self._fire('open', {}); },
          message: function (d) { self._fire('message', { data: d }); },
          error: function () { self._fire('error', {}); },
          close: function (code, reason) { self.readyState = 3; self._fire('close', { code: code, reason: reason || '', wasClean: code !== 1006 }); }
        });
      }, 0);
    }
    WS.CONNECTING = 0; WS.OPEN = 1; WS.CLOSING = 2; WS.CLOSED = 3;
    WS.prototype._fire = function (type, evt) {
      if (this._quiet) return;
      evt.type = type; evt.target = this;
      try {
        if (typeof this['on' + type] === 'function') this['on' + type](evt);
        (this._l[type] || []).forEach(function (f) { f.call(this, evt); }, this);
      } catch (e) { if (C.onUncaught) C.onUncaught(e); }
    };
    WS.prototype.addEventListener = function (t, f) { (this._l[t] = this._l[t] || []).push(f); };
    WS.prototype.send = function (d) {
      if (this.readyState === 0) throw new Error('InvalidStateError: 아직 연결 중입니다 (onopen 뒤에 send 하세요)');
      if (this.readyState !== 1) return;
      var sw = this._sw; d = String(d);
      setTimeout(function () { S.receive(sw, d); }, 0);
    };
    WS.prototype.close = function (code, reason) {
      if (this.readyState >= 2) return;
      if (this.readyState === 0) { this.readyState = 3; var s = this; setTimeout(function () { s._fire('close', { code: 1006, reason: '', wasClean: false }); }, 0); return; }
      this.readyState = 2;
      this._sw._finish(code || 1000, reason || '');
    };
    WS.prototype.CONNECTING = 0; WS.prototype.OPEN = 1; WS.prototype.CLOSING = 2; WS.prototype.CLOSED = 3;
    C.WebSocket = WS;

    C.hasLiveSockets = function () { return C.sockets.some(function (s) { return s.readyState < 2; }); };
    C.closeAll = function () {
      C.sockets.forEach(function (s) {
        s._quiet = true;
        if (s._sw) s._sw._finish(1000, '');
        s.readyState = 3;
      });
      C.sockets = [];
    };
    C.cookies = function () {
      var a = [];
      C.jar.forEach(function (c, n) { a.push({ name: n, value: c.value, httpOnly: c.httpOnly, sameSite: c.sameSite, secure: c.secure }); });
      return a;
    };
    C.reset = function () { C.closeAll(); C.jar.clear(); C.origin = ORIGIN; };
    return C;
  }

  // ---- 실습 전체 ----
  function createLab(checks) {
    var S = createServer();
    var page = createClient(S);
    var lab = { defaultServerCode: DEFAULT_SERVER };
    Object.defineProperty(lab, 'dead', { get: function () { return S.dead; } });

    lab.reset = function () { S.resetAll(); page.reset(); };

    lab.apply = async function (code) {
      var mark = S.logs.length;
      if (S.dead) return { ok: false, error: '서버 프로세스가 중단된 상태입니다. [실습 서버 초기화]를 누른 뒤 다시 적용하세요', serverLog: [], dead: true };
      var r = await S.runServerCode(code);
      S.log(r.ok ? '[서버] 코드 적용됨' : '[서버] 코드 적용 실패: ' + r.error);
      return { ok: r.ok, error: r.error, serverLog: S.logs.slice(mark), dead: S.dead };
    };

    lab.db = async function (t) { return S.snapshot(t); };

    lab.run = async function (code) {
      var mark = S.logs.length, out = [];
      function push(kind) { return function () { out.push({ kind: kind, text: fmtArgs(arguments) }); }; }
      var con = { log: push('log'), info: push('info'), warn: push('warn'), error: push('error') };
      var api = {
        cookies: page.cookies,
        setCookie: function (n, v) { page.jar.set(String(n), { value: String(v), httpOnly: false, sameSite: '', secure: false, expires: 0 }); },
        clearCookies: function () { page.jar.clear(); },
        db: lab.db,
        render: function (h) { out.push({ kind: 'render', html: String(h) }); },
        renderText: function (t) { out.push({ kind: 'render', html: '<pre style="white-space:pre-wrap;margin:0;font:inherit">' + esc(t) + '</pre>' }); }
      };
      Object.defineProperty(api, 'origin', { get: function () { return page.origin; }, set: function (v) { page.origin = String(v); }, enumerable: true });
      page.onUncaught = function (e) { out.push({ kind: 'error', text: errText(e) }); };
      try {
        guard(code);
        var fn = new AsyncFunction('fetch', 'WebSocket', 'console', 'lab', 'sleep', code);
        await fn(page.fetch, page.WebSocket, con, api, wait);
      } catch (e) { out.push({ kind: 'error', text: errText(e) }); }
      if (page.hasLiveSockets()) await wait(300); // 늦게 오는 수신 메시지를 모은다
      page.closeAll();
      page.onUncaught = null;
      return { out: out, serverLog: S.logs.slice(mark), dead: S.dead };
    };

    lab.runCheck = async function (id) {
      var chk = (checks || []).filter(function (c) { return c.id === id; })[0];
      if (!chk) return { pass: false, reason: '알 수 없는 판정입니다: ' + id, dead: S.dead };
      if (S.dead) return { pass: false, reason: '서버가 중단돼 있습니다. [실습 서버 초기화]를 누르세요.', dead: true };
      S.resetData(); page.jar.clear();
      var made = [], res;
      var ctx = {
        client: function (origin) { var c = createClient(S); if (origin) c.origin = origin; made.push(c); return c; },
        db: lab.db,
        isDead: function () { return S.dead; }
      };
      try { res = await chk.run(ctx); }
      catch (e) {
        res = { pass: false, reason: e instanceof TypeError && /Failed to fetch/.test(e.message) ? '서버가 응답하지 않습니다 (중단된 것으로 보입니다).' : '판정 중 오류: ' + errText(e) };
      }
      made.forEach(function (c) { c.closeAll(); });
      if (S.dead) { S.dead = false; res.reason += ' (판정 중 서버가 중단되어 다시 시작했습니다.)'; } // 판정이 학습자의 서버 코드를 날리지 않게
      S.resetData();
      return { pass: !!res.pass, reason: res.reason, dead: false };
    };
    lab.reset();
    return lab;
  }

  return { createLab: createLab, DEFAULT_SERVER: DEFAULT_SERVER, Table: Table, seed: seed, createClient: createClient };
});
