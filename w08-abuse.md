---
layout: default
title: 너무 많이, 너무 크게 — 남용 제한과 기록
order: 8
group: course
summary: 아주 큰 메시지와 끝없는 로그인 실패를 서버가 그대로 받는 것을 시험하고, 크기 제한과 실패 횟수 제한, 로그 기록을 넣는다.
checks: [w8-maxpayload]
---

이번 주에 할 수 있게 되는 일은 세 가지다.

- 크기·빈도·연결 수 제한이 왜 필요한지 설명한다.
- 로그에 남길 것과 남기면 안 되는 것을 구분한다.
- 서버 코드에 메시지 크기 제한을 넣고 로그인 실패 횟수 제한과 로그 기록을 직접 만든다.

<p class="lab-reset"></p>

## 1. 배우기

### 정상적인 요청도 너무 많으면 문제다

지난주까지는 요청 하나가 옳은지 그른지를 따졌다. 이번 주는 요청 하나하나는 멀쩡한데 양이 문제인 경우를 다룬다.

- 로그인 요청은 정상 형식이다. 그런데 1초에 수백 번 온다.
- WebSocket 메시지는 정상 JSON이다. 그런데 한 개가 수백 메가바이트다.
- 연결 요청은 정상이다. 그런데 한 사용자가 연결을 수만 개 연다.

서버의 CPU, 메모리, 네트워크, DB 호출 비용은 한정되어 있다. 한 사용자가 그것을 다 쓰면 다른 사용자가 못 쓴다. 비용이 요청 수에 비례하는 서비스(외부 API 호출, 문자 발송)에서는 돈도 샌다. OWASP API Security Top 10 2023은 이 문제를 API4:2023 "Unrestricted Resource Consumption"(제한 없는 자원 소비)으로 다룬다.

그래서 한도를 둔다. 한도에는 빈도 말고도 여러 가지가 있다.

| 한도 | 막는 것 |
|---|---|
| 크기 제한 | 요청 본문, 메시지, 업로드 파일, 배열 길이, 한 페이지에 돌려주는 개수가 끝없이 커지는 것 |
| 빈도 제한(rate limiting) | 정해진 시간 안에 같은 클라이언트가 너무 자주 요청하는 것 |
| 연결 수 제한 | 한 사용자나 한 IP가 연결을 너무 많이 여는 것 |
| 시간 제한 | 처리가 끝없이 길어지는 것, 아무것도 안 보내고 연결만 붙들고 있는 것 |

OWASP WebSocket 치트시트는 WebSocket 메시지 크기를 "보통 64KB 이하"로, 빈도는 "분당 100건이 흔한 출발점"으로 예를 든다. 이 수치는 OWASP가 예로 든 값이다. 우리 서비스의 정상 사용량을 보고 정해야 한다. 연결 수와 유휴 시간 제한은 같은 치트시트에도 구체적인 수치가 없다.

### 429는 무엇을 뜻하나

한도를 넘은 요청에는 `429 Too Many Requests`로 답한다. RFC 6585는 429를 "사용자가 정해진 시간 안에 너무 많은 요청을 보냈다"는 뜻으로 정의한다. 얼마나 기다려야 하는지 `Retry-After` 헤더로 알려 줄 수 있다.

몇 가지를 알아 둔다.

- 무엇을 기준으로 세는지는 표준이 정하지 않는다. IP, 사용자, API 키 모두 가능하다. MDN은 보통 IP 기준이지만 인증된 요청이라면 사용자나 앱 기준도 가능하다고 설명한다.
- 429 응답은 캐시에 저장되면 안 된다.
- 429를 꼭 써야 하는 것은 아니다. 공격을 받는 중에는 429 응답을 만드는 것조차 자원을 쓰므로 연결을 끊는 편이 나을 수 있다고 RFC도 적는다.

### 무엇을 기준으로 세나

