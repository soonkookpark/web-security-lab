---
layout: default
title: 보낸 값을 그대로 쓰지 않는다 — 입력 검증과 대량 할당
order: 5
group: course
summary: 주문 금액·수량, 프로필 수정, 댓글 길이를 조작해 보내 보고, 서버가 값을 스스로 검증하고 계산하게 고친다.
checks: [w5-price, w5-validate, w5-mass-assign, w5-length]
---

이번 주에는 세 가지를 할 수 있게 된다.

- 클라이언트 검증과 서버 검증의 역할을 구분해서 설명한다.
- 금액·수량·필드·길이를 조작한 요청이 서버에 그대로 저장되는지 시험한다.
- 서버 코드에 허용 목록 검증과 서버 계산을 직접 넣고 판정을 통과한다.

<p class="lab-reset"></p>

## 1. 배우기

### 브라우저의 검사는 편의다

주문 화면에 수량 입력칸이 있다고 하자. 화면은 음수를 막고 `maxlength`로 글자 수도 막으니 안전해 보인다.

하지만 서버에 도착하는 것은 화면이 아니라 요청이다. 요청은 브라우저 밖에서 얼마든지 직접 만들어 보낼 수 있다. 그런 요청은 화면의 검사를 건너뛴다.

> 클라이언트 검증은 사용자에게 빨리 알려 주는 편의 기능이다. 막는 일은 서버 검증이 한다.
{: .key}

MDN도 같은 말을 한다. 클라이언트 검증을 보안 수단으로 보면 안 되고 클라이언트가 보낸 데이터는 절대 믿지 않아야 한다.

### 허용 목록과 차단 목록

서버는 입력을 두 가지 방식으로 거른다.

- **차단 목록(denylist).** 나쁜 것을 알아보려고 한다. 나쁜 글자나 나쁜 필드의 목록을 만들어 두고 걸리면 막는다.
- **허용 목록(allowlist).** 받기로 한 것을 정한다. 그 조건에 맞지 않으면 전부 거절한다.

차단 목록은 목록에 없는 것을 놓치고 정상 입력까지 막기도 한다. 이름에 들어가는 아포스트로피(`'`)를 위험하다며 지우는 경우가 그렇다. 그래서 OWASP는 모든 악성 문자열을 알아보려 하지 말고 받는 것을 정의하라고 한다.

허용 목록이 "영문과 숫자만"이라는 뜻은 아니다. 자유롭게 쓰는 댓글이라면 넓은 범위의 문자를 받되 길이를 제한하는 것도 허용 목록이다.

### 무엇을 검사하나

| 검사 | 질문 | 예 |
|---|---|---|
| 타입 | 이 값이 어떤 종류인가 | 수량은 숫자, 댓글은 문자열 |
| 범위 | 허용되는 크기인가 | 수량은 1 이상 100 이하의 정수 |
| 길이 | 너무 길거나 비어 있지 않은가 | 댓글은 1자 이상 100자 이하 |
| 의미 | 이 작업에서 말이 되는가 | 그 상품이 실제로 있는가 |

앞의 세 가지는 형식을 보는 **구문 검증**이다. 마지막은 값의 뜻을 보는 **의미 검증**이다. 둘 다 서버에서 한다.

숫자는 특히 조심한다. JSON에서는 `-1`, `1.5`, `"2"`(문자열)가 모두 "수량처럼 보이는 값"이다. 서버가 타입과 범위를 명시적으로 묻지 않으면 이 값들이 그대로 계산에 들어간다.

### 서버가 계산해야 하는 값

가격, 합계, 할인은 클라이언트가 알려 줄 값이 아니다. 서버가 상품 번호와 수량으로 직접 계산한다. 클라이언트가 보낸 금액은 "나는 이 금액이라고 생각한다"는 주장일 뿐이다.

PortSwigger의 업무 로직 예시가 이 구조다. 클라이언트 쪽 검사만 믿으면 그 검사는 아무 소용이 없어진다. 음수 금액을 이체하는 요청이 "-1000은 잔액보다 작다"로 통과하는 식이다.

### 대량 할당

