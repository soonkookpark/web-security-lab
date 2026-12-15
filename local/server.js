// 내 PC에서 돌리는 실습 서버. 이 파일을 직접 고친다.
// 고치고 나면 Ctrl+C로 끈 뒤 `node server.js`로 다시 켠다.
// 글의 서버 코드를 붙일 때는 같은 경로의 예전 코드를 지우고 붙여넣는다 (안 지우면 위쪽 코드가 먼저 실행된다).
const { app, db, sessions, wss, broadcast, log, sleep, start } = require('./kit');

// 아래 코드는 일부러 취약하게 만든 것이다. 글을 따라가며 고친다.
// ===== 로그인 / 로그아웃 =====
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await db.users.findOne({ username });
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'bad_credentials' });
  }
  if (user.disabled) return res.status(403).json({ error: 'account_disabled' });
  const sid = sessions.create(user.id);
  res.cookie('sid', sid);
  res.json({ ok: true });
});

app.post('/api/logout', (req, res) => {
  res.clearCookie('sid'); // 쿠키만 지운다. 서버 세션은 그대로 남는다
  res.json({ ok: true });
});

// ===== 내 정보 =====
app.get('/api/me', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const u = await db.users.findById(req.session.userId);
  res.json({ id: u.id, name: u.name, role: u.role, email: u.email });
});

app.patch('/api/me', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  // 요청 본문을 통째로 반영한다
  const u = await db.users.update(req.session.userId, req.body);
  res.json({ id: u.id, name: u.name, role: u.role, email: u.email });
});

app.post('/api/me/email', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const u = await db.users.update(req.session.userId, { email: req.body.email });
  res.json({ ok: true, email: u.email });
});

// ===== 관리자 =====
app.get('/api/admin/users', async (req, res) => {
  const users = await db.users.all();
  res.json(users.map(({ password, ...rest }) => rest));
});

app.post('/api/admin/users/:id/disable', async (req, res) => {
  if (req.body.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  const u = await db.users.update(req.params.id, { disabled: true });
  if (!u) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true });
});

// ===== 주문 =====
app.get('/api/orders/:id', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const order = await db.orders.findById(req.params.id);
  if (!order) return res.status(404).json({ error: 'not_found' });
  res.json(order);
});

app.post('/api/orders', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const order = await db.orders.insert({ ...req.body, userId: req.session.userId });
  res.status(201).json(order);
});

app.delete('/api/orders/:id', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const removed = await db.orders.remove(req.params.id);
  if (!removed) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true });
});

// ===== 댓글 =====
app.get('/api/comments', async (req, res) => {
  res.json(await db.comments.all());
});

app.post('/api/comments', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const c = await db.comments.insert({ userId: req.session.userId, text: req.body.text });
  res.status(201).json(c);
});

// ===== WebSocket =====
wss.on('connection', (ws, req) => {
  ws.on('message', async (raw) => {
    const msg = JSON.parse(raw);

    if (msg.type === 'chat.send') {
      if (!ws.userId) return ws.send(JSON.stringify({ type: 'error', code: 'unauthenticated' }));
      broadcast(msg.roomId, { type: 'chat.message', roomId: msg.roomId, from: msg.from ?? ws.userId, text: msg.text });
    }

    if (msg.type === 'point.grant') {
      if (!ws.userId) return ws.send(JSON.stringify({ type: 'error', code: 'unauthenticated' }));
      const exists = await db.pointGrants.findOne({ requestId: msg.requestId });
      if (!exists) {
        await sleep(30); // 지급 처리에 걸리는 시간
        await db.pointGrants.insert({ requestId: msg.requestId, userId: ws.userId, amount: 100 });
      }
      ws.send(JSON.stringify({ type: 'point.granted', requestId: msg.requestId }));
    }
  });
});

// ===== 새로 만드는 코드는 아래 start(); 줄 바로 위에 붙여넣는다. start(); 는 서버를 켜는 줄이니 지우거나 새로 쓰지 말고 맨 마지막 줄로 둔다 =====
start();
