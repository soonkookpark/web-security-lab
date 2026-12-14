---
layout: default
title: 글자가 코드가 되는 순간 — XSS와 출력 처리
order: 9
group: course
summary: 사용자가 쓴 댓글이 서식으로 해석되는 것을 관찰하고, 화면에 내보내는 방식을 안전하게 바꾼다.
---

이번 주가 끝나면 아래 세 가지를 할 수 있다.

- 저장형·반사형·DOM 기반 XSS를 "글자가 어디서 들어와 어디서 해석되는가"로 구분한다.
- 같은 댓글을 `lab.render`와 `lab.renderText`로 표시해 보고 차이를 설명한다.
- 표시 코드를 안전한 방식으로 바꾸고 서버에 길이·형식 검증을 넣는다.

<p class="lab-reset"></p>

## 1. 배우기

### 브라우저는 받은 문자열을 HTML로 읽는다

브라우저는 서버가 보낸 글자를 두 가지 중 하나로 읽는다. 그냥 글자로 읽거나 HTML로 읽는다. HTML로 읽으면 `<b>`는 굵은 글씨, `<h3>`는 제목을 뜻하는 표시가 된다.

여기서 문제가 생긴다. 댓글 같은 사용자 입력이 서버를 거쳐 HTML 안에 그대로 들어가면 브라우저는 그 글자도 똑같이 HTML로 읽는다. 사용자가 쓴 글자가 서식이 된다. 서식을 바꿀 수 있으면 페이지의 구조도 바꿀 수 있다.

XSS(Cross-Site Scripting, 교차 사이트 스크립팅)는 이 현상의 가장 위험한 형태다. MDN은 공격자가 대상 사이트의 코드인 것처럼 악의적인 코드를 실행시키는 공격이라고 설명한다. 성립 조건은 두 가지다.

1. 사이트가 공격자도 만들 수 있는 입력을 받는다.
2. 그 입력을 실행되지 않게 처리하지 않은 채 페이지에 넣는다.

> 이번 주 실습은 서식이 해석되는 데까지만 본다. 구조가 바뀌는 것을 눈으로 보면 이유는 충분히 이해된다. 스크립트가 실행되는 예시는 이 블로그에 싣지 않는다.
{: .note}

### 세 가지 종류

OWASP는 XSS를 두 축으로 나눈다. 저장형과 반사형은 공격용 글자가 피해자에게 **도달하는 경로**를, DOM 기반은 **처리되는 위치**를 가리킨다.

| 종류 | 글자가 들어오는 곳 | 해석되는 곳 | 예 |
|---|---|---|---|
| 저장형 (stored) | 서버가 저장해 둔 데이터 | 나중에 그 데이터를 보여 주는 응답 | 댓글, 게시글. 그 페이지를 보는 모든 사람에게 전달된다 |
| 반사형 (reflected) | 요청에 담긴 값 | 바로 그 요청의 응답 | 검색어를 "검색 결과: ○○"로 되돌려 보여 주는 화면 |
| DOM 기반 | 주소나 서버 응답 | 브라우저의 자바스크립트가 DOM에 쓰는 순간 | `innerHTML`로 받은 값을 화면에 넣는 코드 |

DOM(Document Object Model)은 브라우저가 HTML을 읽어 메모리에 만든 구조다. 자바스크립트는 이 구조를 직접 고칠 수 있다.

저장형은 한 번 심어 두면 계속 퍼지므로 보통 가장 심각하다. DOM 기반은 서버를 거치지 않고 브라우저 안에서만 일어나기도 한다. 이때는 서버 로그에 흔적이 없을 수 있다.

### 방어의 중심은 출력 시점이다

글자를 입력받을 때 위험해 보이는 것을 지우는 방식은 주 방어가 될 수 없다. 같은 글자라도 어디에 놓이느냐에 따라 위험이 달라지기 때문이다. 방어는 글자를 **내보내는 순간**에 그 자리에 맞게 처리하는 것이다. 이것을 출력 인코딩(output encoding)이라고 한다. 위험한 글자를 안전한 표기로 바꿔서 브라우저가 글자로만 읽게 하는 일이다.