프레임워크가 요청의 값을 객체 필드에 자동으로 묶어 주는 경우가 있다. 서버 코드에서 `db.users.update(id, req.body)`처럼 요청 본문을 통째로 넘기는 모양이 그렇다. 이때 폼에 없던 필드를 덧붙이면 그 필드까지 바뀐다. 이 문제를 **대량 할당(Mass Assignment)**이라고 부른다.

필드 이름은 추측하거나 응답에서 알아낼 수 있다. 소스 코드가 없어도 `role`이나 `isAdmin` 같은 이름은 시도해 볼 만하다.

OWASP API Security Top 10에서는 판마다 이름이 다르다. 2019판에는 `API6:2019 Mass Assignment`가 따로 있었다. 2023판에서는 이 항목이 사라지고 `API3:2023 Broken Object Property Level Authorization`에 합쳐졌다. 이 이름은 객체의 속성 단위로 권한을 확인하지 않는 문제를 가리킨다. 자료를 읽을 때는 판 번호도 같이 본다.

허용 목록으로 해결한다. 클라이언트가 고칠 수 있는 필드만 골라서 받고 `role`·`price`·`status`·`ownerId`처럼 서버가 정해야 하는 값은 서버가 정한다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| 화면에서 막았으니 안전하다 | 요청은 화면 없이도 만들 수 있다. 서버 검증이 유일한 방어다 |
| 입력 검증을 잘하면 SQL 주입과 XSS도 막힌다 | 그쪽은 매개변수화 질의와 출력 인코딩이 맡는다. 입력 검증은 보조다 |
| 위험한 글자를 지우면 된다 | 정상 입력이 망가지고 안전은 보장되지 않는다. 받을 것을 정의한다 |
| 폼에 없는 필드는 보낼 수 없다 | 필드 이름은 추측하거나 응답에서 알아낼 수 있다. 서버가 묶어 주면 바뀐다 |
| API 2023판에는 Mass Assignment 항목이 있다 | 이름이 사라지고 API3:2023에 합쳐졌다 |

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

### 2-2. 합계를 마음대로 적어 본다

상품 `p1`(키보드)의 가격은 50000원으로 서버 DB에 들어 있다. 이 주문의 `total`을 1원으로 적어 보낸다.

```js
const r = await fetch('/api/orders', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ productId: 'p1', quantity: 1, total: 1 })
});
console.log(r.status, await r.json());
```
{: .run}

결과를 DB에서 직접 본다. 방금 만든 주문은 표의 맨 아래 줄이다(번호는 앞에서 만든 주문 수에 따라 1003번이 아닐 수 있다). 그 줄의 `total`을 확인한다.

<p class="lab-db" data-table="orders"></p>

서버는 보낸 금액을 그대로 저장했다. 키보드 한 개가 1원에 팔렸다. 서버가 계산하지 않고 받아쓴 값이다.

### 2-3. 수량에 이상한 값을 넣어 본다

음수, 소수, 문자열, 너무 큰 수를 차례로 보낸다.

```js
const cases = [-1, 1.5, '2', 1000000];
for (const q of cases) {
  const r = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ productId: 'p2', quantity: q })
  });
  console.log(JSON.stringify(q), '→', r.status);
}
```
{: .run}

네 요청 모두 `201`이 나온다. DB에서 저장된 모양을 본다.

<p class="lab-db" data-table="orders"></p>

표 맨 아래에 방금 만든 주문 네 줄이 늘었다. 수량이 `-1`인 주문도 있고 합계(`total`)는 아예 없다. 환불이나 재고 복구 로직에 이런 값이 들어가면 돈이 거꾸로 움직일 수 있다. 문자열 `"2"`도 그대로 저장됐다. 나중에 이 값으로 계산하는 코드에서 `"2" + 1`이 `"21"`이 되는 식의 오류가 난다.

판정은 이렇게 한다.

1. 형식과 범위가 맞지 않는 값이 저장됐는가? → **그렇다.**
2. 서버가 그 요청을 거절했는가? → 아니다. 모두 201이었다.

### 2-4. 프로필 수정에 role을 섞어 본다

`PATCH /api/me`는 내 이름을 고치는 API다. 화면에는 이름 입력칸 하나뿐이다. 본문에 `role`을 덧붙여 보낸다.