기준을 잘못 고르면 한도가 소용없거나 무고한 사람이 막힌다.

- IP 기준은 로그인 전에도 쓸 수 있다. 그러나 공격자가 IP를 바꿔 가며 보내면 우회된다. 같은 IP를 쓰는 다른 사용자도 함께 막힌다.
- 로그인 실패는 **계정** 기준으로 센다. OWASP 인증 치트시트가 권하는 방식이다. 설정할 값은 세 가지다. 몇 번 틀리면 막을지, 몇 분 동안 셀지, 얼마 동안 막을지. 이 치트시트는 구체적인 수치를 주지 않는다.
- 계정 기준 잠금에는 부작용이 있다. 남의 계정을 일부러 틀려서 잠그면 그 사람이 로그인하지 못한다. 잠금이 공격 수단이 되지 않는지 따져야 한다.
- 비밀번호 재설정, 일회용 코드 확인 같은 민감한 동작은 일반 API보다 엄격하게 둔다.

### 로그에 남길 것

보안 로그는 공격이 일어나는 중에 알아채고 일이 터진 뒤에 무슨 일이 있었는지 되짚으려고 남긴다. OWASP 로깅 치트시트는 각 기록에 "언제, 어디서, 누가, 무엇을"이 들어 있어야 한다고 말한다.

이런 이벤트는 항상 남긴다.

- 인증 성공과 실패
- 인가(접근 통제) 실패
- 입력 검증 실패. 공격의 증거로 보기보다 수상한 사건으로 다룬다.
- 세션 관리 실패
- 사용자 추가·삭제, 권한 변경, 관리자 권한 사용 같은 고위험 기능
- 순서를 벗어난 행동이나 한도 초과 시도 같은 수상한 업무 활동

### 로그에 남기면 안 되는 것

로그는 개발자, 운영자, 외부 로그 서비스까지 여러 곳에서 읽힌다. 비밀을 로그에 쓰면 그 비밀이 그만큼 퍼진다.

> 비밀번호, 세션 ID, 접근 토큰은 로그에 쓰지 않는다. 암호화 키, 카드·계좌 정보, 민감한 개인정보도 마찬가지다. 세션을 추적해야 하면 세션 ID 자체 대신 그 해시를 쓴다.
{: .warn}

로그 자체가 공격 입력이 될 수도 있다. 사용자가 보낸 값에 줄바꿈이 들어 있으면 로그에 가짜 줄이 생긴다(로그 주입). JSON 같은 구조화된 형식으로 남기고 사용자 값의 길이를 제한한다.

### 남기기만 하고 아무도 안 보면

로그가 있어도 아무도 읽지 않으면 공격을 알아채지 못한다. OWASP Top 10은 이 문제를 A09로 다룬다. 2021판의 이름은 "Security Logging and Monitoring Failures"였다. 2025판은 **A09:2025 Security Logging & Alerting Failures**(보안 로깅 및 알림 실패)다. 이름에서 모니터링이 빠지고 알림(Alerting)이 들어갔다. 로그인 실패가 갑자기 늘어나면 사람에게 연락이 가는 장치가 있어야 한다는 뜻이다.

A09:2025가 드는 실패 조건에는 이런 것이 있다. 로그인이나 로그인 실패가 기록되지 않는다. 로그를 아무도 보지 않는다. 로그가 서버 안에만 있다. 알림 기준과 대응 절차가 없다. 로그에 민감한 정보가 들어 있다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| 빈도 제한은 IP로 걸면 된다 | 표준은 기준을 정하지 않는다. 로그인 실패는 계정 기준이 맞고 IP는 보조로 쓴다. 보통은 여러 기준을 겹친다 |
| 한도를 넘으면 반드시 429로 답해야 한다 | RFC 6585는 429 사용을 의무로 두지 않는다. `Retry-After`도 선택이다 |
| 로그는 많이 남길수록 좋다 | 비밀번호·토큰·세션 ID를 남기면 로그가 취약점이 된다 |
| 로그를 남기면 공격을 탐지한 것이다 | 보는 사람과 알림이 없으면 탐지가 아니다. 그래서 2025판 이름이 Alerting으로 바뀌었다 |
| 계정 잠금은 무조건 안전하다 | 남의 계정을 일부러 잠그는 데 쓸 수 있다 |

