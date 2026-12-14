---
layout: default
title: 같은 요청이 두 번 오면 — 세션 회수와 중복 처리
order: 7
group: course
summary: 로그아웃 뒤에도 열려 있는 WebSocket과 같은 요청이 동시에 두 번 오는 상황을 시험하고, 서버에 연결 종료와 DB 유일 제약을 넣는다.
checks: [w7-ws-logout, w7-idempotent]
---

이번 주에 할 수 있게 되는 일은 세 가지다.

- 로그아웃이 이미 열린 WebSocket 연결에도 닿아야 하는 이유를 설명한다.
- 같은 요청이 동시에 두 번 도착했을 때 두 번 처리되는 것을 시험한다.
- 서버 코드에 연결 종료와 DB 유일 제약을 직접 넣고 판정을 통과한다.

<p class="lab-reset"></p>

## 1. 배우기

### 로그아웃한 사람이 아직 말하고 있다

[4주차](w04-authorization.html)까지는 요청 하나가 올 때마다 "누구인가"와 "해도 되는가"를 물었다. 이번 주는 시간이 지나면서 상황이 바뀌는 문제를 다룬다.

로그아웃은 서버가 세션을 지우는 일이다. 브라우저의 쿠키만 지우면 끝나지 않는다. 쿠키를 지워도 누가 그 값을 따로 복사해 뒀다면 서버는 여전히 그 세션을 받아 준다. OWASP 세션 관리 치트시트도 서버 쪽에서 세션을 무효로 만들어야 한다고 말한다.

WebSocket은 여기에 문제를 하나 더 얹는다. [6주차](w06-websocket.html)에서 본 것처럼 WebSocket은 연결할 때 한 번 인증하고 그 연결이 열려 있는 동안 메시지를 계속 주고받는다. 로그아웃 요청은 그 연결과 별개의 HTTP 요청이다. 서버가 "이 세션에 딸린 연결"을 찾아서 닫아 주지 않으면 연결은 로그아웃과 상관없이 살아 있다.

> 세션을 지우는 일과 그 세션으로 열린 연결을 닫는 일은 서로 다른 일이다. 둘 다 해야 로그아웃이 끝난다.
{: .key}

OWASP WebSocket 치트시트가 같은 내용을 권한다. 세션이 만료되면 연결을 닫고 사용자가 로그아웃하면 그 사용자의 연결을 즉시 모두 닫으라는 것이다. 오래 사는 연결은 주기적으로 세션이 아직 유효한지 다시 확인하라고도 한다(30분이 흔하다고 적혀 있다).

### 같은 요청이 두 번 온다

네트워크에서는 같은 요청이 두 번 오는 일이 흔하다. 응답이 늦어서 사용자가 버튼을 다시 누르거나 클라이언트 라이브러리가 시간 초과 뒤에 자동으로 재시도한다. 포인트 지급이나 결제 요청이 두 번 처리되면 돈이 두 번 움직인다.

**멱등성**(idempotency)은 같은 요청을 한 번 보내든 여러 번 보내든 서버에 남는 결과가 같다는 성질이다. MDN은 GET, HEAD, PUT, DELETE를 멱등으로, POST와 PATCH를 멱등이 보장되지 않는 메서드로 분류한다. 포인트 지급은 보통 POST이므로 서버가 직접 멱등하게 만들어야 한다.

요청마다 고유한 **요청 ID**를 붙이면 된다. 클라이언트가 ID를 만들어 보내고 서버는 같은 ID가 이미 처리됐으면 두 번째 요청에서는 아무것도 하지 않는다. 오늘 실습의 `point.grant` 메시지에 들어 있는 `requestId`가 이 역할을 한다.

### 확인하고 저장하는 사이

처음 떠올리는 구현은 이렇다.

```text
1. 이 requestId로 처리한 기록이 있나?  (조회)
2. 없으면 포인트를 지급하고 기록을 남긴다.  (저장)
```

요청이 하나씩 오면 맞게 동작한다. 같은 요청 두 개가 거의 동시에 오면 이렇게 된다.

```text
요청 A: 기록이 있나? → 없음
요청 B: 기록이 있나? → 없음        ← A가 아직 저장하기 전이다
요청 A: 지급하고 기록한다
요청 B: 지급하고 기록한다           ← 두 번 지급됐다
```

