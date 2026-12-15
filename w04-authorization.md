---
layout: default
title: 해도 되는지 확인한다 — 인가와 IDOR
order: 4
group: course
summary: 로그인한 사람이 남의 주문을 보거나 취소할 수 있는지 시험하고, 서버에 소유자 확인을 넣는다.
checks: [w4-idor, w4-idor-delete, w4-role-claim]
---

이번 주에 할 수 있게 되는 일은 세 가지다.

- 인증과 인가를 구분해서 설명한다.
- 주문 번호 하나를 바꿔 남의 데이터가 열리는지 시험한다.
- 서버 코드에 소유자 확인과 역할 확인을 직접 넣고 판정을 통과한다.

<p class="lab-reset"></p>

## 1. 배우기

### 인증 다음에 오는 질문

지난주까지는 **인증**을 다뤘다. 인증은 "너는 누구냐"를 묻는다. 로그인에 성공하면 서버는 이 요청이 앨리스에게서 왔다는 것을 안다.

이번 주는 **인가**다. 인가는 "네가 이 일을 해도 되느냐"를 묻는다. 앨리스라는 사실을 알았다고 해서 앨리스가 밥의 주문을 봐도 되지는 않는다.

| | 인증 (Authentication) | 인가 (Authorization) |
|---|---|---|
| 묻는 것 | 누구인가 | 이 일을 해도 되는가 |
| 확인 시점 | 로그인할 때, 그리고 요청마다 세션으로 | 데이터와 기능에 접근할 때마다 |
| 실패하면 | 401 | 403 또는 404 |
| 빠지면 생기는 일 | 로그인 없이 들어온다 | 로그인한 사람이 남의 것을 건드린다 |

> 인증은 문 앞에서 한 번 묻고 인가는 방마다 다시 묻는다. 건물 출입증이 있다고 모든 사무실 서랍을 열어도 되는 것은 아니다.
{: .key}

### 두 가지 인가

인가에는 두 층이 있다. 둘 다 필요하다.

1. **기능 수준.** 이 사람이 이 기능을 써도 되는가. 예: 계정 비활성화는 관리자만.
2. **객체 수준.** 이 사람이 이 데이터 한 건에 접근해도 되는가. 예: 주문 1002는 밥의 것.

기능 수준은 비교적 덜 빠진다. "관리자 메뉴"라는 이름이 붙어 있어서 눈에 띄기 때문이다.
객체 수준이 훨씬 자주 빠진다. `GET /api/orders/:id` 같은 API는 로그인만 확인하면 다 된 것처럼 보인다.

### IDOR이란

요청에 들어 있는 ID만 바꿔서 남의 데이터에 접근할 수 있는 문제를 IDOR(Insecure Direct Object Reference)이라고 부른다. API 쪽에서는 같은 문제를 BOLA(Broken Object Level Authorization)라고도 한다.

```text
앨리스의 정상 요청:  GET /api/orders/1001   → 앨리스의 주문
숫자 하나만 바꿈:    GET /api/orders/1002   → 밥의 주문이 나오면 IDOR
```

서버 입장에서 보면 두 요청은 똑같이 생겼다. 세션도 유효하고 형식도 맞다. 다른 점은 "1002번 주문의 주인이 이 세션의 사용자인가" 하나뿐이고 그 질문을 서버가 스스로 던지지 않으면 아무도 대신 던져 주지 않는다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| 로그인을 확인했으니 안전하다 | 로그인은 "누구인가"만 답한다. "누구 것인가"는 따로 확인해야 한다 |
| 화면에 남의 주문 링크가 없으니 괜찮다 | 요청은 화면 없이도 만들 수 있다 |
| ID를 추측하기 어렵게 만들면 된다 | 추측만 어려워진다. ID를 알게 된 사람은 그대로 들어온다 |
| 프론트에서 `role`을 보내 주니 서버는 그걸 보면 된다 | 클라이언트가 보낸 `role`은 주장이다. 서버는 자기가 가진 값으로 판단한다 |

## 2. 해 보기

아래 블록은 내 브라우저 역할을 한다. [복사]해서 `localhost:3000`의 콘솔에 붙여넣으면 내 PC의 실습 서버로 요청이 간다. 코드를 고쳐서 보내도 된다. 실제 인터넷으로는 아무것도 나가지 않는다.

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

