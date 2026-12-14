---
layout: default
title: 서버는 무엇을 믿으면 안 되는가 — 요청과 신뢰 경계
order: 1
group: course
summary: 서버가 실제로 받는 요청을 읽고, 클라이언트가 보낸 값이 전부 주장이라는 것을 직접 확인한다.
---

이번 주에 할 수 있게 되는 일은 네 가지다.

- HTTP 요청과 응답을 구성 요소별로 읽는다.
- 브라우저 화면과 서버가 받는 요청이 별개라는 것을 직접 보인다.
- 서버가 믿을 수 있는 값과 믿으면 안 되는 값을 나눈다.
- HTTPS가 막아 주는 것과 못 막는 것을 말한다.

<p class="lab-reset"></p>

## 1. 배우기

### 요청과 응답

웹은 요청(request)과 응답(response)으로 돌아간다. 클라이언트(브라우저나 앱)가 요청을 보내면 서버가 응답을 돌려준다. 두 메시지는 구조가 같다. 시작줄, 헤더(header), 빈 줄, 본문(body) 순서이고 본문은 없을 수도 있다.

```text
요청
POST /api/login HTTP/1.1                      ← 시작줄: 메서드, 경로, 프로토콜
content-type: application/json                ← 헤더: 이름: 값
cookie: sid=...
                                              ← 빈 줄
{"username":"alice","password":"alice-pass"}  ← 본문

응답
HTTP/1.1 200 OK                               ← 시작줄: 프로토콜, 상태 코드, 설명
content-type: application/json; charset=utf-8 ← 헤더
set-cookie: sid=...
                                              ← 빈 줄
{"ok":true}                                   ← 본문
```

| 부분 | 무엇인가 |
|---|---|
| 메서드 | 무엇을 하려는가. GET은 읽기, POST는 보내서 처리하게 하기 |
| 경로 | 어느 자원인가. `/api/orders/1001` |
| 헤더 | 요청과 응답에 붙는 부가 정보. 쿠키도 헤더로 간다 |
| 본문 | 실어 보내는 데이터. 보통 JSON |
| 상태 코드 | 응답의 결과를 세 자리 숫자로 알려 준다 |

헤더 이름은 대소문자를 구분하지 않는다. 브라우저 개발자 도구에서 `:method`나 `:path` 같은 이름이 보이는 것은 HTTP/2가 시작줄 대신 이런 이름을 쓰기 때문이다. 의미는 같다.

메서드에는 성질이 있다. **안전**한 메서드는 의미상 읽기 전용이다. **멱등**하다는 것은 같은 요청을 여러 번 보내도 서버에 남는 결과가 한 번 보낸 것과 같다는 뜻이다.

| 메서드 | 안전 | 멱등 |
|---|---|---|
| GET, HEAD, OPTIONS | 예 | 예 |
| PUT, DELETE | 아니오 | 예 |
| POST, PATCH | 아니오 | 아니오 |

상태 코드는 자주 쓰는 것만 먼저 익힌다.

| 코드 | 뜻 |
|---|---|
| 200 | 성공 |
| 201 | 새로 만들었다 |
| 401 | 누구인지 모르겠다. 유효한 인증 정보가 없다 |
| 403 | 누구인지는 알지만 허용하지 않는다 |
| 404 | 그런 것이 없다. 있다는 사실을 알려 주지 않으려는 경우에도 쓴다 |

### 화면과 요청은 별개다

사용자는 화면을 본다. 서버는 요청을 받는다. 둘 사이에 있는 브라우저가 화면의 버튼을 요청으로 바꿔 준다. 그런데 요청은 브라우저 없이도 만들 수 있다. 개발자 도구에서 요청을 복사해 값을 고쳐 다시 보낼 수 있고 코드로 직접 보낼 수도 있다.

그래서 이런 일이 생긴다.