이런 문제를 **경쟁 상태**(race condition)라고 한다. 확인한 시점과 쓰는 시점 사이에 다른 요청이 끼어든다. 이 틈을 **race window**라고 부르고 학술 용어로는 TOCTOU(time-of-check to time-of-use)라고 한다. 틈은 보통 아주 짧다. 짧아도 터질 수 있다. PortSwigger는 HTTP/2에서 요청 20~30개를 한 패킷에 실어 동시에 도착시키는 기법이 공개되어 있다고 설명한다.

### DB가 마지막 문을 잠근다

"확인"과 "저장"을 한 동작으로 합치면 해결된다. 가장 단순한 방법은 DB에 **유일 제약**(unique constraint)을 거는 것이다. `requestId` 열에 같은 값이 두 번 들어갈 수 없다고 DB에 알려 두면, 동시에 두 요청이 저장을 시도해도 DB가 하나만 받아 주고 나머지에는 오류를 낸다. 코드가 먼저 조회할 필요가 없다. 저장을 시도해서 성공한 요청만 지급을 진행한다.

이 실습의 가짜 DB에서는 이렇게 쓴다.

```text
db.pointGrants.unique('requestId');   // 이 열의 중복을 막는다
// insert가 중복이면 error.code === 'DUPLICATE_KEY' 예외가 난다
```

실제 DB에서는 `UNIQUE` 제약을 만들고 PostgreSQL이라면 `INSERT ... ON CONFLICT DO NOTHING` 같은 문장으로 충돌을 처리한다.

트랜잭션으로 감싸는 것만으로는 부족하다. PostgreSQL의 기본 격리 수준(Read Committed)에서는 트랜잭션 안에서도 SELECT로 확인한 뒤 저장하는 사이에 다른 요청이 끼어들 수 있다. 조건부 UPDATE, 행 잠금, 유일 제약처럼 DB가 확인과 변경을 함께 책임지는 수단이 필요하다.

### Idempotency-Key 헤더

요청 ID를 HTTP 헤더로 보내는 관례가 있다. 결제 API들이 널리 쓰는 `Idempotency-Key` 헤더다. 다만 2026년 12월 현재 이 헤더는 표준(RFC)이 아니다. IETF의 HTTPAPI 작업반이 만들고 있는 인터넷 초안(`draft-ietf-httpapi-idempotency-key-header-09`)이다. MDN도 이 헤더를 "Experimental"과 "Non-standard"로 표시한다. 초안에는 키가 없으면 400, 같은 키를 다른 내용에 재사용하면 422, 처음 요청이 아직 처리 중이면 409로 답하라는 권고가 있다. 이 상태 코드들도 초안의 권고일 뿐 확정된 규칙이 아니다.

이 글에서는 헤더 대신 WebSocket 메시지 안의 `requestId` 필드로 같은 원리를 연습한다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| 로그아웃하면 쿠키가 지워지니 끝이다 | 서버 세션을 무효로 해야 하고 열린 WebSocket도 닫아야 한다 |
| 버튼을 비활성화하면 중복 제출은 안 생긴다 | 화면 편의일 뿐이다. 요청은 직접 여러 번 보낼 수 있다 |
| 먼저 조회해서 중복을 확인하면 된다 | 그 조회와 저장 사이가 race window다. DB 제약이 마지막 방어선이다 |
| 트랜잭션으로 감쌌으니 동시성 문제는 없다 | 기본 격리 수준에서는 확인과 저장 사이에 다른 요청이 끼어든다 |
| 경쟁 상태는 타이밍이 어려워 실제로는 안 터진다 | 동시에 도착시키는 기법이 공개되어 있다. 운에 맡길 일이 아니다 |
| Idempotency-Key는 표준 헤더다 | 아직 IETF 초안이다. 널리 쓰이는 관례다 |

## 2. 해 보기

