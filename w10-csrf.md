---
layout: default
title: 내 브라우저가 대신 보낸 요청 — CSRF와 Origin
order: 10
group: course
summary: 다른 사이트에서 시작된 요청이 내 세션으로 이메일을 바꾸는 것을 관찰하고, 서버에 Origin 확인과 쿠키 설정을 넣는다.
checks: [w10-csrf, w10-ws-origin]
---

이번 주를 마치면 아래 세 가지를 할 줄 알게 된다.

- origin과 site의 차이를 설명하고 CSRF가 성립하는 조건을 말한다.
- 다른 사이트에서 온 요청이 로그인한 사용자의 이메일을 바꾸는 것을 시험한다.
- 서버에 Origin 확인과 쿠키 설정을 넣고 판정을 통과한다.

<p class="lab-reset"></p>

## 1. 배우기

### 브라우저는 쿠키를 알아서 붙인다

지난주 XSS는 공격자의 글자가 우리 페이지 **안에서** 해석되는 문제였다. 이번 주는 반대다. 공격자는 우리 사이트 **밖에** 있고 자기 사이트에서 피해자의 브라우저가 우리 서버로 요청을 보내게 만든다.

CSRF(Cross-Site Request Forgery, 교차 사이트 요청 위조)는 브라우저와 서버가 쿠키를 다루는 방식 때문에 일어난다. 브라우저는 서버에 요청을 보낼 때 그 서버가 준 쿠키를 자동으로 붙이고 요청이 어느 페이지에서 시작됐는지는 따지지 않는다. 서버는 쿠키가 맞으면 로그인한 사용자가 직접 보낸 요청이라고 믿는다.

비유하자면 쿠키는 단골 가게 도장이고 브라우저는 편지마다 그 도장을 자동으로 찍어 주는 비서다. 누가 편지를 쓰라고 시켰는지는 비서가 따지지 않는다. 가게도 도장만 보고 주문을 받는다.

MDN은 CSRF가 성립하는 조건으로 아래 세 가지를 든다.

1. 서버의 상태를 바꾸는 요청이 있다. 이메일 변경, 송금, 비밀번호 변경이 그렇다.
2. 사용자를 **쿠키만으로** 확인한다.
3. 요청에 담길 값을 공격자가 미리 알 수 있다.

CSRF에서 공격자는 응답을 읽지 못한다. 그래도 요청이 서버에 도착해서 상태가 바뀌면 목적은 이미 이룬 셈이다.

### origin과 site

두 사이트가 서로 같은지 다른지는 두 기준으로 따로 따진다. 이 둘을 구분해야 뒤의 방어 수단을 이해할 수 있다.

- **origin(출처)**은 scheme + host + port다. 셋이 모두 같아야 same-origin이다.
- **site(사이트)**는 scheme + 등록 가능한 도메인(eTLD+1)이다. 서브도메인과 **포트는 보지 않는다**.

| 비교 | same-origin | same-site |
|---|---|---|
| `https://www.example.com:443` 과 `https://www.example.com` | 같다 (443이 https 기본 포트) | 같다 |
| `https://www.example.com:443` 과 `https://www.example.com:80` | 다르다 (포트 다름) | 같다 (포트는 안 본다) |
| `https://www.example.com` 과 `https://login.example.com` | 다르다 | 같다 |
| `http://example.com` 과 `https://example.com` | 다르다 | 다르다 (scheme이 다름) |

등록 가능한 도메인은 Public Suffix List로 정한다. `github.io`가 목록에 있으므로 `a.github.io`와 `b.github.io`는 서로 다른 site다.

> 포트가 다르면 다른 origin이지만 같은 site다. 쿠키의 SameSite는 site 기준이라서 포트가 다른 두 서비스 사이에서는 아무것도 막아 주지 않는다.
{: .key}

### 방어 순서

OWASP CSRF 치트시트는 방어를 순서대로 안내한다.