- 화면에서 수량을 1~5만 고르게 했다. 서버는 99가 들어온 요청도 받는다.
- 관리자 메뉴를 숨겼다. 서버는 그 주소로 온 요청을 그대로 받는다.
- 입력창에서 길이를 검사했다. 서버는 검사를 거치지 않은 요청도 받는다.

화면의 검사는 사용자를 돕는 편의 기능이다. 보안 통제가 아니다.

### 신뢰 경계

서버가 믿을 수 있는 영역과 믿을 수 없는 영역 사이의 선을 **신뢰 경계**라고 한다. 웹에서 이 선은 서버의 입구에 있다. 입구 바깥에서 온 것은 전부 서버가 통제하지 못한다.

| 서버 바깥에서 온 값 | 서버 안에 있는 값 |
|---|---|
| URL의 경로와 쿼리 | 세션 저장소에 서버가 만들어 둔 사용자 정보 |
| 헤더 | DB에 저장된 값 |
| 쿠키 | 서버 코드의 상수와 설정 |
| 본문, 숨은 입력란 | |

쿠키가 바깥 쪽에 있다는 점이 낯설 수 있다. 쿠키는 서버가 내려 준 값이지만 브라우저에 있는 동안 사용자가 고칠 수 있다. 서버로 돌아올 때는 이미 바깥에서 온 값이다. 세션 쿠키가 안전한 것은 값 자체가 뜻 없는 번호이고 그 번호가 가리키는 정보가 서버 안에 있기 때문이다.

> 클라이언트가 보낸 값은 전부 주장이다. 서버는 주장을 듣고 서버 안에 있는 근거로 판단한다.
{: .key}

"나는 관리자다", "이 주문은 내 것이다", "가격은 100원이다"라는 말이 요청에 실려 오더라도 그것은 말일 뿐이다. 4주차의 인가, 5주차의 입력 검증이 전부 이 한 문장에서 나온다.

### HTTPS가 지켜 주는 것과 못 지켜 주는 것

HTTPS는 HTTP를 TLS라는 암호화 통로 위에 올린 것이다. TLS는 세 가지를 준다.

- **암호화.** 통로 중간에서 내용을 읽을 수 없다. 핸드셰이크가 끝난 뒤에는 헤더와 본문이 모두 암호화된다.
- **무결성.** 통로 중간에서 몰래 고치면 들킨다.
- **서버 인증.** 접속한 곳이 그 서버가 맞는지 확인한다.

못 지켜 주는 것도 분명히 있다.

| HTTPS가 해 주지 않는 일 | 이유 |
|---|---|
| 사용자가 누구인지 알려 주기 | 일반 웹에서는 서버만 인증한다. 사용자 확인은 애플리케이션 몫이다 |
| 요청이 정당한지 판단하기 | 통로만 보호한다. 남의 주문 번호를 넣은 요청도 암호화되어 서버에 도착한다 |
| 서버가 받은 뒤의 저장과 처리 | 통로 밖의 일이다 |
| 사이트가 믿을 만한지 보증하기 | 자물쇠는 통로가 안전하다는 표시일 뿐이다 |
| HTTPS 페이지가 HTTP로 불러오는 자원 보호 | 혼합 콘텐츠 문제다 |

HTTP로 들어온 요청을 HTTPS로 넘기는 리다이렉트만으로는 부족하다. 첫 접속의 HTTP 구간이 남는다. 이를 줄이는 장치가 `Strict-Transport-Security`(HSTS) 헤더다. 이 헤더를 받은 브라우저는 그 사이트에 HTTPS로만 접속한다. 단 첫 접속은 보호되지 않는다.

> HTTPS는 택배 차량의 잠금장치와 같다. 가는 길에 내용물을 못 보게 하지만 상자에 무엇을 담아 보냈는지는 보증하지 않는다. 내용물은 받는 창구, 곧 서버가 검수해야 한다.
{: .note}

### OWASP Top 10