아래 블록은 내 브라우저 역할을 한다. 요청은 내 PC의 실습 서버로만 간다. 실제 인터넷으로는 아무것도 나가지 않는다. WebSocket 연결은 내 PC에서는 상자가 끝나도 열린 채 남는다(이 페이지 안 모드에서는 상자가 끝나면 닫힌다). 앞 상자의 연결이 남아 있으면 같은 줄이 두 번 찍힐 수 있다. 그러면 브라우저 탭을 새로 고치고(`F5`) 그 상자의 로그인부터 다시 실행한다.

### 2-1. 로그아웃한 뒤에 연결로 메시지를 보낸다

앨리스로 로그인하고 WebSocket을 연다. 그다음 HTTP로 로그아웃하고 열려 있던 연결로 포인트 지급을 요청한다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});

const ws = new WebSocket('ws://localhost:3000/ws');
ws.onmessage = (e) => console.log('받음:', e.data);
ws.onclose = (e) => console.log('연결 닫힘:', e.code);
await new Promise((resolve) => { ws.onopen = resolve; });

const out = await fetch('/api/logout', { method: 'POST' });
console.log('로그아웃:', out.status);

const me = await fetch('/api/me');
console.log('로그아웃 뒤 /api/me:', me.status);

ws.send(JSON.stringify({ type: 'point.grant', requestId: 'after-logout' }));
await sleep(200);
console.log('연결 상태:', ws.readyState, '(1이면 열려 있음)');
```
{: .run}

`/api/me`는 401이다. 쿠키를 지웠으니 HTTP 쪽에서는 로그아웃된 사용자다. 그런데 WebSocket 연결은 `readyState`가 1로 열려 있고 `point.granted` 응답까지 돌아온다. 지급이 실제로 처리됐는지 DB를 본다.

<p class="lab-db" data-table="pointGrants"></p>

`requestId`가 `after-logout`인 줄이 있다. 로그아웃한 사용자의 연결이 포인트를 받아 갔다. 서버가 세션을 지우지도 않았고 연결을 닫지도 않았기 때문이다.

### 2-2. 같은 요청을 한 번씩 순서대로 보낸다

이제 요청 ID의 중복을 본다. 먼저 정상 상황이다. 같은 `requestId`를 한 번 보내고 응답이 온 뒤에 한 번 더 보낸다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
const ws = new WebSocket('ws://localhost:3000/ws');
ws.onmessage = (e) => console.log('받음:', e.data);
await new Promise((resolve) => { ws.onopen = resolve; });

const grant = () => ws.send(JSON.stringify({ type: 'point.grant', requestId: 'req-seq' }));
grant();
await sleep(150);
grant();
await sleep(150);
console.log('끝');
ws.close();
```
{: .run}

응답은 두 번 오지만 지급은 한 번이어야 한다. 서버가 조회로 중복을 걸러 주기 때문이다. DB에서 `req-seq`가 몇 줄인지 센다.

<p class="lab-db" data-table="pointGrants"></p>

`req-seq`는 한 줄이다. 순서대로 오는 요청에서는 지금 코드가 제대로 동작한다.

### 2-3. 같은 요청을 동시에 두 번 보낸다

같은 `requestId`를 기다리지 않고 연달아 두 번 보낸다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
const ws = new WebSocket('ws://localhost:3000/ws');
ws.onmessage = (e) => console.log('받음:', e.data);
await new Promise((resolve) => { ws.onopen = resolve; });