1. **프레임워크 내장 CSRF 보호를 확인하고 그것을 쓴다.** 1순위다.
2. 내장 보호가 없으면 상태를 바꾸는 모든 요청에 CSRF 토큰을 넣고 서버에서 검증한다.
3. 최신 브라우저만 대상이라면 `Sec-Fetch-Site` 같은 Fetch Metadata 헤더를 활용할 수 있다. 이때도 헤더가 없는 경우의 대체 수단이 필요하다.
4. 심층 방어로 아래 중 최소 하나를 더한다. SameSite 쿠키, 민감한 동작의 사용자 확인, 표준 헤더(`Origin`)로 출처 확인.
5. 상태를 바꾸는 일에 GET 요청을 쓰지 않는다.

이번 주 실습에서는 4번의 Origin 확인과 SameSite를 직접 다룬다. 이 실습 서버에는 프레임워크도 토큰 기능도 없지만 현실에서는 1번과 2번이 먼저다. Origin 확인과 SameSite는 겹겹이 쌓는 층이고 하나만으로 끝내지 않는다.

`Origin` 헤더는 요청이 어느 출처에서 시작됐는지 알려 준다. 확인할 때는 헤더가 없거나 `Origin: null`인 경우를 주의한다. OWASP는 이 둘이 같은 출처 요청의 증거가 아니라고 한다. 값이 우리 출처와 정확히 같을 때만 통과시키고 나머지는 거부한다.

### SameSite 쿠키와 그 한계

SameSite는 쿠키 속성으로 브라우저에 "다른 site에서 시작된 요청에는 이 쿠키를 붙이지 말라"고 알린다.

| 값 | 동작 |
|---|---|
| `Strict` | 같은 site에서 시작된 요청에만 쿠키를 보낸다 |
| `Lax` | 다른 site에서 와도 최상위 탐색(주소창 이동, 링크 클릭)이면서 안전한 메서드(GET 등)일 때는 보낸다. `fetch()`, `<img>`, `<iframe>`, POST 폼 제출은 제외된다 |
| `None` | 항상 보낸다. `Secure`가 필요하다 |

SameSite에도 한계는 몇 가지 있다.

- **기본값이 브라우저마다 다르다.** 속성을 쓰지 않으면 Chromium 계열 브라우저는 `Lax`로 취급하지만 Firefox와 Safari는 그렇지 않다. 그래서 명시해야 한다.
- 기본값으로 적용된 `Lax`에는 예외가 있다. 쿠키가 설정된 지 2분 이내라면 최상위 cross-site POST에도 붙는다.
- `Lax`는 서버가 GET으로 상태를 바꾸거나 메서드 오버라이드(`_method`)를 받아 주면 뚫린다.
- site 단위라서 서브도메인을 믿어야 한다. MDN은 같은 site 보호에 기대려면 사이트의 모든 서브도메인을 신뢰해야 한다고 한다.

### CORS는 읽기를 통제한다

CORS(Cross-Origin Resource Sharing)를 CSRF 방어로 착각하기 쉽다. CORS는 다른 출처의 스크립트가 **응답을 읽도록** 서버가 허락하는 규칙이다. 폼 제출처럼 보이는 단순 요청은 서버 동의 없이 전송된다. 그래서 CORS를 엄격하게 설정해도 요청은 도착하고 상태는 바뀐다. PortSwigger도 CORS는 CSRF 같은 공격에 대한 보호가 아니라고 못 박는다.

단순 요청은 메서드가 GET, HEAD, POST인 요청이다. 다만 헤더가 정해진 범위 안이고 `Content-Type`이 `application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain` 중 하나일 때만 그렇다. JSON API라도 서버가 `text/plain` 같은 단순 형식을 받아 주면 CSRF에 취약하다. `application/json`만 받아들이게 하는 것도 방어가 된다.

### WebSocket은 서버가 Origin을 직접 확인한다

WebSocket은 HTTP 요청 하나(핸드셰이크)로 시작하고 이 요청에도 브라우저가 쿠키를 자동으로 붙인다. 그런데 WebSocket에는 동일 출처 정책과 CORS가 적용되지 않는다. 서버가 `Origin` 헤더를 직접 확인하지 않으면 어느 사이트에서든 연결이 열린다.