OWASP는 웹 보안을 다루는 비영리 단체다. 이곳이 정리한 Top 10은 웹 애플리케이션에서 자주 나오는 위험 열 가지의 목록이다. 이 글을 쓰는 시점의 최신판은 **OWASP Top 10:2025**다. 이 과정의 12주는 이 목록과 겹친다.

| 순위 | 이름 | 이 과정에서 |
|---|---|---|
| A01 | Broken Access Control | 4주 인가 |
| A02 | Security Misconfiguration | |
| A03 | Software Supply Chain Failures | |
| A04 | Cryptographic Failures | |
| A05 | Injection | 11주 SQL 삽입 |
| A06 | Insecure Design | |
| A07 | Authentication Failures | 3주 인증 |
| A08 | Software or Data Integrity Failures | |
| A09 | Security Logging and Alerting Failures | |
| A10 | Mishandling of Exceptional Conditions | |

A01 접근 통제 실패는 2021년판에 이어 1위다. 테스트한 애플리케이션 전부에서 어떤 형태로든 발견됐다고 한다. 2025년판에서는 SSRF가 이 항목으로 합쳐졌다. A03(공급망)과 A10(예외 상황 처리)은 새로 생겼다.

목록은 외울 필요가 없다. 같은 이름이 앞으로 계속 나오므로 이 표로 돌아와서 찾아보면 된다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| 버튼을 숨겼으니 그 요청은 오지 않는다 | 요청은 화면 없이도 만들 수 있다 |
| 프론트에서 검사했으니 서버는 안 해도 된다 | 서버에는 검사를 거치지 않은 요청도 온다 |
| HTTPS를 쓰니 안전하다 | 통로가 안전해질 뿐 서버의 로직 결함은 그대로다 |
| 쿠키는 서버가 준 값이니 믿어도 된다 | 돌아올 때는 바깥에서 온 값이다 |
| GET은 안전하니 무엇을 해도 된다 | 안전은 서버가 지켜야 할 약속이다. GET으로 삭제나 변경을 만들면 링크 미리 가져오기만으로도 실행될 수 있다 |

## 2. 해 보기

아래 블록은 내 브라우저 역할을 한다. [복사]해서 `localhost:3000`의 콘솔에 붙여넣으면 내 PC의 실습 서버로 요청이 간다. 실제 인터넷으로는 아무것도 나가지 않는다. 사용법은 [0주차](w00-setup.html)에 있다.

### 2-1. 상품을 조회한다

실습 서버에는 상품 표가 있지만 그것을 보여 주는 라우트가 없다. 서버 블록으로 먼저 만든다.

```js
app.get('/api/products', async (req, res) => {
  res.json(await db.products.all());
});
```
{: .server}

상자에 적힌 순서대로 `local/server.js`에 넣고 서버를 껐다 켠 뒤 요청한다.

```js
const r = await fetch('/api/products');
console.log(r.status, await r.json());
```
{: .run}

`200`과 함께 상품 두 개가 나온다. 콘솔에 `(2) [{…}, {…}]`처럼 접혀 있으면 ▶를 눌러 펼친다. 로그인하지 않았는데도 응답이 왔다. 상품 목록은 누구에게나 보여 줘도 되는 공개 자료이기 때문이다. 이 라우트는 일부러 로그인을 요구하지 않게 만들었다.

### 2-2. 로그인하고 응답을 읽는다

먼저 일부러 틀린 비밀번호로 시도한다. 실행하기 전에 상태 코드가 무엇일지 예상해 본다.

```js
const r = await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'wrong' })
});
console.log(r.status, await r.json());
```
{: .run}

`401 { "error": "bad_credentials" }`가 나온다. 누구인지 확인하지 못했으니 401이다. 이제 맞는 비밀번호로 로그인하고 응답의 상태, 헤더, 본문을 각각 읽는다.

```js
const r = await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
console.log('상태:', r.status);
console.log('content-type:', r.headers.get('content-type'));
console.log('set-cookie 시작:', String(r.headers.get('set-cookie')).slice(0, 4));
console.log('본문:', await r.json());
```
{: .run}

