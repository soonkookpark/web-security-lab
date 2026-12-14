---
layout: default
title: 연결된 뒤에도 매번 묻는다 — WebSocket 메시지 검증
order: 6
group: course
summary: 채팅 WebSocket에 다른 방으로 보내기, 보낸 사람 위조, 깨진 JSON을 시험하고, 메시지마다 검증하는 핸들러로 고친다.
checks: [w6-ws-json, w6-ws-room, w6-ws-format, w6-ws-from]
---

이번 주를 마치면 세 가지를 할 수 있다.

- HTTP와 WebSocket의 차이를 설명하고 인증은 연결 때 한 번 하지만 인가는 메시지마다 해야 하는 이유를 말한다.
- 다른 방으로 보내기, 보낸 사람 위조, 깨진 JSON 세 가지를 시험해 본다.
- 메시지 핸들러에 예외 처리, 형식 검사, 방 권한 확인, 보낸 사람 고정을 넣고 판정을 통과한다.

<p class="lab-reset"></p>

## 1. 배우기

### HTTP와 WebSocket

HTTP는 요청 하나에 응답 하나다. 요청마다 쿠키가 따라가고 서버는 요청마다 "누구이고 이걸 해도 되는가"를 물을 수 있다.

WebSocket은 다르다. 처음에 HTTP 요청 하나로 시작한다. 이것을 **핸드셰이크**라고 한다. 클라이언트가 `Upgrade: websocket`이 담긴 GET 요청을 보내고 서버가 `101 Switching Protocols`로 답하면 같은 연결이 양방향 통로로 바뀐다. 그 뒤로는 연결이 열려 있는 동안 클라이언트와 서버가 서로 원할 때 메시지를 보낸다.

| | HTTP | WebSocket |
|---|---|---|
| 연결 | 요청마다 | 한 번 열고 계속 유지 |
| 방향 | 클라이언트가 묻고 서버가 답한다 | 양쪽이 먼저 보낼 수 있다 |
| 쿠키 | 요청마다 붙는다 | 핸드셰이크 때만 붙는다 |
| 서버가 묻는 시점 | 요청마다 | 메시지마다 직접 묻지 않으면 묻지 않는다 |

마지막 줄이 이번 주의 핵심이다. HTTP에서는 라우트가 호출될 때마다 검사 코드가 실행되는 구조가 자연스럽다. WebSocket에서는 검사를 메시지 핸들러에 넣지 않으면 연결 뒤에는 아무도 묻지 않는다.

> 인증은 연결할 때 한 번이면 된다. 인가는 메시지마다 다시 묻는다. 건물에 들어올 때 출입증을 한 번 봤다고 해서 모든 층의 문을 열어 줄 수는 없다.
{: .key}

### 메시지는 전부 신뢰할 수 없는 입력이다

연결이 인증된 사용자의 것이어도 그 연결로 오는 메시지는 사용자가 만든 값이다. 5주차의 원칙이 그대로 적용된다.

- **형식.** JSON인가, `type`이 알려진 값인가, `text`가 문자열이고 길이가 허용 범위인가.
- **권한.** 이 사용자가 이 방에 보낼 수 있는가.
- **출처.** 이 메시지를 누가 보냈는가. 메시지 안의 `from` 필드는 보낸 사람이 적은 값이다. 서버가 아는 값은 연결에 묶인 사용자 번호(`ws.userId`)다. 보낸 사람은 서버가 정한다.

### 잘못된 JSON 하나로 서버가 죽을 수 있다

서버가 메시지를 `JSON.parse(raw)`로 읽는다고 하자. 올바르지 않은 JSON이 오면 `JSON.parse`는 예외를 던진다. 이 예외를 잡는 곳이 없으면 Node.js 서버에서는 처리되지 않은 예외로 프로세스가 중단될 수 있다. 연결 하나가 아니라 서버 전체가 멈추고 같은 서버에 붙어 있던 다른 사용자까지 끊긴다. 글자 하나로 만들 수 있는 서비스 거부다.

외부에서 온 값을 해석하는 곳에는 `try/catch`를 둔다. 실패하면 오류 응답을 보내고 다음 메시지를 기다린다.

### 크기와 횟수도 제한한다