| 놓이는 자리 | 처리 |
|---|---|
| HTML 본문 | `& < > " '` 다섯 글자를 HTML 표기로 바꾼다 |
| HTML 속성 값 | 값을 항상 따옴표로 감싼다. 속성 안의 이벤트 핸들러 코드에는 속성 인코딩만으로는 부족하다 |
| 자바스크립트 안 | 라이브러리의 인코더를 쓴다. 사용자 값으로 코드나 식별자를 만들지 않는다 |
| URL | 매개변수 값에만 `encodeURIComponent()` 같은 URL 인코딩을 적용한다. 주소 전체에 적용하지 않는다 |
| CSS | 사용자 값을 CSS에 직접 끼워 넣지 않는다. 고정된 속성 이름과 허용 목록의 값을 쓴다 |

그리고 인코딩으로도 안전해지지 않는 자리가 있다. `<script>` 바로 안, HTML 주석 안, `<style>` 바로 안, 태그 이름과 속성 이름, `eval()`이다. OWASP는 이런 자리에 변수를 넣지 말라고 한다.

> 방어는 글자를 내보내는 순간에 한다. 같은 글자도 놓이는 자리에 따라 필요한 처리가 다르다.
{: .key}

### 안전한 API를 쓴다

브라우저 자바스크립트로 화면을 고칠 때는 글자를 그대로 넣는 API(싱크, sink)를 고른다. OWASP는 DOM 기반 XSS를 고치는 가장 좋은 방법이 올바른 출력 싱크를 쓰는 것이라고 한다.

| 안전한 쪽 | 위험한 쪽 |
|---|---|
| `textContent`, `insertAdjacentText()` | `innerHTML`, `outerHTML` |
| `document.createTextNode()` | `document.write()`, `insertAdjacentHTML()` |
| `className`, `value` | `eval()`, 문자열을 받는 `setTimeout` |

`setAttribute()`는 일부 속성에서만 안전하다. 이벤트 핸들러 속성 같은 실행 맥락 속성에는 쓰지 않는다.

프레임워크도 같은 원리다. React와 Vue 같은 도구는 기본 렌더링에서 글자를 자동으로 인코딩해 준다. 대신 `dangerouslySetInnerHTML` 같은 우회 지점이 있고 이것을 쓰면 `innerHTML`과 같은 위험이 돌아온다. 그래서 이름에 위험하다는 뜻이 들어 있다.

### HTML을 꼭 보여 줘야 할 때

게시판 서식처럼 사용자가 쓴 HTML 일부를 정말로 보여 줘야 하는 서비스가 있다. 인코딩하면 서식이 사라지므로 이때는 인코딩을 쓸 수 없다. 대신 정화(sanitization)를 쓴다. 허용한 태그만 남기고 나머지는 제거하는 처리다.

- 직접 만들지 않는다. OWASP는 HTML 정화에 DOMPurify를 권한다.
- 정화한 결과를 나중에 고치지 않는다. 정화 뒤에 문자열을 수정하면 보안 효과가 쉽게 사라진다.
- 라이브러리를 정기적으로 갱신한다.
- 브라우저 내장 Sanitizer API의 `setHTML()`도 있다. 아직 Baseline이 아니어서 지원이 고르지 않고 Safari는 지원하지 않는다. 미지원 환경에서는 DOMPurify로 대신하라는 안내가 있다.

### CSP와 HttpOnly는 보조 수단이다

CSP(Content Security Policy)는 응답 헤더로 "이 페이지는 이런 출처의 스크립트만 실행한다"고 브라우저에게 알리는 설정이다. 잘 만든 CSP는 뚫린 코드의 피해를 줄여 준다. 그러나 OWASP는 설정을 잘못하기 쉬우므로 1차 방어로 삼지 말라고 한다. CSP가 코드를 고치는 일을 대신하지는 못한다.

web.dev가 권장하는 형태는 응답마다 새로 만든 nonce(한 번만 쓰는 난수)를 쓰는 strict CSP다. 도메인을 허용 목록으로 나열하는 방식은 대부분의 구성에서 우회되므로 권하지 않는다. 도입할 때는 `Content-Security-Policy-Report-Only`로 차단 없이 위반만 먼저 모아 본다.