이 문제를 CSWSH(Cross-Site WebSocket Hijacking)라고 한다. 핸드셰이크가 쿠키에만 의존하고 CSRF 토큰이 없을 때 성립한다. 연결이 양방향이라서 일반 CSRF와 다르게 공격자가 **응답까지 읽는다.** 방어하려면 핸드셰이크에서 `Origin`을 허용 목록과 비교한다. 여기에 SameSite 쿠키를 겹치고 필요하면 CSRF 토큰도 더한다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| CORS를 막아 뒀으니 CSRF는 안전하다 | CORS는 응답 읽기를 통제한다. 단순 요청은 이미 서버에 도착해서 실행된다 |
| 요즘은 SameSite=Lax가 기본이라 CSRF는 끝났다 | Chromium 계열만 그렇다. 기본 `Lax`에는 2분 예외가 있고 GET 상태 변경과 형제 서브도메인은 그대로 뚫린다. 명시해야 한다 |
| 포트가 다르면 다른 사이트다 | 다른 origin이지만 같은 site다. SameSite 쿠키가 붙는다 |
| POST로 바꾸면 CSRF를 막는다 | 숨은 폼을 자동 제출해서 POST도 보낼 수 있다 |
| JSON API는 CSRF가 없다 | 서버가 `text/plain`이나 폼 형식도 받아 주면 생긴다 |
| CSRF 토큰만 있으면 된다 | XSS가 하나라도 있으면 모든 CSRF 방어가 무력해진다 |

## 2. 해 보기

아래 블록은 내 브라우저 역할을 한다. [복사]해서 `localhost:3000`의 콘솔에 붙여넣으면 내 PC의 실습 서버로 요청이 간다. 코드를 고쳐서 보내도 된다. 실제 인터넷으로는 아무것도 나가지 않는다.

`lab.origin`은 요청이 시작된 페이지의 출처를 뜻한다. 내 PC에서는 항상 `http://localhost:3000`이고 우리 서버와 같다. 이 글의 상자 중에는 `lab.origin = 'http://other.example'`처럼 값을 바꿔 "다른 사이트의 페이지에서 보낸 요청"을 흉내 내는 것이 있다. 그런데 진짜 브라우저는 출처를 속이지 못한다. 그래서 **내 PC 서버에서는 이 줄이 아무 효과가 없고** 콘솔에 경고만 나온다. `lab.origin`을 바꾸는 상자는 내 PC에서 항상 같은 출처의 정상 요청처럼 `200`이 나온다. 고장이 아니다.

정리하면 이렇다. `lab.origin`을 바꾸는 상자의 결과는 글 맨 위 "실습할 곳"을 **이 페이지 안**으로 바꿔서 본다. 내 PC 서버가 진짜로 막는지는 `node check.js w10-csrf`와 `node check.js w10-ws-origin`으로 확인한다. 판정 프로그램은 서버에 직접 다른 출처 헤더를 실어 보내기 때문에 내 PC에서도 속일 수 있다.

### 2-1. 앨리스로 로그인한다

```js
const r = await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
console.log(r.status, await r.json());
```
{: .run}

`200 { ok: true }`가 나오면 로그인됐다. 세션 쿠키는 브라우저가 보관한다.

### 2-2. 같은 사이트에서 이메일을 바꾼다 (정상 요청)

기준으로 삼을 정상 결과부터 얻어 둔다.

```js
console.log('출처:', lab.origin);
const r = await fetch('/api/me/email', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'alice-new@example.test' })
});
console.log(r.status, await r.json());
```
{: .run}

`200`과 함께 바뀐 이메일이 나온다. 앨리스가 우리 사이트의 화면에서 직접 바꿨으니 정상 요청이다.

### 2-3. 다른 사이트에서 같은 요청을 보낸다

실행하기 전에 예상해 본다. 요청이 `http://other.example`에서 시작됐다면 서버는 어떻게 답해야 할까?

