// 각 판정 묶음을 통과시키는 모범 서버 코드(문자열). 위에서 아래 순서로 적용하면 전부 통과한다.
// 글에 실을 때는 묶음 하나를 그대로 서버 코드 블록({: .server})에 붙이면 된다.

// 관리자 확인: 로그인(401) 다음 권한(403) 순서로 거른다
var ADMIN_GUARD = [
  '// 관리자만 통과시키는 공통 검사',
  'async function requireAdmin(req, res, next) {',
  "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
  '  const me = await db.users.findById(req.session.userId);',
  "  if (!me || me.role !== 'admin') return res.status(403).json({ error: 'forbidden' });",
  '  next();',
  '}',
  ''
].join('\n');

// WebSocket 핸들러 중 채팅 부분 (6장). point.grant는 아직 7장 전이라 원래 코드 그대로.
var WS_CHAT = [
  "wss.on('connection', (ws, req) => {",
  '  const fail = (code) => ws.send(JSON.stringify({ type: \'error\', code }));',
  '',
  "  ws.on('message', async (raw) => {",
  '    // 1) 깨진 JSON이 서버를 죽이지 못하게 try/catch',
  '    let msg;',
  '    try { msg = JSON.parse(raw); } catch { return fail(\'bad_json\'); }',
  "    if (!msg || typeof msg !== 'object') return fail('bad_format');",
  "    if (!ws.userId) return fail('unauthenticated');",
  '',
  "    if (msg.type === 'chat.send') {",
  '      // 2) 형식 검사',
  "      if (typeof msg.text !== 'string' || msg.text.length < 1 || msg.text.length > 100) return fail('bad_text');",
  "      if (typeof msg.roomId !== 'string') return fail('bad_room');",
  '      // 3) 방 권한 검사',
  "      if (!(await db.rooms.canPost(ws.userId, msg.roomId))) return fail('forbidden');",
  '      // 4) 보낸 사람은 클라이언트가 말한 값(msg.from)이 아니라 서버가 아는 값',
  "      return broadcast(msg.roomId, { type: 'chat.message', roomId: msg.roomId, from: ws.userId, text: msg.text });",
  '    }',
  '',
  "    if (msg.type === 'point.grant') {",
  '      const exists = await db.pointGrants.findOne({ requestId: msg.requestId });',
  '      if (!exists) {',
  '        await sleep(30);',
  '        await db.pointGrants.insert({ requestId: msg.requestId, userId: ws.userId, amount: 100 });',
  '      }',
  "      return ws.send(JSON.stringify({ type: 'point.granted', requestId: msg.requestId }));",
  '    }',
  '',
  "    fail('unknown_type');",
  '  });',
  '});',
  ''
].join('\n');