## 2. 해 보기

아래 블록은 내 브라우저 역할을 한다. 요청은 내 PC의 실습 서버로만 가고 실제 인터넷으로는 아무것도 나가지 않는다.

### 2-1. 아주 큰 메시지를 보낸다

앨리스로 로그인하고 채팅방에 글자 100만 개짜리 메시지 하나를 보낸다. 6주차에 본 `room-a`에는 앨리스가 속해 있다.

```js
await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});

const ws = new WebSocket('ws://localhost:3000/ws');
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  console.log('받음:', m.type, '글자 수', m.text ? m.text.length : '-');
};
ws.onclose = (e) => console.log('연결 닫힘:', e.code);
await new Promise((resolve) => { ws.onopen = resolve; });

ws.send(JSON.stringify({ type: 'chat.send', roomId: 'room-a', text: 'a'.repeat(1000000) }));
await sleep(200);
console.log('연결 상태:', ws.readyState, '(1이면 열려 있음)');
```
{: .run}

`받음: chat.message 글자 수 1000000`이 나온다. 서버는 100만 글자를 그대로 받아서 방 안의 모든 사람에게 다시 뿌렸다. 연결도 닫히지 않았다. 이런 메시지를 계속 보내면 그만큼 서버의 메모리와 네트워크를 쓴다.

### 2-2. 로그인 실패를 반복한다

이번에는 앨리스의 비밀번호를 틀리게 서른 번 보낸다. 중간에 멈추라고 말하는 장치가 있는지 본다.

```js
let n401 = 0, last;
for (let i = 1; i <= 30; i++) {
  const r = await fetch('/api/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'alice', password: 'guess-' + i })
  });
  if (r.status === 401) n401++;
  last = r.status;
}
console.log('401 횟수:', n401, '/ 마지막 응답:', last);

const ok = await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
console.log('맞는 비밀번호로:', ok.status);
```
{: .run}

`401 횟수: 30 / 마지막 응답: 401`이고 맞는 비밀번호로는 `200`이다. 서른 번을 틀려도 서버는 한 번도 "그만"이라고 하지 않았다. 사람이 손으로 하면 서른 번이 한계지만 프로그램은 같은 일을 훨씬 빠르게 반복한다.

### 2-3. 서버 로그에 무엇이 남았나

서버를 켠 터미널을 본다. 서버가 남긴 기록이다.

```text
POST /api/login → 401
POST /api/login → 401
...
POST /api/login → 200
```

31줄이 이런 모양이다. 메서드와 경로와 결과 코드만 있다. 이 로그로는 이런 것을 알 수 없다.

- 누구의 계정을 노린 것인가. 앨리스인지 밥인지 구분이 안 된다.
- 어디서 왔는가. 출발지 주소가 없다.
- 언제 일어났는가. 시각이 없다.
- 한 사람이 서른 번 틀린 것인가, 서른 명이 한 번씩 틀린 것인가.

2-1의 큰 메시지는 로그에 `WebSocket 연결 user=1 ...` 한 줄과 로그인 줄뿐이고 메시지 자체의 기록은 없다. 100만 글자가 지나갔다는 사실이 로그에 안 남는다.

### 2-4. 판정한다

[참고 자료 4](04-login.html)의 세 가지 질문으로 판정한다.

1. 정상 형식의 요청이 한도 없이 처리됐는가? → **그렇다.** 100만 글자 메시지와 서른 번의 실패가 모두 처리됐다.
2. 서버가 막거나 연결을 끊었는가? → **아니다.** 모두 처리하고 연결을 유지했다.
3. 나중에 되짚을 기록이 있는가? → **없다.** 누가 언제 시도했는지 알 수 없다.