```js
lab.origin = 'http://other.example';
const r = await fetch('/api/me/email', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'changed@example.test' })
});
console.log(r.status, await r.json());
lab.origin = 'http://localhost:3000'; // 출처를 원래대로
```
{: .run}

`200`이 나오고 이메일이 `changed@example.test`로 바뀐다. 앨리스는 이 요청을 보낸 적이 없고 다른 사이트의 페이지가 앨리스의 브라우저를 시켜 보냈다. 서버는 앨리스의 쿠키를 보고 그대로 받아 줬다. (내 PC에서는 출처를 바꿀 수 없어서 콘솔에 경고가 한 줄 더 나온다. 결과는 같지만 실제로는 같은 출처의 요청이다. 위 설명을 다시 읽는다.)

응답만 믿지 말고 DB도 열어 본다.

<p class="lab-db" data-table="users"></p>

`id: 1`의 `email`이 바뀌어 있다.

참고로 "이 페이지 안" 모드의 가짜 브라우저는 서버가 `SameSite`를 지정하지 않은 쿠키를 다른 출처의 요청에도 붙인다. 속성이 없을 때 `Lax`로 취급하는 것은 Chromium 계열의 동작이고 모든 브라우저가 그렇지는 않다. 이 모드는 속성을 지정하지 않았을 때 쿠키가 붙는 쪽의 브라우저를 흉내 낸다.

### 2-4. 판정한다

아래 세 가지 질문에 차례로 답한다.

1. 요청에 유효한 세션 쿠키가 있었는가? → 있었다. 로그인은 정상이다.
2. 요청은 사용자의 의도에서 나왔는가? → 아니다. 다른 사이트에서 시작됐다.
3. 서버는 상태를 바꿨는가? → **그렇다.** DB의 이메일이 바뀌었다.

로그인은 정상이었으니 요청이 어디서 시작됐는지 살피지 않은 서버 쪽이 문제다.

### 2-5. WebSocket도 다른 출처에서 열린다

이번에는 다른 출처에서 WebSocket 연결을 연다. 앨리스의 채팅방 `room-a`로 메시지를 하나 보내 본다. (내 PC에서는 `lab.origin`이 바뀌지 않으므로 같은 출처에서 연 연결이 되고, 서버 로그에는 `origin=http://localhost:3000`이 찍힌다. 다른 출처의 모습은 "이 페이지 안" 모드에서 본다.)

```js
lab.origin = 'http://other.example';
const ws = new WebSocket('ws://localhost:3000/ws');
ws.onopen = () => {
  console.log('연결됨');
  ws.send(JSON.stringify({ type: 'chat.send', roomId: 'room-a', text: '안녕' }));
};
ws.onmessage = (e) => console.log('받음', e.data);
ws.onerror = () => console.log('오류');
ws.onclose = (e) => console.log('닫힘', e.code);
await sleep(100);
lab.origin = 'http://localhost:3000';
```
{: .run}

`연결됨`이 나오고 이어서 서버가 돌려준 `chat.message`가 보인다. "이 페이지 안" 모드의 서버 로그에는 `user=1 origin=http://other.example`이 찍힌다. 다른 출처에서 연 연결이 앨리스의 세션으로 인정됐고 앨리스가 받는 응답을 읽을 수도 있다.

## 3. 막기

이제 서버 개발자 자리에 앉는다. 코드를 고쳐서 `local/server.js`에 넣고 서버를 껐다 켠 뒤 2번의 요청을 다시 실행해 본다. 앞 주의 수정은 `server.js`에 그대로 둔다. 내 PC 서버에서는 `lab.origin`을 바꾸는 상자가 막힌 결과를 보여 주지 못하므로 3-1과 3-2의 확인은 4번 판정으로 한다.

시작하기 전에 서버를 한 번 껐다 켠다(`Ctrl+C` 뒤 `node server.js`). 앨리스의 이메일이 처음 값으로 돌아간다.

### 3-1. 이메일 변경에 Origin 확인을 넣는다