module.exports = {
  // 2장: 로그아웃과 쿠키
  w2: [
    "app.post('/api/login', async (req, res) => {",
    '  const { username, password } = req.body;',
    '  const user = await db.users.findOne({ username });',
    '  if (!user || user.password !== password) {',
    "    return res.status(401).json({ error: 'bad_credentials' });",
    '  }',
    "  if (user.disabled) return res.status(403).json({ error: 'account_disabled' });",
    '  const sid = sessions.create(user.id);',
    '  // HttpOnly: 스크립트가 못 읽는다 / SameSite: 다른 사이트 요청에는 붙지 않는다',
    "  res.cookie('sid', sid, { httpOnly: true, sameSite: 'Lax' });",
    '  res.json({ ok: true });',
    '});',
    '',
    "app.post('/api/logout', (req, res) => {",
    '  // 쿠키만 지우지 말고 서버의 세션도 폐기한다',
    '  if (req.session) sessions.destroy(req.session.id);',
    "  res.clearCookie('sid');",
    '  res.json({ ok: true });',
    '});',
    ''
  ].join('\n'),

  // 3장: 관리자 API 인증·권한
  w3: ADMIN_GUARD + [
    '',
    "app.get('/api/admin/users', requireAdmin, async (req, res) => {",
    '  const users = await db.users.all();',
    '  res.json(users.map(({ password, ...rest }) => rest));',
    '});',
    ''
  ].join('\n'),

  // 4장: 소유자 확인(IDOR)과 role 주장
  w4: ADMIN_GUARD + [
    '',
    "app.get('/api/orders/:id', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const order = await db.orders.findById(req.params.id);',
    '  // 남의 주문은 "없음"과 똑같이 답해 존재 여부도 알려 주지 않는다',
    "  if (!order || String(order.userId) !== String(req.session.userId)) return res.status(404).json({ error: 'not_found' });",
    '  res.json(order);',
    '});',
    '',
    '// 권한은 요청 본문의 role이 아니라 서버가 아는 세션·DB 값으로 판단한다',
    "app.post('/api/admin/users/:id/disable', requireAdmin, async (req, res) => {",
    '  const u = await db.users.update(req.params.id, { disabled: true });',
    "  if (!u) return res.status(404).json({ error: 'not_found' });",
    '  res.json({ ok: true });',
    '});',
    ''
  ].join('\n'),

  // 5장: 주문 금액·검증, 대량 할당, 댓글 길이
  w5: [
    "app.post('/api/orders', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const { productId, quantity } = req.body;',
    '  // 타입·범위 검증',
    "  if (typeof productId !== 'string') return res.status(400).json({ error: 'bad_product' });",
    '  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {',
    "    return res.status(400).json({ error: 'bad_quantity' });",
    '  }',
    '  const product = await db.products.findById(productId);',
    "  if (!product) return res.status(400).json({ error: 'bad_product' });",
    '  // 금액은 클라이언트가 보낸 값이 아니라 서버 DB의 가격으로 계산',
    '  const order = await db.orders.insert({',
    '    userId: req.session.userId, productId, quantity, total: product.price * quantity',
    '  });',
    '  res.status(201).json(order);',
    '});',
    '',
    "app.patch('/api/me', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  // 허용 목록: 고칠 수 있는 필드만 골라 담는다 (role 등은 무시)',
    '  const patch = {};',
    "  if (typeof req.body.name === 'string') patch.name = req.body.name.slice(0, 50);",
    '  const u = await db.users.update(req.session.userId, patch);',
    '  res.json({ id: u.id, name: u.name, role: u.role, email: u.email });',
    '});',
    '',
    "app.post('/api/comments', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  const { text } = req.body;',
    "  if (typeof text !== 'string' || text.length < 1 || text.length > 100) {",
    "    return res.status(400).json({ error: 'bad_text' });",
    '  }',
    '  const c = await db.comments.insert({ userId: req.session.userId, text });',
    '  res.status(201).json(c);',
    '});',
    ''
  ].join('\n'),

  // 6장: WebSocket 메시지 검증
  w6: WS_CHAT,

  // 7장: 로그아웃 시 연결 정리 + 중복 지급 방지 (핸들러 전체)
  w7: [
    "app.post('/api/logout', (req, res) => {",
    '  if (req.session) {',
    '    const sid = req.session.id;',
    '    sessions.destroy(sid);',
    '    // 이 세션으로 열려 있던 WebSocket 연결도 닫는다',
    '    for (const ws of [...wss.clients]) {',
    "      if (ws.sessionId === sid) ws.close(1008, 'logged out');",
    '    }',
    '  }',
    "  res.clearCookie('sid');",
    '  res.json({ ok: true });',
    '});',
    '',
    "wss.on('connection', (ws, req) => {",
    "  const fail = (code) => ws.send(JSON.stringify({ type: 'error', code }));",
    '',
    "  ws.on('message', async (raw) => {",
    '    // 작업 전에 세션이 아직 살아 있는지 다시 확인',
    "    if (!ws.sessionId || !sessions.get(ws.sessionId)) return ws.close(1008, 'session expired');",
    '',
    '    let msg;',
    "    try { msg = JSON.parse(raw); } catch { return fail('bad_json'); }",
    "    if (!msg || typeof msg !== 'object') return fail('bad_format');",
    '',
    "    if (msg.type === 'chat.send') {",
    "      if (typeof msg.text !== 'string' || msg.text.length < 1 || msg.text.length > 100) return fail('bad_text');",
    "      if (typeof msg.roomId !== 'string') return fail('bad_room');",
    "      if (!(await db.rooms.canPost(ws.userId, msg.roomId))) return fail('forbidden');",
    "      return broadcast(msg.roomId, { type: 'chat.message', roomId: msg.roomId, from: ws.userId, text: msg.text });",
    '    }',
    '',
    "    if (msg.type === 'point.grant') {",
    "      if (typeof msg.requestId !== 'string' || !msg.requestId || msg.requestId.length > 64) return fail('bad_request_id');",
    '      try {',
    '        await db.pointGrants.insert({ requestId: msg.requestId, userId: ws.userId, amount: 100 });',
    '      } catch (e) {',
    "        if (e.code !== 'DUPLICATE_KEY') throw e; // 이미 지급된 요청이면 조용히 넘어간다",
    '      }',
    "      return ws.send(JSON.stringify({ type: 'point.granted', requestId: msg.requestId }));",
    '    }',
    '',
    "    fail('unknown_type');",
    '  });',
    '});',
    '',
    '// 같은 requestId는 DB가 두 번 받지 못하게 한다 (확인 후 삽입은 동시에 오면 뚫린다)',
    '// 연결이 오기 전에 서버가 켜질 때 한 번 실행되므로 핸들러 뒤에 있어도 된다',
    "db.pointGrants.unique('requestId');",
    ''
  ].join('\n'),

  // 8장: 메시지 크기 제한
  w8: [
    'wss.maxPayload = 4096;   // 이 크기(바이트)를 넘는 메시지는 처리하지 않고 연결을 닫는다 (close 1009)',
    ''
  ].join('\n'),

  // 10장: Origin 검사 (HTTP 상태 변경 + WebSocket 핸드셰이크)
  w10: [
    "const ALLOWED_ORIGIN = 'http://localhost:3000';",
    '',
    "app.post('/api/me/email', async (req, res) => {",
    "  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });",
    '  // 다른 사이트에서 온 요청이면 거부',
    "  if (req.headers.origin !== ALLOWED_ORIGIN) return res.status(403).json({ error: 'bad_origin' });",
    '  const { email } = req.body;',
    "  if (typeof email !== 'string' || !email.includes('@')) return res.status(400).json({ error: 'bad_email' });",
    '  const u = await db.users.update(req.session.userId, { email });',
    '  res.json({ ok: true, email: u.email });',
    '});',
    '',
    'wss.verifyOrigin = (origin) => origin === ALLOWED_ORIGIN;   // WebSocket은 SameSite 쿠키·CORS가 막아 주지 않으므로 핸드셰이크에서 직접 검사',
    ''
  ].join('\n')
};