상태 `200`, 본문 `{ ok: true }`가 나온다. `content-type`은 본문이 JSON이라고 알려 준다. 서버는 쿠키도 내려 준다. 브라우저가 이 쿠키를 보관했다가 다음 요청에 붙인다.

내 PC 서버로 하면 `set-cookie 시작:`에 `null`이 찍힌다. 고장이 아니다. 진짜 브라우저는 페이지의 JavaScript가 `set-cookie` 헤더를 읽지 못하게 일부러 숨긴다(이 페이지 안의 가짜 서버에서는 `sid=`가 찍힌다). 대신 개발자 도구의 Network(네트워크) 탭에서 `login` 요청을 누르면 Response Headers(응답 헤더)에 `set-cookie: sid=...`가 보인다. Network 탭은 열어 둔 뒤에 보낸 요청만 기록하므로, 탭을 먼저 열고 이 상자를 다시 실행한다. 탭 여는 법은 [0주차](w00-setup.html)에 있다.

### 2-3. 화면 없이 요청을 만든다

지금까지는 `fetch`로 요청을 보냈지만 실제 서비스에서는 화면의 버튼이 대신 보내 준다. 이번에는 어떤 화면이 있다고 상상한다. 주문 화면은 수량을 1~5 중에서 고르게 하고 가격은 서버가 계산해 준다고 하자. 화면의 버튼을 거치지 않고 본문을 직접 쓴다.

```js
const r = await fetch('/api/orders', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ productId: 'p1', quantity: 99, total: 100 })
});
console.log(r.status, await r.json());
```
{: .run}

`201`과 함께 `quantity: 99`, `total: 100`인 주문이 만들어졌다. 서버는 수량이 1~5인지, 합계가 맞는지 따지지 않았다. 화면이 막아 주던 것은 요청을 만드는 쪽의 일이었고 서버에는 아무 검사가 없었다. DB에서 확인한다.

<p class="lab-db" data-table="orders"></p>

> 이 서버는 요청 본문의 값을 그대로 저장한다. 값을 어떻게 걸러야 하는지는 5주차에서 다룬다. 지금은 "화면이 막아 주던 것을 서버가 막아 주지는 않는다"는 것만 본다.
{: .note}

다음은 로그인을 거치지 않은 요청이다. 쿠키를 보내지 않도록 `credentials: 'omit'`을 준다.

```js
const r = await fetch('/api/me', { credentials: 'omit' });
console.log(r.status, await r.json());
```
{: .run}

`401 { "error": "unauthenticated" }`가 나온다. 서버가 누구인지 모르면 요청을 거절한다.

### 2-4. 서버 로그를 본다

서버를 켠 터미널을 본다. 서버가 요청을 받을 때마다 한 줄씩 찍힌다. 지금까지 보낸 요청이 어떻게 기록됐는지 읽어 본다. 아래 요청을 보내면 이렇게 남는다.

```js
await fetch('/api/products');
await fetch('/api/orders/1001', { credentials: 'omit' });
await fetch('/api/nothing');
```
{: .run}

로그에는 요청마다 `메서드 경로 → 상태 코드` 한 줄이 남는다. `GET /api/products → 200`, `GET /api/orders/1001 → 401`, `GET /api/nothing → 404`다. 서버 입장에서는 이 세 줄이 일어난 일의 전부다. 요청을 보낸 사람이 화면을 봤는지, 어떤 도구를 썼는지는 서버가 알 수 없다.

## 3. 막기

이번 주의 막기 단계에서는 고치는 대신 서버 코드를 읽는 연습을 한다. 서버가 요청에서 무엇을 받는지 눈으로 보고 그중 믿을 수 있는 것을 골라 본다.

### 3-1. 서버가 받는 값을 찍어 본다

서버 쪽 코드에서 `req`는 서버가 받은 요청이다. 아래 라우트는 받은 값을 서버 로그에 찍기만 하고 아무것도 판단하지 않는다.