할 일: 요청의 `Origin` 헤더가 우리 출처(`http://localhost:3000`)와 정확히 같지 않으면 `403 bad_origin`으로 거부한다. 이메일 값이 문자열이고 `@`를 포함하는지도 검사한다. 위반하면 `400 bad_email`이다.

```js
app.post('/api/me/email', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const u = await db.users.update(req.session.userId, { email: req.body.email });
  res.json({ ok: true, email: u.email });
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 어디서 읽나</summary>

요청 헤더는 `req.headers`에 있다. 헤더 이름은 소문자로 `req.headers.origin`이다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 어떻게 비교하나</summary>

허용할 출처를 상수 하나로 정해 두고 `!==`로 완전히 같은지 가린다. `includes`나 `startsWith`로 비교하면 `http://localhost:3000.other.example` 같은 값이 통과할 수 있다. 헤더가 없을 때도 같지 않다고 나와 거부되니 이쪽이 안전하다.

</details>

<details class="hint" markdown="1">
<summary>힌트 3 — 순서</summary>

로그인 확인(401) 다음에 출처 확인(403)을 하고 값 검사(400)는 그다음이다. `db.users.update`는 마지막이다. 검사 전에 update가 실행되면 응답이 403이어도 DB는 바뀐다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
const ALLOWED_ORIGIN = 'http://localhost:3000';

app.post('/api/me/email', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  // 다른 사이트에서 온 요청이면 거부
  if (req.headers.origin !== ALLOWED_ORIGIN) return res.status(403).json({ error: 'bad_origin' });
  const { email } = req.body;
  if (typeof email !== 'string' || !email.includes('@')) return res.status(400).json({ error: 'bad_email' });
  const u = await db.users.update(req.session.userId, { email });
  res.json({ ok: true, email: u.email });
});
```
{: .server}

- 허용 출처를 상수로 두고 정확히 같을 때만 통과시킨다. `Origin`이 없거나 `null`이어도 같지 않으므로 거부된다.
- 순서는 401, 403, 400 다음에 update다. 거부할 요청은 DB에 닿기 전에 끝난다.
- 실제 서비스에서는 프레임워크의 내장 CSRF 보호를 먼저 쓴다. 이 실습 서버에는 그것이 없어서 Origin 확인을 직접 넣었다.

</details>

3-1을 `server.js`에 넣고 서버를 다시 켠 뒤 2-3의 요청을 다시 보내 본다. 서버를 켜면 로그인이 사라지므로 이 상자가 로그인부터 한다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
const change = async (email) => {
  const r = await fetch('/api/me/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email })
  });
  console.log(lab.origin, r.status, await r.json());
};
lab.origin = 'http://other.example';
await change('changed@example.test');
lab.origin = 'http://localhost:3000';
await change('alice-new@example.test');
```
{: .run}

답안대로 적용했다면 "이 페이지 안" 모드에서는 다른 출처의 요청이 `403 { error: 'bad_origin' }`이고 같은 출처의 요청은 `200`이다. 내 PC 서버에서는 출처를 바꿀 수 없어 두 줄 모두 `200`이 나온다. 막혔는지는 `node check.js w10-csrf`로 본다.

### 3-2. WebSocket 핸드셰이크에서 Origin을 확인한다

할 일: `wss.verifyOrigin`에 함수를 넣는다. 연결 요청의 `Origin`이 `http://localhost:3000`일 때만 `true`를 돌려준다. `false`를 돌려주면 서버는 연결을 거부한다.

아래 한 줄은 지금 `server.js`에 없다. 새로 넣는 코드이므로 `start();` 줄 바로 위에 넣는다.

```js
wss.verifyOrigin = undefined;   // 지금은 비어 있다. 함수로 바꿔 완성한다
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 함수가 받는 값</summary>

`verifyOrigin`은 `Origin` 헤더의 값을 하나 받는다. 같은지 비교한 결과 `true` 또는 `false`를 돌려주면 된다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
wss.verifyOrigin = (origin) => origin === 'http://localhost:3000';   // WebSocket은 SameSite 쿠키·CORS가 막아 주지 않으므로 핸드셰이크에서 직접 검사
```
{: .server}

