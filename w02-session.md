---
layout: default
title: 로그인 상태는 어디에 있는가 — 세션과 쿠키
order: 2
group: course
summary: 로그아웃해도 옛 쿠키가 통하는지 시험하고, 서버에서 세션을 없애고 쿠키 속성을 붙인다.
checks: [w2-logout, w2-cookie]
---

이번 주에는 세 가지를 할 수 있게 된다.

- 로그인 상태가 어디에 저장되는지 세션과 쿠키로 설명한다.
- 로그아웃한 뒤에도 옛 쿠키 값이 통하는지 시험한다.
- 서버 코드에서 세션을 폐기하고 쿠키 속성을 붙여 판정을 통과한다.

<p class="lab-reset"></p>

## 1. 배우기

### HTTP는 앞 요청을 기억하지 못한다

HTTP는 **상태가 없다**(stateless). 서버는 요청 하나를 처리하고 나면 그 요청을 잊는다. 방금 로그인에 성공한 사람이 다음 요청을 보내도 서버 입장에서는 처음 보는 요청이다.

그래서 "이 사람은 로그인했다"는 사실을 어딘가에 붙여 보내야 한다. 가장 흔한 방법이 **쿠키**다. 쿠키는 서버가 브라우저에 맡겨 두는 작은 문자열이고 브라우저가 이후 요청마다 자동으로 돌려보낸다.

```text
1. 브라우저 → 서버   POST /api/login  (아이디, 비밀번호)
2. 서버 → 브라우저   Set-Cookie: sid=9f3a...      ← 번호표를 준다
3. 브라우저 → 서버   GET /api/me   Cookie: sid=9f3a...   ← 번호표를 내민다
4. 서버              9f3a...가 누구 것인지 서버의 장부에서 찾는다
```

이 방식을 **세션**이라 부른다. 쿠키에는 뜻 없는 임의의 문자열(**세션 ID**)만 두고 누구인지는 서버의 장부에 적어 둔다. 보관함 번호표와 같다. 번호표에는 아무 정보가 없고 창구가 장부를 본다.

> 세션 ID를 가진 사람이 곧 그 사용자다. 서버는 번호표를 내민 사람이 원래 받은 사람인지 알 길이 없다. 그래서 세션 ID가 새면 로그인한 것과 같은 일이 벌어진다.
{: .key}

### Set-Cookie 속성

서버는 쿠키를 줄 때 속성을 함께 붙인다. 속성은 쿠키를 누가 읽고 어디로 가고 언제까지 사는지를 정한다.

```text
Set-Cookie: sid=9f3a...; HttpOnly; Secure; SameSite=Lax; Max-Age=3600
```

| 속성 | 하는 일 | 없으면 |
|---|---|---|
| `HttpOnly` | 페이지의 JavaScript가 쿠키를 읽지 못하게 한다 | 페이지에 스크립트가 끼어들면 쿠키 값을 읽어 간다 |
| `Secure` | `https:` 요청에만 쿠키를 보낸다 | 암호화되지 않은 통로로도 쿠키가 실려 간다 |
| `SameSite` | 다른 사이트에서 출발한 요청에 쿠키를 붙일지 정한다 | 다른 사이트가 사용자 몰래 보낸 요청에도 쿠키가 붙는다 |
| `Max-Age` | 쿠키가 살아 있는 시간(초). 0 이하면 즉시 만료 | 브라우저를 닫으면 지워지는 세션 쿠키가 된다 |

`SameSite`의 값은 세 가지다.

- `Strict`: 같은 사이트에서 출발한 요청에만 붙는다. 다른 사이트의 링크를 눌러 들어온 첫 요청에도 붙지 않는다.
- `Lax`: 같은 사이트 요청에 붙는다. 주소창이 바뀌는 이동(링크 클릭)이면서 읽기 전용 메서드인 요청에도 붙는다. 다른 사이트의 `fetch()`나 POST 요청에는 붙지 않는다.
- `None`: 다른 사이트 요청에도 붙는다. `Secure`가 함께 있어야 한다.