HttpOnly 쿠키와의 관계도 짚어 둔다. HttpOnly는 자바스크립트가 `document.cookie`로 쿠키를 읽는 것을 막는다. 그러나 쿠키는 자바스크립트가 보낸 `fetch()` 요청에도 그대로 붙는다. 그래서 XSS가 있으면 쿠키를 읽지 않고도 사용자 권한으로 요청을 보낼 수 있다. HttpOnly는 값이 유출되는 것은 막아도 XSS 자체는 막지 못한다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| React나 Vue를 쓰면 XSS는 없다 | 기본 렌더링만 안전하다. `dangerouslySetInnerHTML`, 사용자 URL을 `href`에 넣기, 직접 DOM 조작, 서드파티 컴포넌트에서 다시 생긴다 |
| 입력할 때 위험한 글자를 지우면 된다 | 방어 위치는 출력이다. 출력 문맥에 맞는 인코딩이 기본이고 입력 필터는 보조다 |
| HttpOnly 쿠키면 XSS 피해가 없다 | 쿠키 읽기만 막힌다. 사용자 권한으로 요청 보내기와 화면 바꾸기는 그대로 가능하다 |
| CSP를 걸면 끝이다 | OWASP는 CSP를 1차 방어로 삼지 말라고 한다. 허용 목록 방식은 대부분 우회된다 |
| DOM XSS는 서버 로그나 WAF로 잡힌다 | 브라우저 안에서만 일어나면 서버에 흔적이 없을 수 있다 |
| 한 번 정화했으니 안전하다 | 정화한 뒤에 문자열을 고치거나 다른 맥락에서 다시 해석하면 무효가 된다 |

## 2. 해 보기

아래 블록은 내 브라우저 역할을 한다. [복사]해서 `localhost:3000`의 콘솔에 붙여넣으면 내 PC의 실습 서버로 요청이 간다. 코드를 고쳐서 보내도 된다. 실제 인터넷으로는 아무것도 나가지 않는다.

이번 실습에서 쓰는 글자는 굵은 글씨, 밑줄, 제목 태그뿐이다. 서식이 해석되는지만 살핀다.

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

`200 { ok: true }`가 나오면 로그인됐다.

### 2-2. 서식이 든 댓글을 저장한다

일반 글자와 서식 표시가 섞인 댓글을 쓴다. 서버는 이 글자를 그대로 저장한다.

```js
const text = '<h3>공지</h3>이 글은 <b>굵게</b> 그리고 <u>밑줄</u>';
const r = await fetch('/api/comments', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ text })
});
console.log(r.status, await r.json());
```
{: .run}

`201`과 함께 저장된 댓글이 나온다. DB에 무엇이 들어 있는지 본다.

<p class="lab-db" data-table="comments"></p>

`text` 칸에는 쓴 글자가 한 글자도 바뀌지 않고 들어 있다. 저장형은 여기서 시작된다. 저장된 글자는 이제 이 댓글을 보는 모든 사람의 화면에 들어간다.

### 2-3. 같은 글을 두 방식으로 표시한다

저장된 댓글 목록을 불러와서 한 번은 `lab.render()`로 한 번은 `lab.renderText()`로 표시한다. `lab.render()`는 받은 글자를 HTML로 읽고 `lab.renderText()`는 글자 그대로 보여 준다. 둘 다 `localhost:3000` 페이지 가운데의 점선 칸에 그린다. 같은 칸에 번갈아 그리므로 호출 사이에 2초씩 쉰다. 콘솔에 `HTML로 읽기`가 찍히면 점선 칸을, 이어서 `글자로 읽기`가 찍히면 점선 칸을 다시 본다. (이 글의 글자는 서식 태그뿐이라 안전하다. 이 페이지 안 모드에서는 격리된 미리보기 창이 따로 두 개 생긴다.)

```js
const comments = await (await fetch('/api/comments')).json();
for (const c of comments) {
  console.log('HTML로 읽기');
  lab.render(c.text);
  await sleep(2000);
  console.log('글자로 읽기');
  lab.renderText(c.text);
  await sleep(2000);
}
```
{: .run}