```js
const r = await fetch('/api/me', {
  method: 'PATCH',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name: '새이름', role: 'admin' })
});
console.log(r.status, await r.json());
```
{: .run}

응답에 `"role": "admin"`이 보인다. 응답만 믿지 말고 DB도 본다.

<p class="lab-db" data-table="users"></p>

앨리스의 `role`이 `admin`으로 바뀌었다. 4주차에서는 요청 본문의 `role`을 "주장"으로 보고 믿지 않았다. 이번에는 서버가 그 주장을 사용자 정보에 직접 써 넣었다. 판단에 쓰지 않아도 저장하면 같은 결과가 된다.

### 2-5. 아주 긴 댓글을 보내 본다

댓글 화면에는 `maxlength="100"`이 걸려 있다고 하자. 요청을 직접 보내면 그 제한은 적용되지 않는다. 2000자짜리 글을 보낸다.

```js
const r = await fetch('/api/comments', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ text: 'a'.repeat(2000) })
});
const c = await r.json();
console.log(r.status, 'id', c.id, '글자 수', c.text.length);
```
{: .run}

DB에서도 같은 값이 있는지 본다.

<p class="lab-db" data-table="comments"></p>

2000자가 그대로 저장됐다. 이 글자 수가 수만 자나 수 MB가 되면 저장 공간과 처리 시간을 쓰게 된다. 길이 제한이 없는 입력은 자원 소모의 통로다.

글자 수를 세는 단위에도 주의한다. JavaScript의 `length`와 HTML `maxlength`는 UTF-16 코드 단위로 센다. 이모지 하나는 `"😄".length`가 2다. PostgreSQL의 `varchar(n)`은 문자 단위(바이트가 아니다)라서 같은 값이 계층마다 다른 길이가 된다. 서버에서 저장하는 쪽 기준에 맞춰 검사한다.

## 3. 막기

이제 서버 개발자 자리에 앉는다. 아래 첫 상자는 지금 `local/server.js`에 들어 있는 코드다. 직접 고쳐서 `local/server.js`에 넣고 서버를 껐다 켠 뒤 2번의 요청들을 다시 실행해 본다. 앞 주의 수정은 `server.js`에 그대로 둔다.

시작하기 전에 서버를 한 번 껐다 켜서(`Ctrl+C` 뒤 `node server.js`) 앨리스의 `role`과 쌓인 주문을 되돌린다. 초기화하면 로그인도 풀리므로 2-1을 다시 실행한다.

### 3-1. 주문은 서버가 계산한다

할 일은 세 가지다. `productId`와 `quantity`의 타입과 범위를 검사한다. 상품이 DB에 있는지 본다. `total`은 요청에서 받지 않고 서버가 상품 가격으로 계산한다.

```js
app.post('/api/orders', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const order = await db.orders.insert({ ...req.body, userId: req.session.userId });
  res.status(201).json(order);
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 요청 본문을 통째로 넘기지 않는다</summary>

`{ ...req.body }`가 문제의 시작이다. 본문에서 `productId`와 `quantity` 둘만 꺼내서 쓴다. 나머지는 버린다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 정수인지 확인하는 방법</summary>

`Number.isInteger(quantity)`는 `1.5`와 문자열 `"2"`를 모두 거른다. 이어서 범위를 본다. 1 이상이고 상한을 넘지 않아야 한다.

</details>

<details class="hint" markdown="1">
<summary>힌트 3 — 금액은 어디서 가져오나</summary>

`await db.products.findById(productId)`로 상품을 꺼낸다. 없으면 400이다. 있으면 `product.price * quantity`가 합계다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.post('/api/orders', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const { productId, quantity } = req.body;
  // 타입·범위 검증
  if (typeof productId !== 'string') return res.status(400).json({ error: 'bad_product' });
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return res.status(400).json({ error: 'bad_quantity' });
  }
  const product = await db.products.findById(productId);
  if (!product) return res.status(400).json({ error: 'bad_product' });
  // 금액은 클라이언트가 보낸 값이 아니라 서버 DB의 가격으로 계산
  const order = await db.orders.insert({
    userId: req.session.userId, productId, quantity, total: product.price * quantity
  });
  res.status(201).json(order);
});
```
{: .server}