세 번째가 중요하다. 한도가 없어도 문제인데 기록까지 없으면 공격이 지나간 뒤에도 알 길이 없다.

## 3. 막기

서버 개발자 자리에 앉는다. 직접 고쳐서 `local/server.js`에 넣고 서버를 껐다 켠 뒤 2번의 요청들을 다시 실행해 본다. 서버를 켜면 로그인이 사라지므로 로그인 줄이 있는 상자부터 실행한다. 시작하기 전에 서버를 한 번 껐다 켠다(`Ctrl+C` 뒤 `node server.js`). 앞 주의 수정은 `server.js`에 그대로 둔다.

### 3-1. 메시지 크기 제한을 둔다

할 일: `wss.maxPayload`에 메시지 한 개가 가질 수 있는 최대 크기(바이트)를 넣는다. 이 값을 넘는 메시지가 오면 서버는 처리하지 않고 연결을 닫는다. 종료 코드는 1009다(Message Too Big).

아래 한 줄은 지금 `server.js`에 없다. 제한이 없다는 뜻으로 적어 본 줄이다. 새로 넣는 코드이므로 `Ctrl+F`로 찾을 필요 없이 `start();` 줄 바로 위에 넣는다.

```js
wss.maxPayload = undefined;   // 아직 제한이 없다
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 숫자 하나면 된다</summary>

`wss.maxPayload = 숫자;`를 적는다. 단위는 바이트다. 핸들러 안에서 길이를 검사하지 않는다. 메시지가 핸들러에 닿기 전에 서버가 거른다. 아주 큰 메시지는 받는 것 자체가 비용이다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 얼마로 정하나</summary>

정상 사용에서 필요한 최대 크기보다 조금 넉넉하게 정한다. 이 서버의 채팅은 100자 이하이고 JSON 포장을 합쳐도 몇백 바이트다. OWASP가 예로 든 64KB("보통 64KB 이하")는 상한의 예일 뿐이고 이 서버에는 더 작은 값이 어울린다. 판정은 20KB 메시지를 보내므로 그보다 작아야 한다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
wss.maxPayload = 4096;   // 이 크기(바이트)를 넘는 메시지는 처리하지 않고 연결을 닫는다 (close 1009)
```
{: .server}

`undefined`를 적은 줄을 만들었다면 그 줄은 지우고 이 줄로 바꾼다. 두 줄이 다 있으면 나중 줄이 이긴다.

- 4096바이트는 이 실습의 채팅과 포인트 요청에 충분하다. 값은 서비스가 받는 정상 메시지의 가장 큰 크기를 보고 정한다.
- 서버가 메시지를 해석하기 전에 크기만 보고 닫는다. 그래서 큰 메시지를 `JSON.parse`로 읽다가 메모리를 쓰는 일이 없다.
- 실제 `ws` 라이브러리(Node.js)에도 `maxPayload` 옵션이 있고 목적도 같다.

</details>

### 3-2. 로그인 실패 횟수를 제한하고 기록한다 (판정 없음)

이 항목은 자동 판정이 없다. 2-2를 다시 실행해서 직접 확인한다.

할 일: 같은 계정으로 1분 안에 5번 틀리면 6번째부터는 비밀번호를 보지도 않고 429로 답한다. 실패와 제한이 걸린 일은 `log()`로 남긴다. 5번과 1분은 연습용 값이다. OWASP는 수치를 정해 주지 않는다.

실패 횟수를 세는 표는 로그인 라우트 바로 위에 함께 둔다. 아래는 2주차를 마친 `server.js`의 로그인 라우트다.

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

<details class="hint" markdown="1">
<summary>힌트 1 — 횟수를 어디에 세나</summary>