const grant = () => ws.send(JSON.stringify({ type: 'point.grant', requestId: 'req-par' }));
grant();
grant();
await sleep(200);
console.log('끝');
ws.close();
```
{: .run}

응답이 두 번 온다. 이번에는 DB를 본다.

<p class="lab-db" data-table="pointGrants"></p>

`req-par`가 두 줄이다. 서버 코드는 `findOne`으로 조회한 뒤 30밀리초를 들여 처리하고 `insert`한다. 두 요청이 모두 그 30밀리초 동안 확인을 통과해서 둘 다 저장했다. 한 번에 100포인트인 지급이 200포인트가 됐다.

### 2-4. 판정한다

[참고 자료 4](04-login.html)의 세 가지 질문으로 판정한다.

1. 같은 요청 ID로 두 번 보냈는데 두 번 처리됐는가? → **그렇다.** 동시에 보냈을 때다.
2. 로그아웃한 세션으로 비공개 기능이 실행됐는가? → **그렇다.** `after-logout` 줄이 있다.
3. 서버가 실제로 저장했는가? → **그렇다.** 응답이 아니라 DB에 줄이 있다.

화면은 아무것도 바뀌지 않아도 서버의 데이터가 바뀌었다. 서버 쪽 문제다.

## 3. 막기

서버 개발자 자리에 앉는다. 아래 첫 상자는 지금 `local/server.js`에 들어 있는 코드다. 직접 고쳐서 `local/server.js`에 넣고 서버를 껐다 켠 뒤 2번의 요청들을 다시 실행해 본다. 앞 주의 수정은 `server.js`에 그대로 둔다. 2주차를 이어서 했다면 `server.js`의 로그아웃 라우트에는 `sessions.destroy`가 이미 들어 있다. 그래도 같은 방법으로 라우트 전체를 정답으로 바꾼다.

시작하기 전에 서버를 한 번 껐다 켠다(`Ctrl+C` 뒤 `node server.js`). 앞 실험의 지급 기록과 로그인 세션이 지워진다.

### 3-1. 로그아웃이 연결에도 닿게 한다

할 일: 로그아웃할 때 서버 세션을 지우고 그 세션으로 열린 WebSocket 연결을 닫는다.

```js
app.post('/api/logout', (req, res) => {
  res.clearCookie('sid'); // 쿠키만 지운다. 서버 세션은 그대로 남는다
  res.json({ ok: true });
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 서버 세션을 지우려면</summary>

`req.session`에 요청한 사람의 세션이 들어 있다. `sessions.destroy(세션 ID)`로 지울 수 있다. 세션이 없는 요청도 올 수 있으니 `if (req.session)`으로 감싼다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 연결은 어떻게 찾나</summary>

`wss.clients`에 지금 열린 연결이 모두 들어 있다. 각 연결 `ws`에는 연결할 때 쓴 세션 ID가 `ws.sessionId`로 붙어 있다. 지울 세션 ID와 같은 연결에 `ws.close(1008, '...')`를 부른다. 1008은 정책 위반을 뜻하는 종료 코드다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.post('/api/logout', (req, res) => {
  if (req.session) {
    const sid = req.session.id;
    sessions.destroy(sid);
    // 이 세션으로 열려 있던 WebSocket 연결도 닫는다
    for (const ws of [...wss.clients]) {
      if (ws.sessionId === sid) ws.close(1008, 'logged out');
    }
  }
  res.clearCookie('sid');
  res.json({ ok: true });
});
```
{: .server}

- 세션 ID에서 연결을 찾아야 하므로 서버는 "세션 ID → 열린 연결" 대응을 알고 있어야 한다. 이 실습에서는 `ws.sessionId`가 그 대응이다. 실제 서버에서는 연결을 열 때 직접 표를 만들어 둔다.
- `wss.clients`를 복사(`[...wss.clients]`)해서 돌린다. 반복하는 중에 `close`가 목록에서 연결을 빼 버리기 때문이다.
- 종료 코드 1008은 서버가 보내는 쪽이다. 브라우저의 `close()`는 1000이나 3000~4999만 받아 준다.
- 비밀번호 변경과 권한 변경 때도 같은 정리가 필요하다.

</details>

### 3-2. 같은 requestId는 DB가 한 번만 받게 한다

할 일: 포인트 지급 메시지에서 "조회 후 저장"을 없앤다. `requestId` 열에 유일 제약을 걸고 저장을 시도해서 중복 오류가 나면 지급하지 않고 넘어간다.

아래는 `server.js`에 처음 들어 있던 WebSocket 핸들러 전체다. 6주차를 이어서 했다면 `server.js`의 핸들러는 6주차에 고친 모양이라 이 상자와 다르게 보인다. 어느 쪽이든 `wss.on('connection'` 줄부터 짝이 맞는 `});`까지를 지우고 정답 상자의 코드로 바꾼다.

```js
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
```
{: .server}

`wss.on('connection')` 핸들러는 하나만 등록된다. 정답 상자의 코드는 6주차의 검증을 모두 담고 있으므로 예전 핸들러를 지우고 통째로 바꾸면 된다. 핸들러가 두 개 남아 있으면 마지막 것만 쓰인다.
{: .note}

<details class="hint" markdown="1">
<summary>힌트 1 — 제약은 어디에 거나</summary>

핸들러 밖에서 한 번만 `db.pointGrants.unique('requestId');`를 부른다. 이 줄이 있으면 같은 `requestId`를 두 번 `insert`할 때 두 번째가 `DUPLICATE_KEY` 오류를 낸다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 오류를 어떻게 다루나</summary>

`insert`를 `try`로 감싸고 `e.code === 'DUPLICATE_KEY'`이면 조용히 넘어간다. 다른 오류는 다시 던진다. 중복 오류를 잡지 않으면 서버 프로세스가 중단된다.

</details>

<details class="hint" markdown="1">
<summary>힌트 3 — 조회는 어떻게 되나</summary>

`findOne`으로 먼저 조회하는 줄을 지운다. 확인은 DB의 제약이 맡는다. 코드가 먼저 묻고 나중에 쓰는 순서가 race window를 만든 원인이다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
wss.on('connection', (ws, req) => {
  const fail = (code) => ws.send(JSON.stringify({ type: 'error', code }));

  ws.on('message', async (raw) => {
    // 작업 전에 세션이 아직 살아 있는지 다시 확인
    if (!ws.sessionId || !sessions.get(ws.sessionId)) return ws.close(1008, 'session expired');

    let msg;
    try { msg = JSON.parse(raw); } catch { return fail('bad_json'); }
    if (!msg || typeof msg !== 'object') return fail('bad_format');

    if (msg.type === 'chat.send') {
      if (typeof msg.text !== 'string' || msg.text.length < 1 || msg.text.length > 100) return fail('bad_text');
      if (typeof msg.roomId !== 'string') return fail('bad_room');
      if (!(await db.rooms.canPost(ws.userId, msg.roomId))) return fail('forbidden');
      return broadcast(msg.roomId, { type: 'chat.message', roomId: msg.roomId, from: ws.userId, text: msg.text });
    }

    if (msg.type === 'point.grant') {
      if (typeof msg.requestId !== 'string' || !msg.requestId || msg.requestId.length > 64) return fail('bad_request_id');
      try {
        await db.pointGrants.insert({ requestId: msg.requestId, userId: ws.userId, amount: 100 });
      } catch (e) {
        if (e.code !== 'DUPLICATE_KEY') throw e; // 이미 지급된 요청이면 조용히 넘어간다
      }
      return ws.send(JSON.stringify({ type: 'point.granted', requestId: msg.requestId }));
    }

    fail('unknown_type');
  });
});

// 같은 requestId는 DB가 두 번 받지 못하게 한다 (확인 후 삽입은 동시에 오면 뚫린다)
// 연결이 오기 전에 서버가 켜질 때 한 번 실행되므로 핸들러 뒤에 있어도 된다
db.pointGrants.unique('requestId');
```
{: .server}

- 핵심은 두 줄이다. `db.pointGrants.unique('requestId')`와 `insert`를 감싼 `try/catch`. 나머지는 6주차에서 다룬 메시지 검증이고 이 핸들러가 다른 핸들러를 덮어쓰므로 함께 담았다.
- 저장을 먼저 시도한다. 저장에 성공한 요청이 지급을 처리한 요청이고 중복 오류가 난 요청은 이미 처리된 요청이다. 두 번째 요청에도 `point.granted`를 돌려주므로 클라이언트는 재시도해도 같은 응답을 본다.
- 메시지마다 `sessions.get(ws.sessionId)`로 세션이 살아 있는지 다시 본다. 3-1이 연결을 닫아 주지만 만료처럼 로그아웃 요청 없이 세션이 사라지는 경우도 있다. 그 경우를 대비한 이중 방어다.
- 실제 서비스에서는 `(사용자 ID, 요청 ID)`에 유일 제약을 거는 편이 낫다. 다른 사용자의 요청 ID와 충돌하거나 남의 ID를 추측해서 내 지급을 막는 일을 줄인다.

</details>

## 4. 판정

고친 서버가 실제로 막는지 자동으로 검사한다.

**로그아웃하면 기존 연결도 끊긴다**

<p class="lab-check" data-check="w7-ws-logout"></p>

**같은 requestId는 한 번만 처리한다**

<p class="lab-check" data-check="w7-idempotent"></p>

판정은 앨리스로 WebSocket을 열고 로그아웃한 뒤 그 연결로 지급을 요청해서 DB가 비어 있는지 살핀다. 두 번째 판정은 같은 `requestId`를 순서대로 두 번, 그리고 동시에 두 번 보내서 각각 한 줄만 생겼는지 본다. "아직 취약"이 나오면 이유를 읽고 3번으로 돌아간다. 자주 걸리는 지점은 이렇다.

- 로그아웃 판정에서 `sessions.destroy`만 부르고 연결은 닫지 않았다. 연결이 열려 있어도 메시지 처리에서 세션을 다시 확인하지 않으면 지급된다.
- 동시에 보낸 요청이 두 줄 생겼다. `db.pointGrants.unique('requestId')`가 빠졌거나, 여전히 `findOne`으로 먼저 조회하는 코드가 남아 있다.
- 서버가 중단됐다는 메시지가 나온다. `DUPLICATE_KEY` 예외를 잡지 않아서 두 번째 요청이 처리되지 않은 예외가 됐다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

사용자가 로그아웃했는데 채팅 메시지가 계속 오간다. 원인과 고치는 방법은 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

WebSocket은 연결할 때 한 번만 인증했고 로그아웃 요청이 그 연결에 전달되지 않았다. 로그아웃할 때 서버 세션을 지우면서 그 세션 ID로 열린 연결도 찾아 닫는다(종료 코드 1008). 그리고 메시지를 처리하기 전에 세션이 아직 유효한지 다시 확인한다.

</details>

"먼저 조회해서 있으면 건너뛰고 없으면 저장한다"는 중복 방지가 동시 요청에는 왜 안 통하는가. 무엇으로 고치는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

조회와 저장 사이에 시간 차이(race window)가 있어서 동시에 온 두 요청이 모두 "없음"을 보고 둘 다 저장한다. 확인과 저장을 DB가 한 번에 처리하게 해야 한다. `requestId`에 유일 제약을 걸고 저장을 먼저 시도해서 중복 오류(`DUPLICATE_KEY`)가 난 요청은 이미 처리된 것으로 취급한다.

</details>

멱등성이란 무엇이고 `Idempotency-Key` 헤더는 지금 어떤 지위에 있는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

같은 요청을 한 번 보내든 여러 번 보내든 서버에 남는 결과가 같다는 성질이다. GET, PUT, DELETE는 멱등이고 POST는 보장되지 않아서 서버가 요청 ID 같은 장치로 만들어야 한다. `Idempotency-Key`는 이 목적으로 널리 쓰이는 헤더지만 아직 IETF 인터넷 초안이고 RFC가 아니다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] 로그아웃·비밀번호 변경 때 서버 세션을 지우는 코드를 찾았다.
- [ ] 오래 열려 있는 연결(WebSocket, 스트리밍)이 있으면 세션이 끝날 때 닫히는지 봤다.
- [ ] 돈·포인트·재고가 움직이는 POST와 PATCH를 모두 적었다.
- [ ] 그 요청 중 같은 요청이 두 번 와도 한 번만 처리되는 것이 몇 개인지 세었다.
- [ ] "조회한 뒤 저장"으로 중복을 막는 코드를 검색했고 DB 제약으로 바꿀 수 있는지 봤다.

### 더 읽을 곳

- OWASP Session Management Cheat Sheet — <https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html>
- OWASP WebSocket Security Cheat Sheet — <https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html>
- PortSwigger, Race conditions — <https://portswigger.net/web-security/race-conditions>
- MDN, Idempotent — <https://developer.mozilla.org/en-US/docs/Glossary/Idempotent>
- IETF, The Idempotency-Key HTTP Header Field (인터넷 초안) — <https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/>
- PostgreSQL, Transaction Isolation — <https://www.postgresql.org/docs/current/transaction-iso.html>

### 다음 주

8주차는 한도와 기록이다. 이번 주에 같은 요청이 두 번 오는 것을 다뤘다면 다음 주는 너무 많이, 너무 크게 오는 요청을 서버가 어떻게 제한하고 무엇을 남겨야 하는지 다룬다.