- 이 줄은 3-1의 `const ALLOWED_ORIGIN`에 기대지 않고 주소를 직접 적었다. 3-1의 상수와 같은 이름의 `const`를 한 번 더 쓰면 서버가 켜지지 않기(`SyntaxError`) 때문이다.
- `wss.verifyOrigin = undefined;` 줄을 만들었다면 그 줄은 지우고 이 줄로 바꾼다.
- 연결을 연 다음에 확인하면 늦다. 핸드셰이크 단계에서 거부해야 한다.
- 허용 출처가 여러 개면 목록으로 두고 완전 일치로 비교한다.

</details>

적용한 뒤 "이 페이지 안" 모드에서 2-5를 다시 실행하면 `연결됨` 대신 `오류`와 `닫힘 1006`이 나오고 서버 로그에 `WebSocket 연결 거부: HTTP 403 (Origin http://other.example)`가 찍힌다. 내 PC에서는 출처를 바꿀 수 없으므로 `node check.js w10-ws-origin`으로 확인한다.

### 3-3. 세션 쿠키에 SameSite를 명시한다

Origin 확인은 서버가 하는 검사다. 두 번째 층인 SameSite는 브라우저에게 쿠키를 아예 붙이지 말라고 알린다. 로그인 코드에서 쿠키를 만드는 부분만 고친다.

할 일: `res.cookie('sid', sid)`에 `httpOnly: true`와 `sameSite: 'Lax'`를 넣는다. 2주차에서 이미 했다면 `server.js`의 그 줄이 아래 정답과 같은지 확인만 하고 넘어간다. 8주차의 로그인 횟수 제한을 넣었다면 로그인 라우트를 통째로 바꾸지 말고 `res.cookie` 한 줄만 고친다.

```js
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
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 옵션 객체</summary>

`res.cookie`는 세 번째 인자로 옵션 객체를 받는다. 이름 뒤에 값 `sid`, 그 뒤에 `{ ... }`다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await db.users.findOne({ username });
  if (!user || user.password !== password) {
    return res.status(401).json({ error: 'bad_credentials' });
  }
  if (user.disabled) return res.status(403).json({ error: 'account_disabled' });
  const sid = sessions.create(user.id);
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'Lax' });
  res.json({ ok: true });
});
```
{: .server}

- 바꾼 곳은 `res.cookie` 한 줄이다. 라우트를 통째로 붙이면 8주차의 횟수 제한이 지워질 수 있으니 이 줄만 바꾼다.
- `sameSite`를 명시했다. 기본값에 기대면 브라우저에 따라 결과가 달라진다.
- `Lax`는 일반적인 링크 이동에서는 쿠키를 보내므로 로그인 상태가 유지되고 다른 사이트에서 보낸 `fetch`와 POST에는 붙지 않는다.
- 실제 서비스에서는 `Secure`도 넣는다. `Secure`는 HTTPS 연결에서만 쿠키를 보내는 속성이다. 이 실습 서버는 HTTP라서 뺐다.
- SameSite만으로는 부족하다. site 단위라서 같은 site의 다른 서브도메인이나 다른 포트에서 온 요청은 막지 못한다. 그래서 3-1의 Origin 확인과 함께 쓴다.

</details>