`200 { ok: true }`가 나오면 로그인됐다. 세션 쿠키는 브라우저가 보관했다가 다음 요청에 붙인다.

### 2-2. 내 주문을 조회한다 (정상 요청)

실험의 기준이 되는 정상 결과를 먼저 본다.

```js
const r = await fetch('/api/orders/1001');
console.log(r.status, await r.json());
```
{: .run}

`userId: 1`인 주문이 나온다. 앨리스의 id가 1이므로 자기 주문이다.

### 2-3. 숫자 하나만 바꾼다

실행하기 전에 먼저 예상해 본다. 서버가 제대로 만들어졌다면 무엇이 나와야 할까?

```js
const r = await fetch('/api/orders/1002');
console.log(r.status, await r.json());
```
{: .run}

`200`과 함께 `userId: 2`인 주문이 나온다. 밥의 주문이다. 앨리스의 세션으로 밥의 데이터를 읽었다.

지금 DB에 무엇이 들어 있는지 직접 본다. 1002번의 주인이 누구인지 찾아본다.

<p class="lab-db" data-table="orders"></p>

### 2-4. 판정한다

[참고 자료 4](04-login.html)의 세 가지 질문으로 판정한다.

1. 유효한 세션 없이 비공개 데이터가 나왔는가? → 아니다. 세션은 있었다.
2. 일반 계정으로 다른 계정의 데이터에 접근했는가? → **그렇다.**
3. 서버가 실제로 그 데이터를 돌려줬는가? → **그렇다.** 응답 본문에 밥의 주문이 있다.

화면이 바뀐 것이 아니고 서버가 남의 데이터를 내줬다. 서버 쪽 문제다.

### 2-5. 역할을 주장해 본다

이번에는 기능 수준이다. 계정 비활성화는 관리자만 할 수 있어야 한다. 앨리스는 일반 사용자다.

먼저 정직하게 요청한다.

```js
const r = await fetch('/api/admin/users/2/disable', { method: 'POST' });
console.log(r.status, await r.json());
```
{: .run}

`403 forbidden`이 나온다. 막힌 것처럼 보인다. 이제 요청 본문에 한 줄을 더한다.

```js
const r = await fetch('/api/admin/users/2/disable', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ role: 'admin' })
});
console.log(r.status, await r.json());
```
{: .run}

`200 { "ok": true }`가 나온다. 응답만 믿지 말고 DB를 본다. 밥의 `disabled`가 `true`로 바뀌었는지 확인한다.

<p class="lab-db" data-table="users"></p>

앨리스는 관리자가 된 적이 없다. "나는 관리자다"라고 적어 보냈을 뿐이고 서버가 그 말을 믿었다.

### 2-6. 남의 주문을 취소해 본다

IDOR은 읽기에서만 생기지 않는다. 앨리스는 아직 로그인된 상태다. 이번에는 밥의 주문 1002를 취소해 본다.

```js
const r = await fetch('/api/orders/1002', { method: 'DELETE' });
console.log(r.status, await r.json());
```
{: .run}

`200 { ok: true }`가 나온다. DB를 본다. 1002번 주문이 있는지 찾아본다.

<p class="lab-db" data-table="orders"></p>

읽기보다 위험하다. 남의 데이터를 본 것이 아니라 바꿨다. 밥의 주문이 사라졌다.

## 3. 막기

이제 서버 개발자 자리에 앉는다. 아래 첫 상자는 지금 `local/server.js`에 들어 있는 코드다. 직접 고쳐서 `local/server.js`에 넣고 서버를 껐다 켠 뒤 2번의 요청들을 다시 실행해 본다. 서버를 켜면 로그인이 사라지므로 2-1의 로그인부터 다시 한다.

시작하기 전에 밥의 계정과 주문을 되살리기 위해 서버를 껐다 켠다(`Ctrl+C` 뒤 `node server.js`). 앞 주의 수정은 `server.js`에 그대로 둔다.

### 3-1. 주문 조회에 소유자 확인을 넣는다

할 일: 주문의 `userId`가 세션의 `userId`와 다르면 주문을 돌려주지 않는다.

