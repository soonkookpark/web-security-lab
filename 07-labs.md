---
layout: default
title: 단계별 미니 실습
order: 7
group: ref
summary: 정상 요청을 저장하고 한 가지만 바꿔 보내고 서버가 무엇을 돌려주고 저장했는지 본다.
---

아래 경로와 필드는 **직접 만들 실습 앱의 예시**다. 기존 사이트에 같은 API가 있다고 가정하지 않는다.
각 실습은 정상 요청을 먼저 저장하고 한 번에 한 항목만 바꾸어 비교한다.
오류가 발생하면 반복 전송하기 전에 로그를 읽고 원인을 찾는다.

코드 예시는 Node.js(Express, ws)로 썼고 `db`는 설명을 위한 가짜 객체다. 다른 언어를 쓰더라도 살펴볼 내용은 같다.

| 실습 | 바꾸는 것 | 확인하는 방어 |
|---|---|---|
| 1 | 화면의 로그인 상태 | 보호된 API의 서버 측 인증 |
| 2 | 주문 ID | 객체 소유권 확인 |
| 3 | 가격, 역할 필드 | 허용 필드 제한, 서버 계산 |
| 4 | WebSocket 방 번호, 메시지 형식 | 메시지별 인가, 스키마 검사 |
| 5 | 로그아웃 후의 연결, 같은 요청 반복 | 세션 폐기, 중복 처리 방지 |
| 6 | 입력 길이 | 경계값 검증, 크기 제한 |

## 실습 1 — 로그인 화면과 서버 인증 분리

1. 정상 로그인 후 `GET /api/me`가 계정 A 정보를 반환하는지 기록한다.
2. 로그아웃하고 잘못된 비밀번호로 로그인한다. 유효한 세션이 새로 생기지 않는지 본다.
3. 브라우저 저장소의 화면용 `isLoggedIn`만 `true`로 바꾸거나 로컬 응답 표시를 변경한다.
4. 유효한 세션 없이 다시 `/api/me`를 요청한다.
5. **통과:** 보호된 정보가 나오지 않고 인증 실패로 처리된다. 화면 변화만으로 성공 판정하지 않는다.
6. **방어 후 재검증:** 모든 보호된 API에 서버 측 인증 검사를 적용하고 같은 요청을 반복한다.

방어 코드의 모양은 이렇다. 인증 검사를 라우트마다 손으로 넣지 않고 미들웨어로 한곳에 모은다.

```js
function requireLogin(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'unauthenticated' });
  }
  next();
}

app.get('/api/me', requireLogin, async (req, res) => {
  const me = await db.users.findById(req.session.userId);
  res.json({ id: me.id, name: me.name });
});
```

## 실습 2 — 다른 테스트 계정의 주문 번호

1. 계정 A로 A의 주문을 조회해 정상 응답을 저장한다.
2. 같은 요청의 주문 ID만 미리 준비한 B의 주문 ID로 바꾼다.
3. **통과:** B의 주문이 노출되지 않는다. 정책에 따라 접근 거부 또는 존재를 숨기는 응답이 가능하다.
4. **실패:** A의 정상 세션이라는 이유만으로 B의 주문이 반환된다.
5. **방어 후 재검증:** 서버에서 주문 소유자 또는 명시적 접근 권한을 확인하고 다시 요청한다.

```js
// 취약: 로그인만 확인하고 주문의 주인은 확인하지 않는다
app.get('/api/orders/:id', requireLogin, async (req, res) => {
  const order = await db.orders.findById(req.params.id);
  res.json(order);
});

// 방어: 조회 조건에 소유자를 넣는다
app.get('/api/orders/:id', requireLogin, async (req, res) => {
  const order = await db.orders.findOne({
    id: req.params.id,
    userId: req.session.userId,
  });
  if (!order) return res.status(404).json({ error: 'not_found' });
  res.json(order);
});
```

주문 ID를 추측하기 어려운 값(UUID 등)으로 바꾸는 것은 보조 수단일 뿐이다. ID를 알아낸 사람에게는 여전히 열려 있으므로 소유권 확인을 대신하지 못한다.

## 실습 3 — 가격과 역할 필드 조작

1. 가상 상품을 정상 수량으로 주문하고 서버 계산 가격을 기록한다.
2. 요청에 `price: 1`을 넣거나, 별도 요청에서 `role: "admin"`을 추가한다.
3. 한 요청에서 여러 항목을 동시에 바꾸지 않는다.
4. **통과:** 서버가 허용하지 않은 필드를 거부하거나 무시하고 가격·권한을 서버 기준으로 결정한다.
5. **실패:** 클라이언트 가격으로 주문이 저장되거나 계정 권한이 바뀐다.
6. **방어 후 재검증:** 입력 필드를 제한하고 상품 가격·권한을 서버에서 조회해 같은 요청을 다시 보내 본다.

```js
// 취약: 요청 본문을 통째로 저장한다
app.post('/api/orders', requireLogin, async (req, res) => {
  const order = await db.orders.insert({ ...req.body, userId: req.session.userId });
  res.json(order);
});

// 방어: 필요한 필드만 꺼내고 가격은 서버가 조회한다
app.post('/api/orders', requireLogin, async (req, res) => {
  const { productId, quantity } = req.body;
  if (typeof productId !== 'string' || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    return res.status(400).json({ error: 'bad_request' });
  }
  const product = await db.products.findById(productId);
  if (!product) return res.status(404).json({ error: 'not_found' });

  const order = await db.orders.insert({
    userId: req.session.userId,
    productId,
    quantity,
    total: product.price * quantity,
  });
  res.json(order);
});
```