- 요청에서 받는 것은 `productId`와 `quantity` 둘뿐이다. `total`을 보내도 읽지 않는다.
- `userId`는 세션에서 가져온다. 요청이 어느 사용자의 주문인지 정할 수 없다.
- 상한 100은 이 실습에서 정한 값이다. 실제 서비스에서는 재고와 업무 규칙으로 정한다.
- 검증 실패는 400으로 답한다. 입력이 잘못됐다는 뜻이고 서버 오류(500)가 아니다.

</details>

### 3-2. 프로필은 고칠 수 있는 필드만 받는다

할 일: `req.body`를 통째로 넘기지 않는다. 고칠 수 있는 필드(`name`)만 골라서 넘긴다.

```js
app.patch('/api/me', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  // 요청 본문을 통째로 반영한다
  const u = await db.users.update(req.session.userId, req.body);
  res.json({ id: u.id, name: u.name, role: u.role, email: u.email });
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 빈 객체에서 시작한다</summary>

`const patch = {};`로 빈 객체를 만들고 허용하는 필드를 하나씩 검사해서 채운다. `update`에는 `patch`를 넘긴다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — role만 막으면 안 되는 이유</summary>

`delete req.body.role`처럼 막으면 차단 목록이다. 나중에 `isAdmin`이나 `disabled` 필드가 생기면 목록에 넣는 것을 잊는다. 허용하는 필드를 나열하는 쪽이 새 필드가 생겨도 안전하다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.patch('/api/me', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  // 허용 목록: 고칠 수 있는 필드만 골라 담는다 (role 등은 무시)
  const patch = {};
  if (typeof req.body.name === 'string') patch.name = req.body.name.slice(0, 50);
  const u = await db.users.update(req.session.userId, patch);
  res.json({ id: u.id, name: u.name, role: u.role, email: u.email });
});
```
{: .server}

- 필드를 하나씩 골라 담으므로 본문에 무엇이 더 들어 있어도 반영되지 않는다.
- `name`은 타입(문자열)과 길이(50자)도 함께 다듬었다.
- 이 방식은 필드 단위의 허용이다. "이 사용자가 이 객체를 고칠 수 있는가"는 4주차의 소유자 확인으로 따로 한다. 둘은 서로를 대신하지 못한다.

</details>

### 3-3. 댓글은 타입과 길이를 본다

할 일: `text`가 문자열이고 1자 이상 100자 이하일 때만 저장한다. 아니면 400이다.

```js
app.post('/api/comments', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const c = await db.comments.insert({ userId: req.session.userId, text: req.body.text });
  res.status(201).json(c);
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 타입을 먼저 본다</summary>

`typeof text !== 'string'`을 길이 검사보다 앞에 둔다. 숫자 `123`에는 `.length`가 없어서 길이 검사가 엉뚱하게 동작한다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 빈 글도 막는다</summary>

길이의 아래쪽 경계도 정한다. 빈 문자열(`''`)이 저장되면 빈 댓글이 쌓인다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.post('/api/comments', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const { text } = req.body;
  if (typeof text !== 'string' || text.length < 1 || text.length > 100) {
    return res.status(400).json({ error: 'bad_text' });
  }
  const c = await db.comments.insert({ userId: req.session.userId, text });
  res.status(201).json(c);
});
```
{: .server}

- `||`는 왼쪽부터 평가한다. 타입이 틀리면 뒤의 `.length`는 실행되지 않는다.
- 100은 이 실습의 값이다. 실제로는 요청 본문 전체의 크기 상한도 서버나 프록시에 둔다(초과하면 413).
- 댓글에 HTML이 들어 있는 문제는 길이 검사로 풀리지 않는다. 출력할 때 인코딩하는 일이며 다음 주제에서 다룬다.

</details>

## 4. 판정

고친 서버가 실제로 막는지 자동으로 검사한다. 판정은 직접 요청을 보내 보고 응답과 DB를 함께 본다. 정상 요청이 계속 동작하는지도 살핀다.

**주문 금액은 서버가 계산한다**