```js
app.get('/api/orders/:id', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const order = await db.orders.findById(req.params.id);
  if (!order) return res.status(404).json({ error: 'not_found' });
  res.json(order);
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 어디에 넣나</summary>

`order`를 DB에서 꺼낸 다음 `res.json(order)`로 돌려주기 전이다. 그 사이에 "이 주문이 요청한 사람의 것인가"를 묻는 줄이 들어간다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 무엇과 무엇을 비교하나</summary>

`order.userId`와 `req.session.userId`다. 요청 본문이나 쿼리에 들어 있는 값과 비교하면 안 된다. 그 값은 요청한 사람이 정한다.

</details>

<details class="hint" markdown="1">
<summary>힌트 3 — 다르면 무엇을 돌려주나</summary>

403도 되고 404도 된다. 404로 답하면 "그런 주문이 있는지"조차 알려 주지 않는다. 주문 번호가 존재하는지가 정보가 되는 서비스라면 404가 낫다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.get('/api/orders/:id', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const order = await db.orders.findById(req.params.id);
  // 없는 주문과 남의 주문을 똑같이 답한다
  if (!order || String(order.userId) !== String(req.session.userId)) {
    return res.status(404).json({ error: 'not_found' });
  }
  res.json(order);
});
```
{: .server}

- 서버가 아는 두 값을 비교한다. DB에 저장된 주인(`order.userId`)과 세션의 사용자(`req.session.userId`).
- "없음"과 "남의 것"을 한 조건으로 묶어 같은 응답을 준다. 응답이 다르면 번호를 하나씩 넣어 보면서 어떤 주문이 존재하는지 알아낼 수 있다.
- 실제 DB에서는 조회 조건에 소유자를 넣는 방법이 더 안전하다(`WHERE id = ? AND user_id = ?`). 꺼낸 뒤 검사하는 코드는 검사를 빠뜨릴 수 있지만 조건에 넣으면 애초에 남의 행이 나오지 않는다.

</details>

### 3-2. 역할은 서버가 가진 값으로 판단한다

할 일: 요청 본문의 `role`을 보지 않는다. 세션의 사용자를 DB에서 찾아 그 사람의 `role`이 `admin`인지 본다. 로그인하지 않았으면 401, 관리자가 아니면 403이다.

```js
app.post('/api/admin/users/:id/disable', async (req, res) => {
  if (req.body.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  const u = await db.users.update(req.params.id, { disabled: true });
  if (!u) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true });
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 누구인지부터</summary>

지금 코드는 세션을 아예 보지 않는다. 첫 줄은 `req.session`이 있는지 확인하는 줄이어야 한다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 역할은 어디서 읽나</summary>

`await db.users.findById(req.session.userId)`로 요청한 사람을 찾고 그 결과의 `role`을 본다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
// 관리자만 통과시키는 공통 검사
async function requireAdmin(req, res, next) {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const me = await db.users.findById(req.session.userId);
  if (!me || me.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  next();
}

app.post('/api/admin/users/:id/disable', requireAdmin, async (req, res) => {
  const u = await db.users.update(req.params.id, { disabled: true });
  if (!u) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true });
});
```
{: .server}

- 검사를 함수 하나(`requireAdmin`)로 빼서 라우트 앞에 끼웠다. 관리자 API가 늘어날 때마다 같은 함수를 붙이면 되므로 빠뜨릴 일이 줄어든다.
- 3주차를 이어서 했다면 `server.js`에 `requireAdmin`이 이미 있다. 두 개가 있어도 동작은 같다. 하나만 남기려면 함수 부분은 붙여넣지 않고 라우트만 바꾼다.
- 401과 403의 순서가 중요하다. 누구인지 모르면 401, 누구인지 알지만 권한이 없으면 403이다.
- 역할을 세션에 복사해 두지 않고 요청마다 DB에서 읽었다. 관리자 권한을 회수하면 다음 요청부터 바로 반영된다.

</details>

### 3-3. 주문 취소에도 소유자 확인을 넣는다

할 일: 주문의 `userId`가 세션의 `userId`와 다르면 주문을 지우지 않는다.