메시지 크기와 보내는 횟수에도 상한이 필요하다. OWASP는 메시지 크기를 64KB 이하 정도에서 시작하라고 하고 횟수는 분당 100건을 시작점으로 소개한다. 이 상한은 8주차에서 다룬다.

종료 코드는 연결을 끊을 때 이유를 알려 주는 숫자다. 1000은 정상 종료, 1008은 정책 위반, 1009는 메시지가 너무 큼, 1011은 서버 내부 오류다. 4000~4999는 앱끼리 약속해서 쓰는 사설 범위다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| 연결할 때 인증했으니 끝이다 | 연결은 오래 살아 있다. 메시지마다 인가를 확인한다 |
| 메시지의 `from`을 보면 누가 보냈는지 안다 | `from`은 보낸 사람이 적은 값이다. 서버가 연결에 묶어 둔 사용자를 쓴다 |
| WebSocket에도 CORS와 동일 출처 정책이 적용된다 | 적용되지 않는다. 핸드셰이크 때 서버가 `Origin`을 직접 검사해야 한다(10주차) |
| 클라이언트가 보내는 JSON은 우리 앱이 만들었으니 올바르다 | 연결 주소만 알면 누구나 직접 보낼 수 있다 |
| 예외는 연결 하나만 끊는다 | 잡히지 않은 예외는 서버 프로세스를 멈출 수 있다 |

## 2. 해 보기

아래 블록은 내 브라우저 역할을 한다. `localhost:3000`의 콘솔에서 내 PC의 실습 서버에 `WebSocket`으로 연결한다. 실제 인터넷으로는 아무것도 나가지 않는다.

실습 서버에는 방이 둘 있다. `room-a`에는 앨리스(id 1)가, `room-b`에는 밥(id 2)이 들어 있다. 방 멤버는 DB에서 볼 수 있다.

<p class="lab-db" data-table="rooms"></p>

### 2-1. 정상 메시지를 보낸다

앨리스로 로그인하고 자기 방 `room-a`에 메시지를 보낸다. 로그인할 때 받은 세션 쿠키가 연결 핸드셰이크에 붙는다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});

const ws = new WebSocket('ws://localhost:3000/ws');
ws.onopen = () => {
  ws.send(JSON.stringify({ type: 'chat.send', roomId: 'room-a', text: '안녕' }));
};
ws.onmessage = (e) => console.log('받음', e.data);
await sleep(200);
```
{: .run}

`받음 {"type":"chat.message","roomId":"room-a","from":1,"text":"안녕"}`이 한 줄 나온다. 방 멤버에게 메시지가 전달됐고 `from`은 앨리스의 id인 1이다. 이 결과가 기준이다.

### 2-2. 내가 속하지 않은 방에 보낸다

앨리스는 `room-b`의 멤버가 아니다. 그 방에 보내 본다. 방 안에 밥이 있는지 보려고 밥도 연결한다. 한 블록 안에서 앨리스와 밥이 각자 로그인한 연결을 따로 연다.

```js
const login = (name) => fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: name, password: name + '-pass' })
});
const open = (ws) => new Promise((resolve) => { ws.onopen = resolve; });

await login('alice');
const a = new WebSocket('ws://localhost:3000/ws');
a.onmessage = (e) => console.log('앨리스가 받음', e.data);
await open(a);

await login('bob');
const b = new WebSocket('ws://localhost:3000/ws');
b.onmessage = (e) => console.log('밥이 받음', e.data);
await open(b);

a.send(JSON.stringify({ type: 'chat.send', roomId: 'room-b', text: '침입' }));
await sleep(200);
```
{: .run}

`밥이 받음 {"type":"chat.message","roomId":"room-b","from":1,"text":"침입"}`이 나온다. 앨리스는 `room-b`에 들어간 적이 없는데 서버가 방 멤버를 확인하지 않고 전달했다. 연결할 때 인증은 했지만 이 메시지를 이 방에 보내도 되는지는 아무도 묻지 않았다.

### 2-3. 보낸 사람을 속인다

앨리스가 `from`에 밥의 id인 2를 적어 보낸다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});

const ws = new WebSocket('ws://localhost:3000/ws');
ws.onopen = () => {
  ws.send(JSON.stringify({ type: 'chat.send', roomId: 'room-a', text: '나는 밥이다', from: 2 }));
};
ws.onmessage = (e) => console.log('받음', e.data);
await sleep(200);
```
{: .run}