점선 칸이 두 번 바뀐다. 처음에는 "공지"가 제목 크기의 굵은 글씨로 보이고 "굵게"는 굵게 "밑줄"은 밑줄로 보인다. 다음에는 `<h3>공지</h3>이 글은 <b>굵게</b> ...` 가 쓴 그대로 보인다.

DB에 저장된 값은 똑같다. 화면에 내보내는 방식 하나만 달라졌다.

### 2-4. 무엇이 일어난 것인가

첫 번째 표시에서 댓글을 쓴 사람은 페이지의 구조를 바꿨다. 일반 사용자가 제목 크기를 정했다. 지금은 무해한 서식이지만 해석되는 범위가 서식에서 끝난다는 보장은 없다. 이 서버에서는 사용자가 쓴 글자가 구조가 될 수 있는 길이 열려 있다. 그것이 문제다.

- 입력한 사람은 누구인가? → 로그인한 일반 사용자다. 특별한 권한이 필요 없다.
- 서버가 저장을 거부했는가? → 아니다. 서버 입장에서는 평범한 글자다.
- 문제는 어디서 생겼는가? → 표시하는 쪽이다. 받은 글자를 HTML로 읽는 방식으로 내보냈다.

## 3. 막기

이제 개발자 자리에 앉는다. 표시 코드를 바꾸고 서버 검증을 넣은 뒤 요청을 다시 실행해 본다.

시작하기 전에 서버를 한 번 껐다 켠다(`Ctrl+C` 뒤 `node server.js`). 앞 주의 수정은 `server.js`에 그대로 둔다. 5주차에 댓글 검사를 넣었다면 3-2의 정답 코드로 그 라우트를 통째로 바꾼다.

### 3-1. 표시 코드를 글자로 읽는 방식으로 바꾼다

할 일: 아래 코드는 댓글을 `lab.render()`로 내보낸다. 댓글 내용은 사용자가 정하므로 글자 그대로 보여 주는 방식으로 바꾼다. 먼저 그대로 보내서 서식이 적용되는지 보고, 고친 뒤 다시 보낸다. 그려진 결과는 `localhost:3000` 페이지의 점선 칸에 나온다. 이 블록은 저장과 표시를 함께 하므로 로그인부터 한다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
await fetch('/api/comments', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ text: '<u>밑줄</u> 과 <b>굵게</b>' })
});
const comments = await (await fetch('/api/comments')).json();
for (const c of comments) {
  lab.render(c.text);
}
```
{: .run}

<details class="hint" markdown="1">
<summary>힌트 1 — 무엇을 바꾸나</summary>

바꿀 곳은 `lab.render(c.text)` 한 줄이다. 받은 글자를 HTML로 읽는 함수를 글자 그대로 보여 주는 함수로 바꾼다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
await fetch('/api/comments', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ text: '<u>밑줄</u> 과 <b>굵게</b>' })
});
const comments = await (await fetch('/api/comments')).json();
for (const c of comments) {
  lab.renderText(c.text);
}
```
{: .run}

- 브라우저에서는 `textContent`가 같은 역할을 한다. 값을 HTML로 해석하지 않고 글자로만 넣는다.
- 고치는 위치는 화면에 내보내는 코드다. 서버의 저장 코드와 저장된 값은 그대로 두고 표시할 때 처리한다.
- 같은 데이터가 앱 화면, 이메일, 관리자 화면으로 각각 나갈 수 있다. 그래서 내보내는 자리마다 그 자리에 맞는 처리를 한다.

</details>

### 3-2. 서버에서 댓글 형식을 검증한다

표시 코드를 고쳤어도 서버는 어떤 값이든 저장한다. 글이 아닌 값이나 지나치게 긴 값이 들어오면 다른 화면에서 문제를 일으킬 수 있다. 서버가 받을 수 있는 형식을 정해 둔다.

할 일: 댓글 `text`가 문자열이 아니면 `400 bad_text`, 공백을 뺀 길이가 1자 미만이거나 100자를 넘으면 `400 bad_length`로 거부한다. 정상 댓글은 공백을 뺀 값으로 저장한다.