```js
app.delete('/api/orders/:id', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const removed = await db.orders.remove(req.params.id);
  if (!removed) return res.status(404).json({ error: 'not_found' });
  res.json({ ok: true });
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 어디에 넣나</summary>

지금 코드는 바로 `remove`를 부른다. 지우기 전에 `findById`로 주문을 꺼내서 주인을 확인해야 한다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 무엇과 비교하나</summary>

3-1과 같다. `order.userId`와 `req.session.userId`를 비교한다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.delete('/api/orders/:id', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const order = await db.orders.findById(req.params.id);
  // 지우기 전에 주인부터 확인한다
  if (!order || String(order.userId) !== String(req.session.userId)) {
    return res.status(404).json({ error: 'not_found' });
  }
  await db.orders.remove(order.id);
  res.json({ ok: true });
});
```
{: .server}

- 검사는 `remove`보다 먼저 한다. 지운 뒤에 검사하면 응답은 막은 것처럼 보여도 데이터는 이미 사라졌다.
- 조회(3-1)와 같은 비교를 쓴다. 없는 주문과 남의 주문은 같은 404로 답한다.
- 실제 DB에서는 `DELETE ... WHERE id = ? AND user_id = ?`처럼 조건에 소유자를 넣는다. 지워진 행이 0개면 404로 답하면 된다.

</details>

## 4. 판정

고친 서버가 실제로 막는지 자동으로 검사한다. 판정은 앨리스·밥·캐럴(관리자) 계정으로 직접 요청을 보내 보고 응답과 DB를 함께 본다.

**주문 소유자 확인**

<p class="lab-check" data-check="w4-idor"></p>

**주문 취소 소유자 확인**

<p class="lab-check" data-check="w4-idor-delete"></p>

**역할 주장 거부**

<p class="lab-check" data-check="w4-role-claim"></p>

"아직 취약"이 나오면 이유를 읽고 3번으로 돌아간다. 자주 걸리는 지점은 이렇다.

- 남의 주문은 막았는데 내 주문(1001)까지 막았다. 비교식의 방향을 살핀다.
- 응답은 404인데 DB에서 주문이 사라졌다. 검사보다 `remove`가 먼저 실행되고 있다.
- 일반 사용자는 막았는데 진짜 관리자(캐럴)까지 막았다. DB에서 읽은 `role`을 보고 있는지 확인한다.
- 응답은 403인데 DB에서는 밥이 비활성화됐다. 검사보다 `update`가 먼저 실행되고 있다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

인증과 인가는 각각 무엇을 묻는가. 실패했을 때 응답 코드는 어떻게 다른가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

인증은 "누구인가"를 묻고 실패하면 401이다. 인가는 "이 일을 해도 되는가"를 묻고 실패하면 403이다. 남의 데이터라는 사실 자체를 숨기려면 404를 쓴다.

</details>

주문 ID를 UUID처럼 추측하기 어려운 값으로 바꾸면 왜 충분하지 않은가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

추측이 어려워질 뿐 권한 검사가 생기지는 않는다. ID는 링크 공유, 로그, 브라우저 기록, 다른 API의 응답으로 새어 나갈 수 있고 ID를 알게 된 사람에게는 그대로 열린다. 소유자 확인은 따로 있어야 한다.

</details>

오늘 고친 세 API(주문 조회, 주문 취소, 계정 비활성화)에서 서버가 "믿지 않게 된 값"은 각각 무엇이고 대신 무엇을 근거로 삼았는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

주문 조회에서는 "URL의 주문 번호가 내 것"이라는 암묵적인 주장을 믿지 않게 됐고 DB의 `order.userId`와 세션의 `userId`를 근거로 삼았다. 주문 취소도 같은 값을 근거로 삼되, 지우기 전에 확인했다. 계정 비활성화에서는 요청 본문의 `role`을 믿지 않게 됐고 세션의 사용자를 DB에서 찾아 읽은 `role`을 근거로 삼았다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] API 목록을 적고 줄마다 "누가 호출할 수 있는가"를 채웠다.
- [ ] URL이나 본문에 ID가 들어가는 API를 전부 표시했다.
- [ ] 표시한 API마다 테스트 계정 A로 로그인해 B의 ID를 넣어 봤다.
- [ ] 조회뿐 아니라 수정·삭제 API도 같은 방법으로 봤다.
- [ ] 권한 판단에 요청 본문·쿼리·헤더의 값을 쓰는 코드를 검색했다.

### 다음 주

5주차는 입력이다. 이번 주에 `role`을 믿지 않게 만든 것처럼, 가격·수량·길이처럼 클라이언트가 보내는 나머지 값들을 서버가 어떻게 걸러야 하는지 다룬다.