`SameSite`를 적지 않으면 어떻게 될까. 브라우저마다 다르다. Chrome과 Edge는 `Lax`처럼 다루지만 Firefox와 Safari는 그렇지 않다(MDN 호환성 데이터 기준). Chrome의 기본 `Lax`는 직접 적은 `Lax`보다 느슨하다. 쿠키를 받은 지 2분 안에는 다른 사이트의 POST 요청에도 쿠키를 붙이는 예외가 있다. OWASP는 기본값에 기대지 말고 항상 직접 적으라고 권한다.

`HttpOnly`가 막는 것은 **읽기**다. 페이지 안의 스크립트가 `fetch()`로 요청을 보내면 `HttpOnly` 쿠키도 그대로 실려 간다.

### 세션 ID는 추측할 수 없어야 한다

세션 ID는 비밀번호와 같은 역할을 한다. 값이 `1, 2, 3, ...`처럼 순서대로 늘어나면 남의 번호표를 그냥 짐작해서 낼 수 있다. 그래서 세션 ID는 **암호학적으로 안전한 난수 생성기**(CSPRNG)로 만들고 값 자체에는 아무 뜻도 담지 않는다. 사용자 이름이나 시각을 섞어서 만들면 안 된다.

얼마나 길어야 할까. 출처마다 기준이 다르다.

| 출처 | 세션 ID 엔트로피 |
|---|---|
| OWASP 세션 관리 치트시트 | 최소 64비트. 직접 만든다면 128비트 이상을 권장한다 |
| OWASP ASVS 5.0 (7.2.3) | 128비트 이상 |

엔트로피는 "값을 짐작하려면 몇 번을 찍어 봐야 하는가"를 비트로 센 숫자다. 직접 만들지 말고 프레임워크가 주는 세션 기능을 쓰는 것이 기본이다.

로그인에 성공하는 순간에는 세션 ID를 새로 발급해야 한다. 로그인 전에 쓰던 ID를 그대로 이어 쓰면 누군가 미리 알고 있던 ID가 로그인된 세션이 된다(세션 고정).

### 로그아웃은 서버에서 일어난다

로그아웃 버튼이 하는 일은 두 가지로 나뉜다.

1. 브라우저의 쿠키를 지운다.
2. 서버의 장부에서 세션을 지운다.

1번만 하면 내 브라우저에서는 로그아웃된 것처럼 보인다. 그러나 번호표의 사본을 가진 사람(세션 ID를 훔친 사람)은 계속 쓸 수 있다. 서버의 장부에 그 번호가 남아 있기 때문이다. OWASP는 로그아웃할 때 최소한 서버 쪽에서 세션을 무효화해야 한다고 적는다.

> 번호표를 손님 지갑에서 지운다고 창구의 장부에서 번호가 지워지지는 않는다. 창구에서 지워야 번호표가 무효가 된다.
{: .key}

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| 쿠키를 지우면 로그아웃이다 | 내 브라우저의 사본만 지워진다. 서버 세션이 남아 있으면 사본은 계속 통한다 |
| 요즘 브라우저는 다 `SameSite=Lax`가 기본이다 | Chrome과 Edge만 그렇다. 직접 적는 것이 맞다 |
| `HttpOnly`면 스크립트 걱정이 없다 | 쿠키 값을 읽어 가는 것만 막는다. 페이지 안에서 요청을 대신 보내는 것은 막지 못한다 |
| 쿠키의 `Path`로 쿠키를 격리할 수 있다 | `Path`는 보안 수단이 아니다 |
| 세션 ID는 128비트여야 하고 그보다 짧으면 안 된다 | 출처마다 다르다. 치트시트 최소선은 64비트이고 ASVS 5.0은 128비트다 |

## 2. 해 보기

아래 블록은 내 브라우저 역할을 한다. [복사]해서 `localhost:3000`의 콘솔에 붙여넣으면 내 PC의 실습 서버로 요청이 간다. 코드를 고쳐서 보내도 된다. 실제 인터넷으로는 아무것도 나가지 않는다.

### 2-1. 로그인하고 쿠키를 본다