```js
app.post('/api/inspect', (req, res) => {
  console.log('경로:', req.path);
  console.log('쿼리:', JSON.stringify(req.query));
  console.log('본문:', JSON.stringify(req.body));
  console.log('x-role 헤더:', req.headers['x-role']);
  console.log('세션:', req.session ? 'userId=' + req.session.userId : '없음');
  res.json({ ok: true });
});
```
{: .server}

상자에 적힌 순서대로 `local/server.js`에 넣고 서버를 껐다 켠다. 서버를 켜면 로그인이 사라지므로 아래 상자는 로그인부터 한다. 그다음 같은 "주장"을 세 곳(쿼리, 헤더, 본문)에 싣고 두 번 보낸다. 첫 번째는 쿠키 없이, 두 번째는 방금 로그인한 앨리스의 쿠키와 함께다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
const send = (opts) => fetch('/api/inspect?role=admin', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-role': 'admin' },
  body: JSON.stringify({ role: 'admin' }),
  ...opts
});
await send({ credentials: 'omit' });
await send({});
```
{: .run}

서버 로그를 열면 요청마다 여섯 줄씩 모두 열두 줄이 나온다. 여섯째 줄은 서버가 자동으로 적는 `POST /api/inspect → 200`이다. 두 요청 모두 `쿼리`, `본문`, `x-role 헤더`에 `admin`이 들어 있다. 다른 것은 `세션` 줄뿐이다. 첫 요청은 `없음`, 두 번째 요청은 `userId=1`이다.

여기서는 이 대조를 눈여겨본다. 세 곳의 `admin`은 요청자가 마음대로 쓴 값이고 두 요청이 똑같이 이 값을 보냈다. 세션은 서버가 로그인 때 직접 만들어 둔 것이다. 서버 코드 안에서 `req.session`이 값을 갖는 것은 서버가 그 사람을 알아봤다는 뜻이다.

### 3-2. 믿어도 되는 값을 고른다

이제 서버 코드를 읽는 문제다. 아래는 일부러 허술하게 만든 관리자용 라우트다. 실행하지 않고 읽기만 한다.

```js
app.post('/api/admin/users/:id/disable', async (req, res) => {
  if (req.body.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  const u = await db.users.update(req.params.id, { disabled: true });
  if (!u) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true });
});
```

먼저 아래 질문에 답을 적고 힌트를 본다.

1. 이 코드가 판단에 쓰는 값은 어디에서 왔는가. 쿼리, 헤더, 쿠키, 본문, 세션, DB 중에서 고른다.
2. 요청자가 그 값을 바꿀 수 있는가.
3. 믿어도 되는 값으로 바꾸려면 어디서 무엇을 읽어야 하는가.

<details class="hint" markdown="1">
<summary>힌트 1 — 어느 줄을 보나</summary>

`if`가 있는 둘째 줄이다. 조건식에 `req.`로 시작하는 값이 있다. `req.body`인지 `req.session`인지 `req.query`인지 읽어 본다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 3-1의 대조를 떠올린다</summary>

3-1에서 `admin`을 실어 보낸 세 곳과 서버가 직접 만든 곳이 있었다. 이 코드가 읽는 값은 어느 쪽인가.

</details>

<details class="answer" markdown="1">
<summary>정답과 해설</summary>

1. 본문(`req.body.role`)이다. 요청자가 보낸 JSON 안의 값이다.
2. 바꿀 수 있다. 3-1에서 본문에 `role: 'admin'`을 넣은 것과 같다. 요청에 "나는 관리자다"라고 쓰기만 하면 통과한다.
3. 서버가 아는 값을 읽어야 한다. `req.session`으로 요청자가 누구인지 알아내고 DB에서 그 사람의 `role`을 읽는다. 세션이 없으면 401, 관리자가 아니면 403이다. 이 코드를 실제로 고치는 일은 4주차에서 한다.

</details>

## 4. 판정

이번 주는 서버 코드를 고치지 않았으므로 자동 판정이 없다. 스스로 답한다. 모두 "예"라고 답할 수 있으면 다음 주로 간다. 하나라도 막히면 해당 절로 돌아간다.

- [ ] 요청과 응답에 들어 있는 다섯 가지(메서드, 경로, 헤더, 본문, 상태 코드)를 각각 예를 들어 말할 수 있다.
- [ ] 401, 403, 404가 각각 어떤 상황에서 나오는지 구분해서 말할 수 있다.
- [ ] 화면의 버튼을 거치지 않고 요청을 만들 수 있다는 것을 2-3에서 직접 해 봤다.
- [ ] 쿼리, 헤더, 쿠키, 본문의 값은 모두 요청자가 정할 수 있다는 것을 3-1의 로그로 설명할 수 있다.
- [ ] 서버가 판단 근거로 삼을 수 있는 값이 어디에 있는지 말할 수 있다.
- [ ] HTTPS가 막아 주는 것 하나와 못 막아 주는 것 하나를 말할 수 있다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

브라우저 화면에서 수량을 1~5만 고르게 했다. 이것으로 서버가 99개 주문을 받지 않게 되는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

되지 않는다. 화면은 요청을 만드는 쪽의 편의일 뿐이다. 서버는 화면을 거치지 않은 요청도 받는다. 수량 검사는 서버에서 해야 한다.

</details>

"클라이언트가 보낸 값은 전부 주장이다"라는 말에서 주장이 아닌 값은 어디에 있는가. 예를 하나 든다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

서버 안에 있다. 세션 저장소에서 찾은 로그인한 사용자 정보, DB에 저장된 값, 서버 코드의 설정이 그렇다. 예를 들어 요청에 실려 온 `role` 대신 세션의 사용자를 DB에서 찾아 읽은 `role`을 근거로 삼는다.

</details>

HTTPS를 쓰는 서비스에서 남의 주문이 조회된다. HTTPS가 이것을 막지 못한 이유는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

HTTPS는 전송 중 도청과 변조를 막고 서버의 신원을 확인해 준다. 요청을 보낸 사용자가 그 주문의 주인인지는 판단하지 않는다. 암호화된 통로로도 그 요청은 그대로 서버에 도착하므로 서버의 인가 로직이 판단해야 한다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] 브라우저 개발자 도구의 Network 탭에서 요청 하나를 열어 시작줄, 헤더, 본문, 응답 상태를 읽어 봤다.
- [ ] 그 요청에서 사용자가 바꿀 수 있는 값(경로, 쿼리, 헤더, 쿠키, 본문)을 전부 표시했다.
- [ ] 표시한 값 중 서버가 판단 근거로 쓰는 것을 코드에서 찾았다.
- [ ] 화면에서 검사하는 규칙(길이, 수량, 필수 입력)을 하나 골라 서버에도 같은 검사가 있는지 봤다.
- [ ] 서비스가 HTTPS로만 접속되는지, HTTP로 들어오면 넘겨 주는지 확인했다.

### 다음 주

2주차는 쿠키와 세션이다. 이번 주에 본 `sid` 쿠키가 어떻게 만들어지고 어떤 속성이 있어야 안전한지 본다.

[2주차로 가기](w02-session.html)

### 더 읽을 곳

- [MDN, HTTP messages](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Messages) — 요청과 응답의 구조
- [RFC 9110, HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) — 메서드의 성질과 상태 코드의 정의
- [MDN, Transport Layer Security](https://developer.mozilla.org/en-US/docs/Web/Security/Transport_Layer_Security) — TLS가 주는 것
- [OWASP Top 10:2025](https://top10.owasp.org/2025) — 최신 위험 목록
- [OWASP Top 10:2025 A01 Broken Access Control](https://top10.owasp.org/2025/A01_2025-Broken_Access_Control) — 1위 항목
- [Chrome DevTools, Network features reference](https://developer.chrome.com/docs/devtools/network/reference) — 요청을 직접 읽고 고쳐 보내는 법