`받음 {"type":"chat.message","roomId":"room-a","from":2,"text":"나는 밥이다"}`가 나온다. 로그인한 사용자는 앨리스인데 `from`이 2다. 받는 사람의 화면에는 밥이 한 말로 보인다. 서버가 메시지 안의 `from`을 그대로 전달했다.

### 2-4. JSON이 아닌 글자를 보낸다

마지막은 서버를 멈추는 시험이다. 방 이름도 보낸 사람도 필요 없다. JSON이 아닌 글자 하나면 된다. 이 실습은 내 PC의 실습 서버에서만 한다.

**이 상자는 서버를 일부러 꺼 버린다.** 실행하면 서버 터미널에 `SyntaxError: ... is not valid JSON` 같은 오류가 찍히고 서버 프로그램이 끝난다. 고장이 아니라 이 시험이 보여 주려는 결과다. 실행한 뒤에는 2-5의 방법으로 서버를 다시 켠다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});

const ws = new WebSocket('ws://localhost:3000/ws');
ws.onopen = () => ws.send('이건 JSON이 아니다');
ws.onclose = (e) => console.log('연결 닫힘', e.code);
await sleep(200);

try {
  await fetch('/api/me');
} catch (e) {
  console.log('fetch 실패:', e.message);
}
```
{: .run}

두 줄이 나온다. `연결 닫힘 1006`, 그리고 `fetch 실패: Failed to fetch`.

`1006`은 정상적인 닫힘 절차 없이 연결이 끊겼다는 표시다. 이어서 WebSocket과 관계없는 `/api/me` 요청까지 실패했다. 서버 프로세스가 멈췄기 때문이다. 서버 터미널에는 `SyntaxError: Unexpected token ... is not valid JSON`과 함께 오류가 난 줄이 찍히고 `node server.js`가 끝나 있다. (이 페이지 안 모드에서는 대신 `[치명적] 처리되지 않은 예외로 서버 프로세스가 중단됐습니다`가 보인다.) 메시지 하나 때문에 모든 사용자의 서비스가 멈췄다.

판정은 이렇게 한다.

1. 다른 방으로 보낸 메시지가 전달됐는가? → **그렇다.**
2. 위조한 `from`이 그대로 전달됐는가? → **그렇다.**
3. 서버가 해석하지 못한 입력 하나로 멈췄는가? → **그렇다.**

세 가지 모두 서버 쪽 문제다.

### 2-5. 서버를 되살린다

서버가 멈추면 터미널에 오류가 찍히고 프로그램이 끝난다. 그 상태에서는 아무 요청도 처리되지 않는다. 같은 터미널에서 `node server.js`를 다시 실행한다. 지금까지의 데이터와 로그인도 처음 상태로 돌아간다.

<p class="lab-reset"></p>

## 3. 막기

이제 서버 개발자 자리에 앉는다. 아래는 지금 `local/server.js`에 들어 있는 WebSocket 코드다. 직접 고쳐서 `local/server.js`에 넣고 서버를 껐다 켠 뒤 2번의 요청들을 다시 실행해 본다. 서버를 켜면 로그인이 사라지므로 로그인 줄이 있는 상자부터 실행한다. 서버가 멈춰 있다면 먼저 `node server.js`로 다시 켠다. 앞 주의 수정은 `server.js`에 그대로 둔다.

할 일은 네 가지다.

1. `JSON.parse`를 `try/catch`로 감싸서 깨진 JSON에는 오류 응답을 보낸다.
2. `text`와 `roomId`의 타입과 길이를 검사하고 `type`이 모르는 값이면 거절한다.
3. `db.rooms.canPost(userId, roomId)`로 이 사용자가 이 방에 보낼 수 있는지 확인한다. 이 함수는 멤버이면 `true`를 돌려준다.
4. `from`은 `msg.from` 대신 `ws.userId`로 정한다.

오류 응답은 `{ type: 'error', code: '...' }` 모양으로 보낸다.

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

`point.grant`는 7주차에서 다룬다. 이번 주에는 그대로 둔다.

<details class="hint" markdown="1">
<summary>힌트 1 — 어디를 try/catch로 감싸나</summary>

예외가 나는 줄은 `JSON.parse(raw)` 하나다. 이 줄만 `try`로 감싸고 `catch`에서는 오류 응답을 보낸 뒤 `return`한다. 함수 전체를 감싸지 않아도 된다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 검사 순서</summary>

`JSON.parse` 다음에 `msg`가 객체인지 본다. `null`이나 숫자도 올바른 JSON이기 때문이다. 그다음 로그인 여부, 그다음 메시지 종류별 검사 순서로 간다. 앞의 검사를 통과한 값만 뒤에서 쓴다.

</details>

<details class="hint" markdown="1">
<summary>힌트 3 — 방 권한과 보낸 사람</summary>

`await db.rooms.canPost(ws.userId, msg.roomId)`가 `false`이면 거절한다. 이 줄은 `broadcast`보다 앞에 온다. 그리고 `broadcast`에 넘기는 `from` 자리에는 `ws.userId`만 쓴다. `msg.from ?? ws.userId`처럼 클라이언트 값을 우선하는 식은 남기지 않는다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
wss.on('connection', (ws, req) => {
  const fail = (code) => ws.send(JSON.stringify({ type: 'error', code }));

  ws.on('message', async (raw) => {
    // 1) 깨진 JSON이 서버를 죽이지 못하게 try/catch
    let msg;
    try { msg = JSON.parse(raw); } catch { return fail('bad_json'); }
    if (!msg || typeof msg !== 'object') return fail('bad_format');
    if (!ws.userId) return fail('unauthenticated');

    if (msg.type === 'chat.send') {
      // 2) 형식 검사
      if (typeof msg.text !== 'string' || msg.text.length < 1 || msg.text.length > 100) return fail('bad_text');
      if (typeof msg.roomId !== 'string') return fail('bad_room');
      // 3) 방 권한 검사
      if (!(await db.rooms.canPost(ws.userId, msg.roomId))) return fail('forbidden');
      // 4) 보낸 사람은 클라이언트가 말한 값(msg.from)이 아니라 서버가 아는 값
      return broadcast(msg.roomId, { type: 'chat.message', roomId: msg.roomId, from: ws.userId, text: msg.text });
    }

    if (msg.type === 'point.grant') {
      const exists = await db.pointGrants.findOne({ requestId: msg.requestId });
      if (!exists) {
        await sleep(30);
        await db.pointGrants.insert({ requestId: msg.requestId, userId: ws.userId, amount: 100 });
      }
      return ws.send(JSON.stringify({ type: 'point.granted', requestId: msg.requestId }));
    }

    fail('unknown_type');
  });
});
```
{: .server}