<p class="lab-check" data-check="w5-price"></p>

**수량과 상품 검증**

<p class="lab-check" data-check="w5-validate"></p>

**프로필 수정에서 role 보호**

<p class="lab-check" data-check="w5-mass-assign"></p>

**댓글 길이와 타입 검증**

<p class="lab-check" data-check="w5-length"></p>

"아직 취약"이 나오면 이유를 읽고 3번으로 돌아간다. 자주 걸리는 지점은 이렇다.

- 잘못된 값은 막았는데 정상 주문까지 막았다. 상한 비교의 방향과 `quantity`가 정수인지 보는 식을 점검한다.
- `role`은 막았는데 `name`도 바뀌지 않는다. 허용한 필드를 `patch`에 담아 `update`에 넘겼는지 본다.
- 101자를 막았는데 100자도 막혔다. `>`와 `>=` 중 어느 쪽을 썼는지 본다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

화면에 `maxlength`와 수량 검사가 있는데도 서버에서 다시 검사해야 하는 이유는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

화면의 검사는 브라우저 안에서만 동작하고 요청은 브라우저 밖에서 직접 만들어 보낼 수 있다. 서버는 요청이 화면을 거쳤는지 알 수 없다. 클라이언트 검증은 사용자에게 빨리 알려 주는 편의이고 막는 일은 서버 검증이 한다.

</details>

프로필 수정 API가 `req.body`를 통째로 DB에 저장한다. 어떤 문제가 생기고 어떻게 고치는가. 고친 뒤에도 따로 확인해야 하는 것은 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

폼에 없던 `role` 같은 필드를 덧붙이면 그 필드까지 바뀐다(대량 할당). OWASP API Top 10 2023에서는 API3(객체 속성 수준의 권한 문제)에 속한다. 고치는 방법은 클라이언트가 고칠 수 있는 필드(예: `name`)만 골라 받는 허용 목록이고 권한에 관한 값은 서버가 정한다. 그래도 "이 사용자가 이 객체를 고칠 수 있는가"는 소유자 확인으로 따로 해야 한다.

</details>

주문 금액을 클라이언트가 보내게 두면 안 되는 이유는 무엇이고, 서버는 무엇으로 금액을 계산하는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

클라이언트가 보낸 금액은 주장일 뿐이라서 1원으로 적어 보내도 서버가 알 수 없다. 서버는 DB에 있는 상품 가격과 검증을 통과한 수량으로 합계를 계산한다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] 요청을 받는 엔드포인트마다 필드별 타입, 범위, 길이, 필수 여부를 적었다.
- [ ] 요청 본문을 모델에 통째로 넘기는 코드를 검색했다(`update(req.body)` 같은 모양).
- [ ] `role`, `price`, `status`, `ownerId`처럼 서버가 정할 값을 목록으로 만들었다.
- [ ] 테스트 환경에서 폼에 없는 필드를 덧붙여 보내고 저장 결과가 바뀌지 않는지 봤다.
- [ ] 수량에 음수·소수·문자열을 넣어 보고 글자 수 단위(화면, 서버, DB 열)가 같은지 확인했다.

### 더 읽을 곳

- [OWASP Input Validation Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html) — 허용 목록, 구문·의미 검증, 서버 검증
- [OWASP Mass Assignment Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html) — 대량 할당과 허용 목록 해결
- [OWASP API3:2023 Broken Object Property Level Authorization](https://api-security.owasp.org/editions/2023/en/0xa3-broken-object-property-level-authorization) — 2023판의 합쳐진 항목
- [OWASP API6:2019 Mass Assignment](https://api-security.owasp.org/editions/2019/en/0xa6-mass-assignment) — 2019판의 원래 항목
- [PortSwigger, Examples of business logic vulnerabilities](https://portswigger.net/web-security/logic-flaws/examples) — 클라이언트 값만 믿는 업무 로직 예
- [MDN, String: length](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/String/length) — UTF-16 코드 단위

### 다음 주

6주차는 WebSocket이다. 연결할 때 한 번 인증했다고 해서 그 뒤의 메시지를 믿을 수 있을까. 이번 주의 검증과 4주차의 인가를 메시지 단위로 다시 적용한다.