로그인 요청을 보낸 뒤 브라우저가 보관 중인 쿠키를 출력한다.

```js
const r = await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
console.log(r.status, await r.json());
console.log(lab.cookies());
```
{: .run}

`200 { ok: true }`와 함께 `[ { name: 'sid', value: '...' } ]`가 나온다. 이 쿠키가 콘솔에서 읽힌다는 것 자체가 `HttpOnly`가 없다는 뜻이다.

이제 속성을 눈으로 확인한다. 개발자 도구의 **Application(애플리케이션)** 탭을 열고 왼쪽의 Storage > Cookies > `http://localhost:3000`을 누른다. `sid` 줄의 `HttpOnly` 칸은 비어 있고 `SameSite` 칸도 비어 있다. 서버가 속성을 하나도 붙이지 않았다는 뜻이다. (진짜 브라우저는 JavaScript가 `set-cookie` 헤더를 읽지 못하게 하므로 코드로는 속성을 볼 수 없다. Network 탭의 `login` 요청 응답 헤더에서도 `set-cookie: sid=...; Path=/`를 볼 수 있다. 탭 여는 법은 [0주차](w00-setup.html)에 있다.)

`sid` 값은 실행할 때마다 달라진다. 이 값이 번호표다.

### 2-2. 로그아웃한다

```js
const r = await fetch('/api/logout', { method: 'POST' });
console.log(r.status, await r.json());
console.log(lab.cookies());
```
{: .run}

`200 { ok: true }`가 나오고 쿠키 목록은 빈 배열이다. 브라우저의 쿠키는 지워졌다. 로그아웃된 것처럼 보인다.

### 2-3. 적어 둔 번호표를 다시 내민다

이번에는 로그아웃 전에 쿠키 값을 따로 적어 둔다. 훔친 사람이 가진 사본과 같다. 로그아웃한 뒤 `lab.setCookie`로 그 값을 브라우저에 다시 넣고 내 정보를 요청한다. (진짜 브라우저의 `fetch`는 `Cookie` 헤더를 직접 쓰지 못해서 이 방법을 쓴다.) 실행하기 전에 무엇이 나올지 먼저 예상해 본다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
const saved = lab.cookies()[0].value;   // 적어 둔 쿠키 값
console.log('적어 둔 값:', saved);

await fetch('/api/logout', { method: 'POST' });
console.log('로그아웃 뒤 내 쿠키:', lab.cookies());