적용한 뒤 로그인부터 다시 하고 다른 출처의 요청을 보낸다. "이 페이지 안" 모드에서 3-1과 3-3을 모두 적용했다면 쿠키가 아예 붙지 않으므로 서버는 누구인지 모르고 `401`로 답한다. 내 PC에서는 같은 출처의 요청이라 `200`이 나온다. 이때 `쿠키: []`가 나오는 것은 `HttpOnly` 쿠키를 콘솔에서 읽을 수 없어서다. 쿠키 속성은 Application 탭에서 `HttpOnly`와 `SameSite` 칸으로 확인한다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
console.log('쿠키:', JSON.stringify(lab.cookies()));
lab.origin = 'http://other.example';
const r = await fetch('/api/me/email', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'changed@example.test' })
});
console.log(r.status, await r.json());
lab.origin = 'http://localhost:3000';
```
{: .run}

두 층은 서로를 보완한다. SameSite를 빼먹어도 Origin 확인이 막아 주고 그 반대도 마찬가지다.

## 4. 판정

고친 서버가 실제로 막는지 자동으로 검사한다. 판정은 앨리스로 로그인한 뒤 다른 출처와 같은 출처에서 요청을 보내 보고 응답과 DB를 함께 살핀다.

**다른 사이트에서 온 이메일 변경 거부**

<p class="lab-check" data-check="w10-csrf"></p>

**WebSocket Origin 확인**

<p class="lab-check" data-check="w10-ws-origin"></p>

"아직 취약"이 나오면 이유를 읽고 3번으로 돌아간다. 자주 걸리는 지점은 이렇다.

- 다른 출처는 막았는데 같은 출처의 정상 요청까지 막았다. 허용 출처 문자열이 `http://localhost:3000`과 정확히 같은지 확인한다.
- WebSocket은 막았는데 같은 출처의 연결까지 닫혔다. `verifyOrigin`이 `true`를 돌려주는 경우가 있는지 따져 본다.
- `verifyOrigin`을 적용했는데 반응이 없다. 서버 코드를 `local/server.js`에 넣고 저장했는지, 서버를 다시 켰는지 점검한다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

`https://shop.example.com`과 `https://shop.example.com:8443`은 same-origin인가 same-site인가. SameSite 쿠키는 어떻게 되는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

포트가 달라서 cross-origin이지만 scheme과 등록 가능한 도메인이 같으므로 same-site다. SameSite 쿠키는 전송된다.

</details>

CORS 설정이 엄격한데도 CSRF가 가능한 이유는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

CORS는 다른 출처의 스크립트가 응답을 읽는 것을 통제할 뿐이다. 폼 형식의 단순 요청은 사전 확인(preflight) 없이 쿠키와 함께 서버에 도착해 처리된다. 상태는 이미 바뀐 뒤다.

</details>

WebSocket 연결에 Origin 확인이 따로 필요한 이유는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

핸드셰이크는 쿠키가 자동으로 붙는 HTTP 요청인데 WebSocket에는 동일 출처 정책이나 CORS가 적용되지 않는다. 서버가 `Origin`을 직접 확인하지 않으면 어느 사이트에서든 연결이 열리고 공격자가 응답까지 읽는다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] 프레임워크에 내장 CSRF 보호가 있는지 찾고 켜져 있는지 확인했다.
- [ ] 상태를 바꾸는 API(POST, PUT, PATCH, DELETE)의 목록을 적었다.
- [ ] GET 요청이 상태를 바꾸는 곳이 없는지 살폈다.
- [ ] 세션 쿠키에 `SameSite`를 명시했는지 개발자 도구의 Application 탭에서 점검했다.
- [ ] 개발자 도구 Network 탭에서 요청의 `Origin`, `Cookie`, `Sec-Fetch-Site` 헤더를 봤다.
- [ ] WebSocket을 쓴다면 핸드셰이크에서 `Origin`을 허용 목록과 비교하는 코드가 있는지 찾았다.

### 다음 주

11주차는 SQL Injection과 비밀 관리다. 이번 주는 요청이 어디서 왔는지를 서버가 확인하는 방법을 배웠다. 요청에 든 값이 쿼리의 구조를 바꾸지 못하게 하는 방법은 [11주차](w11-sqli.html)에서 이어서 다룬다.

### 더 읽을 곳

- [OWASP, Cross-Site Request Forgery Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)
- [MDN, Cross-site request forgery (CSRF)](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/CSRF)
- [web.dev, Understanding "same-site" and "same-origin"](https://web.dev/articles/same-site-same-origin)
- [MDN, Set-Cookie (SameSite)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
- [PortSwigger, Cross-site WebSocket hijacking](https://portswigger.net/web-security/websockets/cross-site-websocket-hijacking)
- [OWASP, WebSocket Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html)