```js
app.post('/api/comments', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const c = await db.comments.insert({ userId: req.session.userId, text: req.body.text });
  res.status(201).json(c);
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 순서</summary>

`db.comments.insert`를 부르기 전에 검사한다. 저장한 뒤에 검사하면 이미 DB에 들어간 값을 되돌릴 수 없다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 타입부터</summary>

길이를 재기 전에 `typeof text === 'string'`인지 본다. 숫자나 객체에는 `.trim()`이 없어서 서버가 예외를 던진다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.post('/api/comments', async (req, res) => {
  if (!req.session) return res.status(401).json({ error: 'unauthenticated' });
  const { text } = req.body;
  // 타입을 먼저 보고 그다음에 길이를 잰다
  if (typeof text !== 'string') return res.status(400).json({ error: 'bad_text' });
  const t = text.trim();
  if (t.length < 1 || t.length > 100) return res.status(400).json({ error: 'bad_length' });
  const c = await db.comments.insert({ userId: req.session.userId, text: t });
  res.status(201).json(c);
});
```
{: .server}

- 이 검증은 서식 글자를 막지 않는다. `<b>`가 든 댓글도 저장된다. 서버는 크기와 형식을 지키고 해석 문제는 표시 쪽이 해결한다.
- 서식 글자를 걸러내는 방식은 일부러 쓰지 않았다. 걸러낼 글자 목록은 출력 자리에 따라 달라지므로 입력 단계에서 완성할 수 없다.

</details>