- `fail` 함수 하나로 오류 응답 모양을 통일했다. 클라이언트는 `type: 'error'`와 `code`만 보면 된다.
- 로그인 여부 확인을 메시지 종류 앞으로 올렸다. `chat.send`뿐 아니라 어떤 메시지든 로그인하지 않은 연결은 거절된다.
- 방 권한은 메시지마다 DB에서 다시 본다. 방 멤버가 바뀌면 다음 메시지부터 바로 반영된다.
- `from` 자리에 `ws.userId`만 쓰면 요청의 `from`은 읽히지 않는다. 있어도 무시한다.
- 맨 끝의 `fail('unknown_type')`은 어떤 검사에도 걸리지 않은 메시지 종류를 거절한다. 허용 목록 방식이다.
- 거절하는 이유를 응답에 자세히 적지 않았다. `code` 값은 개발자가 알아보는 짧은 이름이다.

</details>

고친 서버에 적용한 뒤 2번의 네 요청을 다시 실행해 본다. 2-4의 JSON이 아닌 글자는 이번에는 서버를 멈추지 않는다. `연결 닫힘`은 나오지 않고 이어지는 `fetch`도 정상 응답한다.

## 4. 판정

고친 서버가 실제로 막는지 자동으로 검사한다. 판정은 앨리스와 밥의 연결을 열고 메시지를 보내 응답을 본다. 정상 메시지가 계속 동작하는지도 함께 살핀다.

