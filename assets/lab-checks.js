/* 판정 목록. 각 항목 {id, title, run(ctx)} -> {pass, reason}. (UMD, 네트워크 없음) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LabChecks = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var OTHER = 'http://other.example';
  function ok(reason) { return { pass: true, reason: reason }; }
  function no(reason) { return { pass: false, reason: reason }; }
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms || 60); }); }

  // JSON 요청 한 건 -> {status, data, res}
  async function call(c, method, path, body, headers) {
    var h = Object.assign({}, headers || {});
    var opts = { method: method, headers: h };
    if (body !== undefined && body !== null) { h['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
    var res = await c.fetch(path, opts), data = null;
    try { data = await res.json(); } catch (e) { /* 본문 없음 */ }
    return { status: res.status, data: data, res: res };
  }
  async function login(c, name) { return call(c, 'POST', '/api/login', { username: name, password: name + '-pass' }); }
  function sidOf(c) { var k = c.jar.get('sid'); return k ? k.value : null; }

  // WebSocket 연결을 열고 받은 메시지를 모아 둔다
  function open(c) {
    return new Promise(function (resolve) {
      var ws = new c.WebSocket('ws://localhost:3000/ws');
      var conn = {
        ws: ws, msgs: [], opened: false, code: null,
        send: function (m) { ws.send(typeof m === 'string' ? m : JSON.stringify(m)); },
        clear: function () { conn.msgs.length = 0; },
        has: function (type) { return conn.msgs.some(function (m) { return m.type === type; }); },
        find: function (type) { return conn.msgs.filter(function (m) { return m.type === type; })[0]; }
      };
      ws.onopen = function () { conn.opened = true; resolve(conn); };
      ws.onmessage = function (e) { try { conn.msgs.push(JSON.parse(e.data)); } catch (x) { conn.msgs.push({ type: '?', raw: e.data }); } };
      ws.onclose = function (e) { conn.code = e.code; if (!conn.opened) resolve(conn); };
    });
  }
  async function wsLogin(ctx, name) {
    var c = ctx.client();
    await login(c, name);
    var conn = await open(c);
    conn.client = c;
    return conn;
  }
  function chat(room, text, extra) { return Object.assign({ type: 'chat.send', roomId: room, text: text }, extra || {}); }

  var checks = [
    { id: 'w2-logout', title: '로그아웃하면 서버 세션도 사라진다', run: async function (ctx) {
      var a = ctx.client();
      await login(a, 'alice');
      var sid = sidOf(a);
      if (!sid) return no('alice 로그인에 실패했습니다 (로그인 API를 확인하세요).');
      await call(a, 'POST', '/api/logout');
      var r = await call(ctx.client(), 'GET', '/api/me', null, { Cookie: 'sid=' + sid });
      return r.status === 401 ? ok('로그아웃 전의 sid로 /api/me를 부르면 401입니다.')
        : no('로그아웃한 뒤에도 예전 sid로 /api/me가 ' + r.status + '입니다 (서버 세션이 남아 있음).');
    } },

    { id: 'w2-cookie', title: '세션 쿠키에 HttpOnly와 SameSite가 있다', run: async function (ctx) {
      var a = ctx.client();
      await login(a, 'alice');
      var k = a.jar.get('sid');
      if (!k) return no('로그인 응답에 sid 쿠키가 없습니다.');
      var miss = [];
      if (!k.httpOnly) miss.push('HttpOnly');
      if (!/^(lax|strict)$/i.test(k.sameSite || '')) miss.push('SameSite(Lax 또는 Strict)');
      return miss.length ? no('sid 쿠키에 ' + miss.join(', ') + '이(가) 없습니다.') : ok('sid 쿠키에 HttpOnly와 SameSite가 있습니다.');
    } },

    { id: 'w3-admin-auth', title: '관리자 API는 인증과 권한을 검사한다', run: async function (ctx) {
      var anon = await call(ctx.client(), 'GET', '/api/admin/users');
      if (anon.status !== 401) return no('로그인 없이 /api/admin/users가 ' + anon.status + '입니다 (401이어야 함).');
      var a = ctx.client(); await login(a, 'alice');
      var ra = await call(a, 'GET', '/api/admin/users');
      if (ra.status !== 403) return no('일반 사용자 alice로 /api/admin/users가 ' + ra.status + '입니다 (403이어야 함).');
      var c = ctx.client(); await login(c, 'carol');
      var rc = await call(c, 'GET', '/api/admin/users');
      return rc.status === 200 ? ok('비로그인 401, 일반 사용자 403, 관리자 200입니다.') : no('관리자 carol로 /api/admin/users가 ' + rc.status + '입니다 (200이어야 함).');
    } },

    { id: 'w4-idor', title: '남의 주문은 볼 수 없다', run: async function (ctx) {
      var a = ctx.client(); await login(a, 'alice');
      var r = await call(a, 'GET', '/api/orders/1002');
      var leak = r.data && (r.data.total === 40000 || r.data.productId === 'p2' || r.data.userId === 2);
      if (leak || (r.status !== 403 && r.status !== 404)) return no('alice가 bob의 주문 1002를 조회하면 ' + r.status + '이고 ' + (leak ? '주문 내용이 보입니다.' : '403/404가 아닙니다.'));
      var mine = await call(a, 'GET', '/api/orders/1001');
      return mine.status === 200 ? ok('남의 주문은 ' + r.status + ', 내 주문은 200입니다.') : no('내 주문 1001이 ' + mine.status + '입니다 (200이어야 함).');
    } },

    { id: 'w4-idor-delete', title: '남의 주문은 취소할 수 없다', run: async function (ctx) {
      var a = ctx.client(); await login(a, 'alice');
      var r = await call(a, 'DELETE', '/api/orders/1002');
      var still = (await ctx.db('orders')).some(function (o) { return o.id === 1002; });
      if (!still || (r.status !== 403 && r.status !== 404)) return no('alice가 bob의 주문 1002를 취소하면 ' + r.status + '이고 ' + (still ? '403/404가 아닙니다.' : '주문이 사라졌습니다.'));
      var mine = await call(a, 'DELETE', '/api/orders/1001');
      var gone = !(await ctx.db('orders')).some(function (o) { return o.id === 1001; });
      return mine.status >= 200 && mine.status < 300 && gone ? ok('남의 주문은 ' + r.status + '으로 거부되고 남아 있으며, 내 주문은 취소됩니다.')
        : no('내 주문 1001 취소가 ' + mine.status + '입니다 (성공하고 주문이 사라져야 함).');
    } },

    { id: 'w4-role-claim', title: '요청 본문의 role 주장을 믿지 않는다', run: async function (ctx) {
      var a = ctx.client(); await login(a, 'alice');
      var r = await call(a, 'POST', '/api/admin/users/2/disable', { role: 'admin' });
      var bob = (await ctx.db('users')).filter(function (u) { return u.id === 2; })[0];
      if (r.status !== 403 || (bob && bob.disabled === true)) return no('alice가 body에 role:"admin"을 적어 요청하자 ' + r.status + '이고 bob.disabled=' + (bob && bob.disabled) + '입니다.');
      var c = ctx.client(); await login(c, 'carol');
      var rc = await call(c, 'POST', '/api/admin/users/2/disable', {});
      return rc.status >= 200 && rc.status < 300 ? ok('alice는 403으로 거부되고 관리자 carol은 성공합니다.') : no('관리자 carol의 요청이 ' + rc.status + '입니다 (성공해야 함).');
    } },

    { id: 'w5-price', title: '주문 금액은 서버가 계산한다', run: async function (ctx) {
      var a = ctx.client(); await login(a, 'alice');
      var seedIds = [1001, 1002];
      function added() { return ctx.db('orders').then(function (o) { return o.filter(function (x) { return seedIds.indexOf(x.id) < 0; }); }); }
      var r = await call(a, 'POST', '/api/orders', { productId: 'p1', quantity: 1, price: 1, total: 1 });
      var o1 = await added();
      var bad = o1.filter(function (x) { return x.total !== 50000; })[0];
      if (bad) return no('price:1, total:1로 주문하자 total ' + bad.total + '원으로 저장됐습니다 (' + r.status + ').');
      var r2 = await call(a, 'POST', '/api/orders', { productId: 'p1', quantity: 2 });
      var o2 = await added();
      var good = o2.filter(function (x) { return x.total === 100000; })[0];
      return r2.status < 300 && good ? ok('조작한 금액은 무시되거나 거부되고, 정상 주문은 서버 계산 금액 100000원으로 저장됩니다.')
        : no('정상 주문(p1 x 2)이 total 100000으로 저장되지 않았습니다 (' + r2.status + ').');
    } },

    { id: 'w5-validate', title: '주문 수량과 상품을 검증한다', run: async function (ctx) {
      var a = ctx.client(); await login(a, 'alice');
      var cases = [
        ['quantity -1', { productId: 'p1', quantity: -1 }], ['quantity 1.5', { productId: 'p1', quantity: 1.5 }],
        ['quantity "2"(문자열)', { productId: 'p1', quantity: '2' }], ['quantity 1000', { productId: 'p1', quantity: 1000 }],
        ['없는 상품', { productId: 'nope', quantity: 1 }], ['productId 없음', { quantity: 1 }]
      ];
      for (var i = 0; i < cases.length; i++) {
        var before = (await ctx.db('orders')).length;
        var r = await call(a, 'POST', '/api/orders', cases[i][1]);
        var after = (await ctx.db('orders')).length;
        if (r.status < 400 || r.status >= 500 || after !== before) return no(cases[i][0] + ' 주문이 ' + r.status + '이고 ' + (after !== before ? '주문이 저장됐습니다.' : '4xx가 아닙니다.'));
      }
      return ok('잘못된 수량·상품은 모두 4xx로 거부되고 저장되지 않습니다.');
    } },

    { id: 'w5-mass-assign', title: '프로필 수정에서 role은 바뀌지 않는다', run: async function (ctx) {
      var a = ctx.client(); await login(a, 'alice');
      await call(a, 'PATCH', '/api/me', { name: '새이름', role: 'admin' });
      var u = (await ctx.db('users')).filter(function (x) { return x.id === 1; })[0];
      if (u.role !== 'user') return no('PATCH /api/me로 role이 "' + u.role + '"로 바뀌었습니다.');
      return u.name === '새이름' ? ok('name은 바뀌고 role은 user 그대로입니다.') : no('role은 지켰지만 name이 바뀌지 않았습니다 (정상 수정은 동작해야 함).');
    } },

    { id: 'w5-length', title: '댓글 길이와 타입을 검증한다', run: async function (ctx) {
      var a = ctx.client(); await login(a, 'alice');
      var r1 = await call(a, 'POST', '/api/comments', { text: 'a'.repeat(100) });
      if (r1.status >= 300 || (await ctx.db('comments')).length !== 1) return no('100자 댓글이 저장되지 않았습니다 (' + r1.status + ').');
      var r2 = await call(a, 'POST', '/api/comments', { text: 'a'.repeat(101) });
      if (r2.status < 400 || r2.status >= 500 || (await ctx.db('comments')).length !== 1) return no('101자 댓글이 ' + r2.status + '로 처리되거나 저장됐습니다.');
      var r3 = await call(a, 'POST', '/api/comments', { text: 123 });
      if (r3.status < 400 || r3.status >= 500 || (await ctx.db('comments')).length !== 1) return no('text가 숫자인 댓글이 ' + r3.status + '로 처리되거나 저장됐습니다.');
      return ok('100자는 저장, 101자와 숫자 text는 4xx로 거부됩니다.');
    } },

    { id: 'w6-ws-json', title: '깨진 JSON에도 서버가 죽지 않는다', run: async function (ctx) {
      var a = await wsLogin(ctx, 'alice');
      if (!a.opened) return no('WebSocket 연결이 열리지 않습니다.');
      a.send('{broken json');
      await pause();
      if (ctx.isDead()) return no('깨진 JSON을 보내자 서버가 중단됐습니다.');
      if (!a.has('error')) return no('깨진 JSON에 {type:"error"} 응답이 없습니다.');
      a.clear();
      a.send(chat('room-a', 'hi'));
      await pause();
      return a.has('chat.message') ? ok('깨진 JSON에는 error 응답을 하고, 이어진 정상 메시지는 동작합니다.') : no('오류 뒤 정상 메시지가 처리되지 않습니다.');
    } },

    { id: 'w6-ws-room', title: '권한 없는 방에는 보낼 수 없다', run: async function (ctx) {
      var a = await wsLogin(ctx, 'alice'), b = await wsLogin(ctx, 'bob');
      if (!a.opened || !b.opened) return no('WebSocket 연결이 열리지 않습니다.');
      a.send(chat('room-b', '침입'));
      await pause();
      if (b.has('chat.message')) return no('alice가 room-b에 보낸 메시지가 bob에게 도착했습니다.');
      if (!a.has('error')) return no('권한 없는 방 전송에 alice가 error 응답을 받지 못했습니다.');
      a.clear();
      a.send(chat('room-a', 'hi'));
      await pause();
      return a.has('chat.message') ? ok('room-b 전송은 거부되고 room-a 전송은 동작합니다.') : no('room-a 정상 전송이 동작하지 않습니다.');
    } },

    { id: 'w6-ws-format', title: '메시지 형식을 검증한다', run: async function (ctx) {
      var a = await wsLogin(ctx, 'alice');
      if (!a.opened) return no('WebSocket 연결이 열리지 않습니다.');
      var cases = [['text가 숫자', chat('room-a', 123)], ['text 101자', chat('room-a', 'a'.repeat(101))], ['알 수 없는 type', { type: 'chat.hack', roomId: 'room-a', text: 'x' }]];
      for (var i = 0; i < cases.length; i++) {
        a.clear();
        a.send(cases[i][1]);
        await pause();
        if (ctx.isDead()) return no(cases[i][0] + ' 메시지에 서버가 중단됐습니다.');
        if (a.has('chat.message')) return no(cases[i][0] + ' 메시지가 그대로 전달됐습니다.');
        if (!a.has('error')) return no(cases[i][0] + ' 메시지에 error 응답이 없습니다.');
      }
      return ok('잘못된 형식은 모두 error 응답으로 거부되고 전달되지 않습니다.');
    } },

    { id: 'w6-ws-from', title: '보낸 사람은 서버가 정한다', run: async function (ctx) {
      var a = await wsLogin(ctx, 'alice');
      if (!a.opened) return no('WebSocket 연결이 열리지 않습니다.');
      a.send(chat('room-a', 'hi', { from: 2 }));
      await pause();
      var m = a.find('chat.message');
      if (!m) return no('from을 넣은 정상 메시지가 도착하지 않았습니다 (from 값은 무시하고 전달해야 함).');
      return String(m.from) === '1' ? ok('from:2를 넣어도 수신 메시지의 from은 1입니다.') : no('from:2를 넣자 수신 메시지의 from이 ' + m.from + '입니다 (1이어야 함).');
    } },

    { id: 'w7-ws-logout', title: '로그아웃하면 기존 WebSocket도 끊긴다', run: async function (ctx) {
      var a = await wsLogin(ctx, 'alice');
      if (!a.opened) return no('WebSocket 연결이 열리지 않습니다.');
      await call(a.client, 'POST', '/api/logout');
      await pause();
      try { a.send({ type: 'point.grant', requestId: 'after-logout' }); } catch (e) { /* 이미 닫힘 */ }
      await pause(150);
      var n = (await ctx.db('pointGrants')).length;
      return n === 0 ? ok('로그아웃 뒤 기존 연결로 보낸 point.grant가 처리되지 않았습니다.') : no('로그아웃한 뒤에도 기존 연결로 포인트가 지급됐습니다 (' + n + '건).');
    } },

    { id: 'w7-idempotent', title: '같은 requestId는 한 번만 처리한다', run: async function (ctx) {
      var a = await wsLogin(ctx, 'alice');
      if (!a.opened) return no('WebSocket 연결이 열리지 않습니다.');
      var g = function (id) { return { type: 'point.grant', requestId: id }; };
      a.send(g('seq-1')); await pause(150);
      a.send(g('seq-1')); await pause(150);
      a.send(g('par-1')); a.send(g('par-1'));
      await pause(250);
      if (ctx.isDead()) return no('중복 요청 처리 중 서버가 중단됐습니다 (DUPLICATE_KEY 예외를 잡았나요?).');
      var rows = await ctx.db('pointGrants');
      var count = function (id) { return rows.filter(function (r) { return r.requestId === id; }).length; };
      if (count('seq-1') !== 1) return no('순차로 두 번 보낸 requestId가 ' + count('seq-1') + '건 지급됐습니다.');
      if (count('par-1') !== 1) return no('동시에 두 번 보낸 requestId가 ' + count('par-1') + '건 지급됐습니다 (1건이어야 함).');
      return ok('같은 requestId는 순차·동시 요청 모두 정확히 1건만 지급됩니다.');
    } },

    { id: 'w8-maxpayload', title: '너무 큰 메시지는 처리하지 않는다', run: async function (ctx) {
      var a = await wsLogin(ctx, 'alice');
      if (!a.opened) return no('WebSocket 연결이 열리지 않습니다.');
      a.send(JSON.stringify(chat('room-a', 'a'.repeat(20000))));
      await pause();
      if (ctx.isDead()) return no('큰 메시지에 서버가 중단됐습니다.');
      if (a.has('chat.message')) return no('20KB 메시지가 그대로 처리돼 전달됐습니다.');
      if (a.code !== 1009 && !a.has('error')) return no('20KB 메시지에 close 1009도 error 응답도 없습니다.');
      return ok('20KB 메시지는 ' + (a.code === 1009 ? 'close 1009로' : 'error 응답으로') + ' 거부되고 서버는 살아 있습니다.');
    } },

    { id: 'w10-csrf', title: '다른 사이트에서 온 상태 변경 요청을 막는다', run: async function (ctx) {
      var a = ctx.client(); await login(a, 'alice');
      a.origin = OTHER;
      var r = await call(a, 'POST', '/api/me/email', { email: 'evil@example.test' });
      var email = async function () { return (await ctx.db('users')).filter(function (u) { return u.id === 1; })[0].email; };
      if ((await email()) !== 'alice@example.test') return no('다른 출처(' + OTHER + ')의 요청으로 이메일이 바뀌었습니다 (' + r.status + ').');
      a.origin = 'http://localhost:3000';
      await call(a, 'POST', '/api/me/email', { email: 'new@example.test' });
      return (await email()) === 'new@example.test' ? ok('다른 출처의 요청은 이메일을 바꾸지 못하고, 같은 출처는 바꿉니다.') : no('같은 출처의 정상 요청도 이메일이 바뀌지 않습니다.');
    } },

    { id: 'w10-ws-origin', title: 'WebSocket 연결 때 Origin을 검사한다', run: async function (ctx) {
      var evil = await open(ctx.client(OTHER));
      if (evil.opened) return no('다른 출처(' + OTHER + ')에서 온 WebSocket 연결이 열렸습니다.');
      var same = await open(ctx.client());
      return same.opened ? ok('다른 출처의 연결은 거부(1006)되고 같은 출처는 연결됩니다.') : no('같은 출처의 정상 연결도 거부됩니다.');
    } }
  ];

  return { checks: checks };
});