요청 본문을 그대로 DB 객체에 펼쳐 넣는 코드는 프로필 수정 API에서도 자주 보인다. 거기에 `role`을 실어 보내면 권한이 바뀐다. 이 문제를 대량 할당(mass assignment)이라고 부른다.

## 실습 4 — WebSocket 방 번호와 메시지 형식

1. 계정 A가 허용된 `room-a`에서 메시지를 보내는 정상 흐름을 확인한다.
2. `roomId`만 A에게 허용되지 않은 테스트 방으로 바꿔 한 번 전송한다.
3. 별도 요청에서 `text`에 문자열 대신 숫자를 넣는다. 잘못된 JSON도 한 건만 시험한다.
4. **통과:** 권한 또는 형식 오류로 처리되고 다른 방에 전달되거나 저장되지 않는다.
5. **실패:** 다른 방에 메시지가 도착하거나 파싱 오류로 서버 프로세스가 중단된다.
6. **방어 후 재검증:** 메시지별 인가·스키마 검사·파싱 예외 처리를 넣고 다시 시험한다.

```js
const reply = (ws, obj) => ws.send(JSON.stringify(obj));

ws.on('message', async (raw) => {
  // 1) 파싱 예외 처리
  let msg;
  try {
    msg = JSON.parse(raw.toString());
  } catch {
    return reply(ws, { type: 'error', code: 'bad_json' });
  }

  // 2) 알 수 없는 유형
  if (!msg || msg.type !== 'chat.send') {
    return reply(ws, { type: 'error', code: 'unknown_type' });
  }

  // 3) 형식 검사
  if (typeof msg.roomId !== 'string' || typeof msg.text !== 'string' || msg.text.length > 100) {
    return reply(ws, { type: 'error', code: 'bad_format' });
  }

  // 4) 메시지별 인가: 연결할 때 확인한 사용자가 이 방에 쓸 수 있는가
  if (!(await db.rooms.canPost(ws.userId, msg.roomId))) {
    return reply(ws, { type: 'error', code: 'forbidden' });
  }

  // 보낸 사람은 메시지 내용이 아니라 연결에 묶인 사용자에서 가져온다
  broadcast(msg.roomId, { type: 'chat.message', from: ws.userId, text: msg.text });
});
```

보낸 사람 정보를 메시지의 `from` 필드에서 읽는다면 남의 이름으로 메시지를 보낼 수 있다. 실습 4를 마친 뒤 추가로 점검해 볼 만한 항목이다.

## 실습 5 — 로그아웃한 연결과 중복 메시지

1. 정상 WebSocket 연결에서 로그아웃 또는 세션 폐기를 수행한다.
2. 기존 연결로 보호된 작업을 한 번 요청한다.
3. **통과:** 정한 폐기 정책에 따라 연결이 종료되거나 작업이 거부된다.
4. 별도로 동일한 요청 ID를 가진 가상 포인트 지급 메시지를 두 번 전송한다.
5. **통과:** 같은 지급 작업은 한 번만 반영된다. 모든 채팅 메시지를 무조건 중복 제거할 필요는 없다.
6. **방어 후 재검증:** 세션 수명·폐기 처리와 업무별 중복 처리 방지를 적용하고 DB 반영 횟수를 센다.

세션 폐기를 연결에 반영하는 방법은 두 가지다. 하나만 써도 되고 둘 다 써도 된다.

- 로그아웃할 때 그 세션에 묶인 연결을 서버가 찾아서 닫는다.
- 보호된 작업을 처리하기 직전에 세션이 아직 유효한지 다시 확인한다.

중복 지급은 "이미 처리했는지 확인한 뒤 지급"하는 코드로는 막기 어렵다. 두 요청이 동시에 오면 둘 다 확인을 통과한다.
요청 ID에 유일성 제약을 걸어 두는 쪽이 안전하다. 그러면 DB가 두 번째 저장을 거부한다.

```sql
CREATE TABLE point_grants (
  request_id TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  amount     INTEGER NOT NULL
);
```

```js
try {
  await db.pointGrants.insert({ requestId: msg.requestId, userId: ws.userId, amount: 100 });
} catch (e) {
  if (e.code === 'DUPLICATE_KEY') return reply(ws, { type: 'error', code: 'already_processed' });
  throw e;
}
```

## 실습 6 — 허용 범위의 경계값

1. 실습 앱의 문자열 최대 길이를 작게 정한다. 예: 100자.
2. 99자, 100자, 101자를 각각 한 번 전송한다.
3. **통과:** 정의한 경계대로 처리되고 초과 입력은 저장·전파되지 않는다.
4. **방어 후 재검증:** 애플리케이션 길이 검사와 전송 단계의 메시지 크기 제한을 함께 적용한다.
5. 메시지 빈도 제한은 로컬에서 작은 제한값으로 검증한다. 높은 트래픽을 발생시킬 필요가 없다.

길이 검사는 두 층에 둔다. 전송 단계의 제한은 지나치게 큰 메시지를 파싱하기 전에 끊는다. 업무 규칙(100자)은 애플리케이션 검사가 지킨다.

```js
// 전송 단계: ws 라이브러리의 메시지 크기 제한(바이트)
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
```

테스트 문자열은 콘솔에서 만든다.

```js
'가'.repeat(101).length; // 101
```

한글 한 글자는 UTF-8로 3바이트여서 글자 수와 바이트 수가 다르다. "100자"라는 규칙을 바이트로 검사하면 한글 34자에서 막힌다. 어느 쪽으로 셀지 먼저 정한다.

## 실습을 마쳤다면

여섯 실습 각각에 대해 [기록 템플릿](10-plan.html)이 한 장씩 남아 있어야 한다.
"수정 후 동일 요청 결과" 칸이 비어 있다면 방어를 넣고 같은 요청을 다시 보내는 단계가 빠진 것이다.