3-2의 정답을 `server.js`에 넣고 서버를 다시 켠 뒤 거부되는 경우를 시험한다. 서버를 켜면 로그인이 사라지므로 이 상자가 로그인부터 한다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
const post = async (text) => {
  const r = await fetch('/api/comments', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text })
  });
  console.log(r.status, await r.json());
};
await post(123);
await post('a'.repeat(101));
await post('<b>굵게</b>');
```
{: .run}

답안대로 적용했다면 `400 bad_text`, `400 bad_length`, 그리고 `201`이 차례로 나온다. 서식 글자가 든 댓글은 길이와 형식이 맞으므로 저장된다.

### 3-3. 직접 만든 escape 함수를 읽는다

인코딩을 직접 구현한 코드는 자주 보게 되므로 읽는 연습을 한다. 아래 함수는 HTML 본문에 넣을 글자를 처리한다. 보내면 `localhost:3000` 페이지의 점선 칸에 결과가 나온다.

```js
function escapeHtml(s) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };
  return String(s).replace(/[&<>"']/g, (c) => map[c]);
}

lab.render(escapeHtml('<h3>공지</h3>이 글은 <b>굵게</b>'));
console.log(escapeHtml('A&B "인용" \'작은따옴표\''));
```
{: .run}

점선 칸에는 서식이 적용되지 않은 글자가 그대로 보인다. 콘솔에는 `A&amp;B &quot;인용&quot; &#x27;작은따옴표&#x27;`가 나온다.

이 함수가 처리하는 다섯 글자는 OWASP가 HTML 본문에서 권하는 목록과 같다. 다음 질문에 답해 본다.

1. 왜 `&` 도 바꾸는가?
2. 이 함수의 결과를 `<script>` 안이나 `<style>` 안에 넣어도 안전한가?
3. 이 함수의 결과를 따옴표 없는 속성에 넣는 아래 코드는 어떤가?

```text
const html = '<div class=' + escapeHtml(cls) + '>';
```

<details class="answer" markdown="1">
<summary>답과 한계</summary>

1. `&`는 HTML 표기의 시작 글자다. 바꾸지 않으면 사용자가 쓴 `&lt;` 라는 글자가 화면에서 `<`로 바뀌어 보인다. 쓴 글자와 보이는 글자가 달라진다.
2. 안전하지 않다. `<script>` 바로 안과 `<style>` 바로 안은 인코딩으로도 안전해지지 않는 자리다. 그 자리에는 사용자 값을 넣지 않는다.
3. 위험하다. 속성 값은 항상 따옴표로 감싸야 한다. 따옴표가 없으면 공백 하나로 값이 끝나기 때문에 이 함수가 처리하는 다섯 글자로 충분하지 않다. 템플릿 엔진의 자동 이스케이프도 따옴표 없는 속성은 막지 못한다.

한계는 이것이다. 이스케이프 규칙은 문맥마다 달라서 HTML 본문용 함수 하나를 어디에나 쓸 수는 없다. 본문, 속성, 자바스크립트, URL, CSS에는 각각 맞는 인코더가 있고 직접 만들기보다 검증된 라이브러리나 프레임워크의 기본 기능을 쓰는 편이 안전하다.

</details>

## 4. 판정

이번 주에는 자동 판정이 없다. 스스로 답한다. 모두 예라고 답할 수 있으면 이번 주 목표를 달성했다.

- [ ] 저장형, 반사형, DOM 기반의 차이를 "글자가 어디서 들어와 어디서 해석되는가"로 설명할 수 있다.
- [ ] 2-3에서 두 표시의 차이가 코드의 어느 한 줄에서 갈렸는지 짚을 수 있다.
- [ ] 방어가 입력 시점이 아니라 출력 시점이라는 이유를 한 문장으로 말할 수 있다.
- [ ] `textContent`와 `innerHTML`의 차이를 설명할 수 있다.
- [ ] 서버 검증이 서식 글자를 막지 못하는데도 필요한 이유를 말할 수 있다.
- [ ] HTML을 허용해야 할 때 직접 걸러내지 않고 정화 라이브러리를 쓰는 이유를 말할 수 있다.
- [ ] CSP와 HttpOnly가 각각 무엇을 줄여 주고 무엇은 못 막는지 말할 수 있다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

댓글을 화면에 보여 줄 때 `innerHTML` 대신 무엇을 쓰고 그 이유는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`textContent`를 쓴다. 값을 HTML로 해석하지 않고 글자 그대로 넣기 때문에 태그로 읽힐 여지가 없다.

</details>

HttpOnly 쿠키를 쓰는 사이트에 XSS가 있으면 공격자는 무엇을 할 수 있고 무엇을 못 하는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

쿠키 값을 읽어 가져가지는 못한다. 그러나 피해자의 브라우저에서 요청을 보내면 쿠키가 자동으로 붙으므로 피해자 권한으로 할 수 있는 동작은 공격자도 할 수 있다. HttpOnly는 XSS를 막지 못하지만 피해를 일부 줄인다.

</details>

HTML 서식을 허용하는 게시판에서 사용자가 올린 글을 어떻게 처리해야 하는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

인코딩하면 서식이 사라지므로 정화(sanitization)를 쓴다. 직접 만들지 않고 DOMPurify 같은 검증된 라이브러리를 쓰며 정화한 결과를 나중에 고치지 않는다. 정화는 화면에 넣는 바로 그 자리에서 한다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] 사용자가 쓴 값이 화면에 나오는 자리를 전부 적었다.
- [ ] `innerHTML`, `dangerouslySetInnerHTML`, 템플릿의 이스케이프 해제 문법(`safe`, `raw` 등)을 코드에서 검색했다.
- [ ] 이름에 `<b>test</b>`를 넣고 저장해서 화면에 서식이 아닌 글자로 보이는지 봤다.
- [ ] 같은 값을 소스 보기에서 열어 `&lt;b&gt;`처럼 바뀌어 있는지 봤다.
- [ ] 속성 값을 따옴표로 감쌌는지 템플릿을 검색했다.
- [ ] 세션 쿠키에 `HttpOnly`가 붙어 있는지 살폈다.

### 다음 주

10주차는 CSRF다. 이번 주는 사용자 글자가 우리 페이지 안에서 해석되는 문제였다. 다음 주는 다른 사이트에서 시작된 요청에 브라우저가 쿠키를 붙여 보내는 문제를 다룬다.

### 더 읽을 곳

- [OWASP, Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [OWASP, DOM based XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)
- [MDN, Cross-site scripting (XSS)](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)
- [PortSwigger, Cross-site scripting](https://portswigger.net/web-security/cross-site-scripting)
- [web.dev, Mitigate XSS with a strict CSP](https://web.dev/articles/strict-csp)
- [MDN, Set-Cookie (HttpOnly)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