`Map`을 라우트 밖에 만든다. 키는 사용자 이름이고 값은 `{ count, first }`(실패 횟수와 첫 실패 시각)다. 첫 실패로부터 1분이 지났으면 새로 시작한다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 어디서 막나</summary>

사용자를 찾기 전에 횟수부터 본다. 제한에 걸렸으면 비밀번호가 맞는지는 따지지 않는다. 그렇지 않으면 막은 뒤에도 공격자가 비밀번호를 계속 시험할 수 있다.

</details>

<details class="hint" markdown="1">
<summary>힌트 3 — 로그에 무엇을 쓰나</summary>

사용자 이름과 횟수만 쓴다. 비밀번호는 쓰지 않는다. 사용자 이름에 줄바꿈이 들어 있어도 로그 줄이 갈라지지 않도록 `JSON.stringify`로 감싸고 길이를 자른다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
const fails = new Map();      // 사용자 이름 -> { count, first }
const LIMIT = 5;              // 연습용 값
const WINDOW = 60 * 1000;     // 1분

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const key = String(username).slice(0, 40);
  const now = Date.now();

  let f = fails.get(key);
  if (!f || now - f.first > WINDOW) { f = { count: 0, first: now }; fails.set(key, f); }

  if (f.count >= LIMIT) {
    log('login_blocked ' + JSON.stringify({ user: key, count: f.count }));
    return res.status(429).json({ error: 'too_many_attempts' });
  }

  const user = await db.users.findOne({ username });
  if (!user || user.password !== password) {
    f.count++;
    log('login_fail ' + JSON.stringify({ user: key, count: f.count }));
    return res.status(401).json({ error: 'bad_credentials' });
  }
  if (user.disabled) return res.status(403).json({ error: 'account_disabled' });

  fails.delete(key);
  log('login_ok ' + JSON.stringify({ user: key }));
  const sid = sessions.create(user.id);
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'Lax' });   // 2주차의 쿠키 속성을 그대로 둔다
  res.json({ ok: true });
});
```
{: .server}

- 제한을 검사하는 줄이 사용자 조회보다 앞에 있다. 막힌 동안에는 비밀번호가 맞아도 429다.
- 로그는 이벤트 이름과 JSON이다. 시각은 보통 로그 도구가 붙여 주므로 생략했다. 실제 서비스에서는 시각과 출발지 주소도 함께 남긴다.
- 비밀번호는 로그에 쓰지 않았다. 로그에 `JSON.stringify`를 쓰면 사용자 이름에 줄바꿈이 있어도 한 줄로 남는다.
- 이 실습의 `res`에는 `Retry-After` 헤더를 넣는 방법이 없어서 생략했다. 실제 서버에서는 `Retry-After`로 기다릴 시간을 알려 줄 수 있다.
- 한계가 있다. 이 방식에서는 남이 내 계정을 일부러 틀려서 잠글 수 있다. 존재하지 않는 사용자 이름도 표에 쌓이므로 실제 서비스는 만료된 항목을 지워야 한다.

</details>

적용한 다음 2-2와 같은 요청을 이번에는 여덟 번만 보낸다.

```js
for (let i = 1; i <= 8; i++) {
  const r = await fetch('/api/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'alice', password: 'guess-' + i })
  });
  console.log(i + '번째:', r.status);
}
const ok = await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
console.log('맞는 비밀번호로:', ok.status);
```
{: .run}

1~5번째가 401, 6~8번째가 429다. 막힌 동안에는 비밀번호를 보지 않으므로 맞는 비밀번호로도 429가 나온다. 이것이 계정 잠금의 부작용이다. 이번에는 서버 터미널에 `login_fail`과 `login_blocked` 줄이 사용자 이름과 횟수와 함께 남는다.

## 4. 판정

고친 서버가 실제로 막는지 자동으로 검사한다.

**메시지 크기 제한**

<p class="lab-check" data-check="w8-maxpayload"></p>

판정은 앨리스로 연결하고 20KB 메시지를 보내서 방에 전달되지 않았는지, 서버가 살아 있는지, 연결이 1009로 닫혔는지(또는 오류 응답이 왔는지)를 본다. "아직 취약"이 나오면 이유를 읽고 3-1로 돌아간다.

- 값을 20000보다 크게 넣었다. 판정이 보내는 메시지가 그 안에 들어간다.
- `wss.maxPayload`가 아니라 다른 변수에 적었다. 이름을 확인한다.

로그인 제한(3-2)은 판정이 없다. 대신 2-2와 같은 요청을 다시 실행해서 429가 나오는지와 서버 로그에 기록이 남는지를 직접 본다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

로그인 실패 횟수를 IP 기준으로만 세면 어떤 문제가 있는가. 어떤 기준이 더 낫고 그 기준에는 어떤 부작용이 있는가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

공격자가 IP를 바꿔 가며 보내면 우회된다. 같은 IP를 쓰는 정상 사용자들도 함께 막힌다. 계정 기준으로 세는 편이 낫고 IP는 보조로 쓴다. 다만 남의 계정을 일부러 틀려서 잠글 수 있으므로 잠금이 공격 수단이 되지 않는지 따져야 한다.

</details>

로그에 남기면 안 되는 것 세 가지와, 세션을 추적해야 할 때의 방법은 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

비밀번호, 세션 ID, 접근 토큰이다. 그 밖에 암호화 키, 카드·계좌 정보, 민감한 개인정보도 남기지 않는다. 세션을 추적해야 하면 세션 ID의 해시 값을 쓴다.

</details>

로그를 열심히 남기는데도 OWASP Top 10 2025의 A09 "Security Logging & Alerting Failures"에 걸릴 수 있다. 어떤 경우인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

로그가 있어도 아무도 보지 않거나, 알림 기준과 대응 절차가 없거나, 로그가 서버 안에만 있거나, 로그에 민감한 정보가 들어 있는 경우다. 2025판 이름에서 Monitoring이 Alerting으로 바뀐 것은 남기는 데서 끝나지 말고 알아채게 하라는 뜻이다.

</details>

### 내 프로젝트에 가져가기

내가 만든 서비스 하나를 정해 아래를 해 본다. 로컬이나 테스트 환경에서만 한다.

- [ ] 요청 본문, 업로드, WebSocket 메시지의 최대 크기가 정해져 있는지 봤다.
- [ ] 로그인, 비밀번호 재설정, 일회용 코드 확인에 횟수 제한이 있는지 봤다.
- [ ] 제한의 기준이 IP인지 계정인지 사용자인지 적었다.
- [ ] 로그인 실패 한 건이 로그에 어떻게 남는지 보고 비밀번호나 토큰이 들어 있지 않은지 확인했다.
- [ ] 로그인 실패가 갑자기 늘어났을 때 누구에게 알림이 가는지 적었다. 없으면 없다고 적었다.

### 더 읽을 곳

- RFC 6585, Additional HTTP Status Codes (429) — <https://www.rfc-editor.org/rfc/rfc6585.txt>
- OWASP API Security Top 10 2023, API4 Unrestricted Resource Consumption — <https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption>
- OWASP WebSocket Security Cheat Sheet — <https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html>
- OWASP Authentication Cheat Sheet — <https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html>
- OWASP Logging Cheat Sheet — <https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html>
- OWASP Top 10:2025, A09 Security Logging & Alerting Failures — <https://top10.owasp.org/2025/A09_2025-Security_Logging_and_Alerting_Failures>

### 다음 주

9주차는 XSS다. 이번 주까지는 서버가 받는 입력의 양을 다뤘고 다음 주부터는 서버가 내보내는 내용이 브라우저에서 어떻게 해석되는지를 다룬다.