lab.setCookie('sid', saved);   // 적어 둔 번호표를 다시 내민다
const r = await fetch('/api/me');
console.log(r.status, await r.json());
```
{: .run}

`200`과 함께 앨리스의 정보가 나온다. 로그아웃은 분명히 했는데 적어 둔 번호표가 여전히 통한다.

이 상자는 고치기 전 서버에서만 쓴다. 3-1을 적용하면 쿠키가 `HttpOnly`가 되어 `lab.cookies()`가 빈 배열을 돌려주므로 `lab.cookies()[0].value`에서 오류가 난다. 고친 뒤의 확인은 4번 판정이 대신한다.

### 2-4. 판정한다

[참고 자료 4](04-login.html)의 세 가지 질문으로 판정한다.

1. 유효한 세션 없이 비공개 데이터가 나왔는가? → 아니다. 세션 ID는 있었다.
2. 로그아웃한 사용자의 정보가 나왔는가? → **그렇다.** 내 브라우저에는 쿠키가 없는데 서버는 같은 사람으로 응답했다.
3. 서버가 실제로 그 데이터를 돌려줬는가? → **그렇다.** 응답 본문에 앨리스의 이름과 이메일이 있다.

서버 쪽 문제다. 서버의 로그아웃 코드는 쿠키를 지우라는 응답만 보내고 장부의 세션은 건드리지 않는다.

## 3. 막기

이제 서버 개발자 자리에 앉는다. 아래는 지금 `local/server.js`에 들어 있는 로그인·로그아웃 코드다. 직접 고쳐서 `local/server.js`에 넣고 서버를 껐다 켠 뒤 2-1과 2-2를 다시 실행해 본다. 2-3은 고치기 전 전용이다.

시작하기 전에 서버를 한 번 껐다 켠다(`Ctrl+C` 뒤 `node server.js`).

3-1과 3-2의 수정은 `server.js`에 계속 남겨 둔다. 이후 주차의 코드는 이 수정을 이어받아 쓴다. 규칙은 [0주차](w00-setup.html#keep-edits)에 있다.

### 3-1. 로그인에서 쿠키 속성을 붙인다

할 일: 세션 쿠키에 `HttpOnly`와 `SameSite`를 붙인다. 아래 상자는 지금 `server.js`에 있는 코드다. 이 자리를 직접 고친다.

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
<summary>힌트 1 — 어디를 고치나</summary>

`res.cookie('sid', sid)` 한 줄이다. 이 호출의 세 번째 인자로 속성 객체를 넘길 수 있다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 속성 이름</summary>

속성 객체의 키는 `httpOnly`(참/거짓)와 `sameSite`(문자열)다. 판정은 `sameSite`가 `Lax` 또는 `Strict`인지 본다.

</details>

<details class="hint" markdown="1">
<summary>힌트 3 — Secure는 왜 빠지나</summary>

실제 서비스는 HTTPS이므로 `secure: true`도 붙인다. 이 실습 서버는 `http://localhost`이고 판정도 `Secure`를 요구하지 않는다. 브라우저는 `localhost`에 한해 `http:`에서도 `Secure` 쿠키를 받아 주지만 이 실습에서는 붙이지 않았다.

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
  // HttpOnly: 스크립트가 못 읽는다 / SameSite: 다른 사이트 요청에는 붙지 않는다
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'Lax' });
  res.json({ ok: true });
});
```
{: .server}

- `httpOnly: true`로 페이지의 스크립트가 쿠키 값을 읽지 못한다.
- `sameSite: 'Lax'`를 직접 적었다. 브라우저의 기본값에 맡기지 않는다. 더 엄격하게 `Strict`로 해도 판정은 통과한다.
- 실제 서비스라면 `secure: true`와 만료 시간(`Max-Age`)도 붙인다. 만료 시간은 서버의 세션 만료와 함께 정한다.

</details>

### 3-2. 로그아웃에서 서버 세션을 없앤다

할 일: 쿠키를 지우기 전에 서버의 세션을 폐기한다.

```js
app.post('/api/logout', (req, res) => {
  res.clearCookie('sid'); // 쿠키만 지운다. 서버 세션은 그대로 남는다
  res.json({ ok: true });
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 어떤 세션을 없애나</summary>

요청에 실려 온 세션은 `req.session`에 들어 있다. 로그인하지 않은 채 로그아웃을 눌렀을 때는 `req.session`이 비어 있으므로 먼저 있는지 본다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 어떤 함수인가</summary>

세션을 만드는 함수가 `sessions.create`다. 짝이 되는 함수는 `sessions.destroy`이고 세션의 ID를 인자로 받는다. 세션 ID는 `req.session.id`다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.post('/api/logout', (req, res) => {
  // 쿠키만 지우지 말고 서버의 세션도 폐기한다
  if (req.session) sessions.destroy(req.session.id);
  res.clearCookie('sid');
  res.json({ ok: true });
});
```
{: .server}

- 장부(서버의 세션 저장소)에서 지우는 줄이 핵심이다. 이 줄이 있어야 적어 둔 번호표가 무효가 된다.
- 쿠키를 지우는 줄도 남겨 둔다. 브라우저에 쓸모없는 값이 남지 않게 하는 정리 작업이다.
- 로그인하지 않은 요청에도 오류 없이 `200`을 준다. 로그아웃은 여러 번 눌러도 결과가 같아야 한다.

</details>

## 4. 판정

고친 서버가 실제로 막는지 자동으로 검사한다. 판정은 앨리스로 직접 로그인해 보고 응답과 쿠키를 함께 본다.

**로그아웃하면 서버 세션도 사라진다**

<p class="lab-check" data-check="w2-logout"></p>

**세션 쿠키에 HttpOnly와 SameSite가 있다**

<p class="lab-check" data-check="w2-cookie"></p>

"아직 취약"이 나오면 이유를 읽고 3번으로 돌아간다. 자주 걸리는 지점은 이렇다.

- 쿠키 속성을 붙였는데 `w2-cookie`가 그대로다. 3-1의 코드를 `local/server.js`에 넣고 저장한 뒤 서버를 다시 켰는지 확인한다.
- `w2-logout`이 여전히 `200`이다. `sessions.destroy`는 `clearCookie`보다 앞에 있어도 되고 뒤에 있어도 된다. 다만 라우트가 로그아웃 요청의 `req.session`을 읽고 있는지 살핀다.
- `sameSite`에 `'None'`을 넣었다. 판정은 `Lax`나 `Strict`만 인정한다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

HTTP는 상태가 없다고 하는데 서버는 어떻게 로그인한 사람을 알아보는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

서버가 로그인 성공 때 세션 ID를 만들어 `Set-Cookie`로 브라우저에 맡긴다. 브라우저는 이후 요청마다 그 쿠키를 `Cookie` 헤더로 돌려보내고 서버는 세션 ID로 장부에서 사용자를 찾는다. 누구인지는 서버가 들고 있고 쿠키에는 뜻 없는 번호만 있다.

</details>

로그아웃 때 쿠키만 지우면 왜 부족한가. 서버는 무엇을 해야 하는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

지워지는 것은 내 브라우저의 사본뿐이다. 세션 ID를 이미 복사해 둔 사람은 서버의 장부에 그 세션이 남아 있는 한 계속 쓸 수 있다. 서버가 세션 저장소에서 그 세션을 폐기해야 사본도 무효가 된다.

</details>

`HttpOnly`, `Secure`, `SameSite`는 각각 어떤 위험을 줄이는가. 그리고 `SameSite`를 직접 적어야 하는 이유는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`HttpOnly`는 스크립트가 쿠키 값을 읽는 것을, `Secure`는 암호화되지 않은 통로로 쿠키가 나가는 것을, `SameSite`는 다른 사이트가 시킨 요청에 쿠키가 붙는 것을 줄인다. `SameSite`를 적지 않았을 때의 기본 동작은 브라우저마다 달라서 직접 적어야 어느 브라우저에서나 같은 보호를 받는다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] 브라우저 개발자 도구의 Application > Cookies에서 세션 쿠키의 `HttpOnly`, `Secure`, `SameSite` 열을 봤다.
- [ ] 로그인 전후의 세션 ID를 비교해 바뀌는지 봤다.
- [ ] 로그아웃 전에 세션 쿠키 값을 적어 두고 로그아웃한 뒤 그 값으로 요청을 다시 보내 `401`이 나오는지 봤다.
- [ ] 세션 ID를 직접 만들고 있다면 난수 생성기가 암호학적으로 안전한지 봤다.
- [ ] 세션의 유휴 만료와 절대 만료가 서버에서 강제되는지 봤다.

### 다음 주

3주차는 인증이다. 로그인 자체를 어떻게 튼튼하게 만들고 비밀번호를 어떻게 저장하는지, 그리고 로그인 검사가 빠진 API가 얼마나 쉽게 열리는지를 본다. 지난주 내용은 [1주차 신뢰 경계](w01-trust-boundary.html)에서 이어진다.

### 더 읽을 곳

- [MDN, Set-Cookie 헤더](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) — 쿠키 속성 전체와 `SameSite` 호환성
- [MDN, HTTP 쿠키 사용하기](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies) — 세션 쿠키를 다시 발급하는 방법
- [web.dev, SameSite cookies explained](https://web.dev/articles/samesite-cookies-explained) — 사이트와 출처의 차이
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) — 세션 ID 길이, 로그아웃, 만료
- [OWASP ASVS 5.0 V7 세션 관리](https://raw.githubusercontent.com/OWASP/ASVS/v5.0.0/5.0/en/0x16-V7-Session-Management.md) — 세션 토큰 요구 사항