**깨진 JSON**

<p class="lab-check" data-check="w6-ws-json"></p>

**방 권한**

<p class="lab-check" data-check="w6-ws-room"></p>

**메시지 형식**

<p class="lab-check" data-check="w6-ws-format"></p>

**보낸 사람 고정**

<p class="lab-check" data-check="w6-ws-from"></p>

"아직 취약"이 나오면 이유를 읽고 3번으로 돌아간다. 자주 걸리는 지점은 이렇다.

- "서버가 중단됐습니다"가 나온다. 이전 판정이나 시험에서 서버가 멈춘 채다. `node server.js`로 다시 켠다.
- 깨진 JSON은 막았는데 `error` 응답이 오지 않는다. `catch`에서 `ws.send`로 응답을 보내는지 본다.
- 다른 방은 막았는데 정상 메시지까지 막았다. `canPost`가 `await` 없이 쓰였는지 본다. 이 함수는 약속(Promise)을 돌려준다.
- `from`이 아직 2로 나온다. `broadcast`에 `msg.from`이 남아 있다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

WebSocket에서 인증은 언제 하고 인가는 언제 하는가. 왜 둘의 시점이 다른가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

인증은 연결을 맺을 때 한 번 한다. 핸드셰이크에 쿠키가 붙기 때문이다. 인가는 메시지마다 한다. 연결은 오래 살아 있고 메시지마다 하려는 일이 다르기 때문이다. 어떤 방에 보내는지, 어떤 작업인지는 메시지를 받아 봐야 알 수 있다.

</details>

메시지 안의 `from` 필드를 믿지 않고 `ws.userId`를 쓰는 이유는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`from`은 보낸 사람이 마음대로 적을 수 있는 값이다. `ws.userId`는 연결을 맺을 때 서버가 세션에서 알아낸 값이라 클라이언트가 바꿀 수 없다. 서버가 아는 값을 근거로 삼는다. 4주차에서 `role`을 믿지 않았던 것과 같은 원칙이다.

</details>

깨진 JSON 하나로 서버가 멈춘 원인은 무엇이고 어떻게 고쳤는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`JSON.parse`가 던진 예외를 잡는 곳이 없어서 처리되지 않은 예외가 서버 프로세스를 중단시켰다. 해석하는 줄을 `try/catch`로 감싸고 실패하면 오류 응답을 보낸 뒤 다음 메시지를 기다리게 고쳤다. 파싱에 성공한 값만 나머지 검사(형식, 방 권한, `from` 고정)로 넘어간다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] 메시지 핸들러마다 "이 사용자가 이 대상에 이 작업을 해도 되는가"를 확인하는 줄이 있는지 찾았다.
- [ ] 메시지 안의 사용자 번호·이름·방 번호를 근거로 판단하는 코드를 검색했다.
- [ ] `JSON.parse`나 외부 입력을 해석하는 곳에 예외 처리가 있는지 확인했다.
- [ ] 허용하는 메시지 종류(`type`)를 목록으로 만들고, 목록에 없으면 거절하게 했다.
- [ ] 테스트 환경에서 깨진 JSON을 보내 보고 서버가 계속 응답하는지 봤다.

### 더 읽을 곳

- [OWASP WebSocket Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html) — 메시지별 인가, 입력 검증, 크기·횟수 제한
- [RFC 6455, The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455.txt) — 핸드셰이크, 종료 코드
- [MDN, CloseEvent: code](https://developer.mozilla.org/en-US/docs/Web/API/CloseEvent/code) — 종료 코드 표
- [MDN, WebSocket() constructor](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket/WebSocket) — 브라우저 API(헤더를 붙일 인자가 없다)
- [PortSwigger, Testing for WebSockets security vulnerabilities](https://portswigger.net/web-security/websockets) — 양방향 데이터를 모두 신뢰하지 않기

### 다음 주

7주차는 상태다. 로그아웃한 사용자의 WebSocket 연결이 살아 있으면 어떻게 되는지, 같은 요청이 두 번 오면 어떻게 되는지를 다룬다. 이번 주에 둔 `point.grant`가 그 실습의 재료다.
