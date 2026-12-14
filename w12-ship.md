---
layout: default
title: 배포 전에 닫는 문 — 설정, 비밀, 점검표
order: 12
group: course
summary: 응답 헤더, 비밀 값, 의존성, 에러 메시지를 배포 전에 점검하고 1~11주를 내 프로젝트의 총점검표로 묶는다.
---

이번 주가 끝나면 다음 네 가지를 할 수 있다.

- 응답 헤더에서 무엇이 빠졌는지 읽고 각 헤더가 막는 것을 한 줄로 설명한다.
- 에러 응답에서 내부 정보를 빼도록 서버 코드를 고친다.
- 비밀 값이 새어 나갔을 때의 순서를 말한다.
- 1~11주에 배운 것을 내 프로젝트의 배포 전 점검표로 정리한다.

이번 주도 자동 판정이 없다. 보안 헤더와 배포 설정은 이 실습 서버에서 판정할 수 없기 때문이다. 대신 응답 헤더를 직접 읽어 보고, 서버 코드로 고칠 수 있는 것은 직접 고치고, 나머지는 읽기 전용 예시 코드로 본다.

<p class="lab-reset"></p>

## 1. 배우기

### 코드를 고친 뒤에도 남는 일

지난 11주 동안은 코드의 구멍을 막았다. 배포 직전에는 코드 밖의 일이 남는다. 브라우저에게 사이트를 어떻게 다루라고 알릴지, 비밀 값을 어디에 둘지, 오류가 났을 때 무엇을 보여 줄지다. OWASP Top 10 2025에서 보안 설정 오류(Security Misconfiguration)가 2021년 5위에서 **2위(A02:2025)** 로 올라갔다. 코드가 맞아도 설정이 틀리면 뚫린다.

### HTTPS와 HSTS

**HTTPS**는 브라우저와 서버 사이의 통신을 암호화한다. **HSTS**(HTTP Strict Transport Security)는 브라우저에게 "이 호스트에는 앞으로 HTTPS로만 접속하라"고 기억시키는 응답 헤더다.

```text
Strict-Transport-Security: max-age=63072000; includeSubDomains; preload
```

OWASP가 권장하는 값이다. 쓰기 전에 아래 네 가지를 알아 둔다.

- HTTP로 보낸 HSTS 헤더는 브라우저가 무시한다. HTTP 요청은 301로 HTTPS로 넘기고 그 응답에는 HSTS를 넣지 않는다.
- 브라우저가 이 헤더를 한 번 받기 전인 **첫 방문**에는 효과가 없다. preload 목록이 이 틈을 보완한다.
- `preload`는 `max-age`가 최소 1년(`31536000`)이고 `includeSubDomains`가 있어야 한다.
- `max-age=0`을 HTTPS로 보내면 해제된다.

처음에는 짧은 `max-age`로 시작해서 문제가 없으면 늘린다. `includeSubDomains`는 모든 서브도메인이 HTTPS인지 확인한 뒤에 붙인다.

### 보안 응답 헤더

보안 헤더는 코드의 취약점을 고쳐 주지 않는다. 브라우저가 피해를 줄이도록 돕는 설정이다. OWASP HTTP Headers Cheat Sheet의 권장값 중 이 과정에서 만난 것만 정리한다.

| 헤더 | 권장값 | 막는 것 |
|---|---|---|
| `Content-Security-Policy` | 9주차의 strict CSP | 주입된 스크립트의 실행 (2차 방어) |
| `X-Content-Type-Options` | `nosniff` | 브라우저가 내용을 보고 타입을 멋대로 추측하는 것 |
| `X-Frame-Options` | `DENY` | 다른 사이트가 내 화면을 프레임에 넣는 클릭재킹 |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | 다른 사이트로 가는 요청에 주소가 과하게 실리는 것 |
| `Permissions-Policy` | 안 쓰는 기능을 끈다 (예: `geolocation=(), camera=(), microphone=()`) | 불필요한 브라우저 기능 |
| `Content-Type` | `text/html; charset=UTF-8` | 문자 집합 추측 |

- 클릭재킹 방어는 CSP의 `frame-ancestors`가 현재 방식이다. `X-Frame-Options`는 이전 방식이라 CSP를 지원하는 브라우저에서는 CSP가 대신한다. 둘 다 두는 방법이 흔하다.
- `Server`와 `X-Powered-By` 헤더는 제거하거나 정보가 없는 값으로 바꾼다. 서버 종류와 버전은 공격자에게 정보가 된다.
- 민감한 응답에는 `Cache-Control: no-store`, 사용자별 응답에는 `private`를 쓴다.

> `X-XSS-Protection`은 설정하지 말거나 `0`으로 끈다. 예전에 권장하던 `1; mode=block`은 오히려 새로운 취약점을 만들 수 있어서 이제 OWASP가 권하지 않는다.
{: .warn}

`Expect-CT`와 `Public-Key-Pins`는 쓰지 않는다. 후자는 2018년에 Chromium에서 제거됐다.

### 비밀 값 관리

비밀(secret)은 API 키, DB 비밀번호, 서명 키처럼 알면 권한이 생기는 값이다. 다룰 때는 다음 원칙을 지킨다.

- 코드, 프론트엔드 번들, git 기록에 넣지 않는다.
- 비밀 관리 서비스나 배포 플랫폼의 secret 저장소에 두고 거기서 주입한다.
- 프론트엔드 번들에 포함되는 환경 변수는 누구나 볼 수 있다. Vite는 `VITE_` 접두사가 붙은 변수를 번들 후에도 클라이언트 소스 코드에 노출한다. 그런 변수에는 API 키를 넣지 말고 비밀 키가 필요한 호출은 백엔드를 거치게 한다.
- OWASP Secrets Management Cheat Sheet는 환경 변수를 "다른 방법이 불가능하지 않다면 권장하지 않는다"고 한다. 프로세스 목록, 로그, 덤프로 샐 수 있기 때문이다.
- 저장소에는 `.env*`를 `.gitignore`에 넣고 `.env.example`에는 이름만 적는다. pre-commit 단계의 비밀 탐지 도구와 push protection을 쓴다.

**노출됐을 때의 순서**는 이렇다.

1. 폐기(Revoke): 그 키를 쓸 수 없게 한다.
2. 교체(Rotate): 새 키를 발급해 적용한다.
3. 삭제(Delete): 코드, 로그, 시스템에서 지운다.
4. 기록(Log): 무슨 일이 있었는지 남긴다.

> 키를 커밋했다면 기록에서 지우기 전에 가장 먼저 그 키를 폐기하고 교체한다. 기록을 다시 쓰더라도 이미 받아 간 clone과 fork에는 남는다.
{: .key}

암호화해서 git에 올린 비밀도 오래 남는 것으로 보고 교체한다.

### 의존성 점검

의존성은 내 코드가 아니어도 내 서비스의 일부다. OWASP Top 10 2025는 **소프트웨어 공급망 실패(A03:2025)** 를 새 항목으로 올렸다. 한 줄이면 가장 쉽게 시작할 수 있다.

```bash
npm audit
```

알려진 취약점이 있는 패키지를 목록으로 보여 준다. 배포 전에 한 번, 그리고 정기적으로 돌린다. 나온 항목을 전부 당장 고쳐야 하는 것은 아니다. 내 코드가 그 기능을 실제로 쓰는지 읽고 우선순위를 정한다.

### 에러 메시지에 내부 정보를 싣지 않는다

처리하지 않은 오류를 그냥 두면 정찰하는 쪽이 덕을 본다. DB 주소, 계정 이름, 파일 경로, 쿼리 문장이 오류 메시지에 담겨 나가면 어디를 노릴지 알려 주는 셈이다. OWASP Error Handling Cheat Sheet는 두 가지 원칙을 든다.

- 전역 오류 처리기를 둔다.
- 오류의 상세 내용은 **서버 쪽에 로그로 남기고 사용자에게는 돌려주지 않는다.**

사용자에게는 일반 메시지(`internal_error` 정도)만 준다. 운영 환경에서는 디버그 모드를 끄고 5xx 응답은 모니터링한다. 오류를 허술하게 다루는 것도 OWASP Top 10 2025에 새 항목(A10:2025 예외 상황 처리 미흡)으로 들어갔다.

### 배포 환경에서 달라지는 것

로컬에서 통과한 실습이 배포에서 깨질 때가 있다. 서버 프로세스가 여러 개가 되고 메모리에 둔 상태는 인스턴스마다 다르고 사라진다. 그래서 세션, 로그인 실패 횟수, 일회용 토큰, 요청 한도 카운터는 공유 저장소(DB, Redis)에 둔다. 12-Factor 문서는 프로세스가 stateless여야 하고 유지할 데이터는 backing service에 두라고 하며 sticky session에 의존하지 말라고 한다. 환경별 세부 내용은 [참고 자료 9](09-deploy.html)에 정리돼 있으니 여기서는 반복하지 않는다. 배포 전에는 그 문서의 점검 목록도 같이 본다.

### 취약점을 발견했거나 제보받았을 때

**내가 발견했을 때.** 남의 사이트면 시험을 멈추고 더 파지 않는다. 허가받은 대상이 아니라면 이미 선을 넘었을 수 있다(5번에서 다룬다). 허가받은 범위 안에서 찾았다면 HackerOne 문서가 정리한 구성대로 보고서를 쓴다.

- 제목: 취약점 종류, 위치, 영향이 드러나게 쓴다. "XSS in web app" 같은 모호한 제목은 피한다.
- 번호를 매긴 재현 절차: 받는 사람이 그대로 따라 해서 재현할 수 있어야 한다.
- 기대한 동작과 실제 동작.
- 영향.
- 증거: 스크린샷, 영상, 코드.
- 수정 권고(선택).

제출 전에는 이미 보고된 것인지와 범위를 따져 본다. 심각도는 관례대로 CVSS로 표기한다. CVSS 4.0의 등급 구간은 None 0.0, Low 0.1~3.9, Medium 4.0~6.9, High 7.0~8.9, Critical 9.0~10.0이다. CVSS 점수는 취약점 자체의 심각도를 나타낸다. 규제, 고객 영향, 금전 손실 같은 내 조직의 위험 전체는 따로 판단한다.

**내 서비스에 제보가 왔을 때.**

1. 받았음을 알리고 재현을 시도한다.
2. 재현되면 심각도를 정하고 고친다.
3. 고친 뒤 **같은 절차로 재현되지 않는지** 다시 시험해 기록한다.
4. 노출된 비밀이 있다면 위의 폐기, 교체, 삭제, 기록 순서를 따른다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| `X-XSS-Protection: 1; mode=block`을 넣어야 한다 | OWASP 권장은 `0`이거나 설정하지 않는 것이다 |
| HSTS만 넣으면 첫 접속부터 안전하다 | 첫 방문 전에는 효과가 없고 HTTP로 보낸 HSTS 헤더는 무시된다 |
| 보안 헤더를 다 넣었으니 코드는 안전하다 | 헤더는 피해를 줄이는 2차 방어다. 코드의 구멍을 고쳐 주지 않는다 |
| `.env`에 넣었으니 안전하다 | git에 한 번 올라가면 기록에 남는다. 번들에 들어가는 변수는 누구나 본다 |
| 파일을 지우면 유출이 해결된다 | 기록, clone, fork에 남는다. 해결은 폐기와 교체다 |
| CVSS 점수가 곧 우리 서비스의 위험도다 | 취약점 자체의 심각도일 뿐이다. 사업 영향은 따로 본다 |
| 메모리로 만든 요청 한도가 로컬에서 잘 됐으니 된다 | 인스턴스가 여럿이거나 서버리스면 인스턴스마다 따로 세고 재시작하면 사라진다 |

## 2. 해 보기

내 PC 서버는 진짜 HTTP 서버라서 응답 헤더를 그대로 볼 수 있다. 이 서버의 응답에 보안 헤더가 얼마나 빠져 있는지 본다. 헤더를 추가하는 코드는 3번에서 읽기 전용 예시로 보고 무엇이 빠졌는지는 읽기만 한다. ("이 페이지 안" 모드의 가짜 서버는 헤더를 `content-type`과 `set-cookie` 두 개만 만들어서 아래 결과가 조금 다르다.)

### 2-1. 응답 헤더를 읽는다

```js
const login = await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
console.log('로그인:', login.status);

const r = await fetch('/api/me');
const names = [
  'content-type',
  'strict-transport-security',
  'content-security-policy',
  'x-content-type-options',
  'x-frame-options',
  'referrer-policy',
  'cache-control',
  'server',
  'x-powered-by'
];
for (const n of names) console.log(n.padEnd(26), r.headers.get(n));
```
{: .run}

```text
로그인: 200
content-type               application/json; charset=utf-8
strict-transport-security  null
content-security-policy    null
x-content-type-options     null
x-frame-options            null
referrer-policy            null
cache-control              null
server                     null
x-powered-by               Express
```

`null`은 그 헤더가 응답에 없다는 뜻이다. 읽는 순서는 이렇다.

1. 세션 쿠키의 속성은 코드로 읽을 수 없다(진짜 브라우저는 `set-cookie`를 숨긴다). 개발자 도구의 **Application** 탭 > Cookies > `http://localhost:3000`에서 `sid` 줄의 `HttpOnly`, `Secure`, `SameSite` 칸을 본다. 2주차의 수정을 해 뒀다면 `HttpOnly`에 표시가 있고 `SameSite`는 `Lax`다. `Secure`는 비어 있다. 이 서버는 HTTP라서 붙이지 않았다. 실제 서비스는 HTTPS이므로 셋 다 있어야 한다.
2. `content-type`은 있다. 이것은 있어야 한다.
3. HSTS, CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control`은 모두 없다. 실제 서비스라면 위 표의 권장값을 이 자리에 채운다.
4. `Server`는 없어서 합격이다. 그런데 `X-Powered-By: Express`가 있다. 서버가 어떤 프레임워크인지 알려 주는 헤더라서 정찰하는 쪽에 도움이 된다. 불합격이고 3-3에서 끈다. ("이 페이지 안" 모드에서는 둘 다 `null`이다.)

### 2-2. 일부러 새는 라우트를 심는다

에러 응답을 시험할 준비부터 한다. 흔한 실수를 흉내 낸 라우트를 서버에 추가한다. DB 연결이 실패했는데 그 오류 메시지를 그대로 응답에 담는다.

```js
app.get('/api/report', async (req, res) => {
  try {
    // 운영 DB에 연결하지 못하는 상황을 흉내 낸다
    throw new Error('connect ECONNREFUSED 10.0.3.12:5432 (user=app_rw, db=shop_prod)');
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
```
{: .server}

### 2-3. 에러 응답을 읽는다

```js
const r = await fetch('/api/report');
console.log(r.status, await r.json());
```
{: .run}

`500`과 함께 `error` 값에 DB 주소(`10.0.3.12:5432`), 계정 이름(`app_rw`), DB 이름(`shop_prod`)이 그대로 나온다. 서비스 이용자가 알 필요는 없는 정보지만 정찰하는 쪽은 내부 구조를 알려 주는 이런 정보를 가장 좋아한다.

참고로 이 서버는 핸들러가 잡지 못하고 던진 오류에는 `{ error: 'internal_error' }`만 돌려주고 상세는 서버 터미널에 남긴다. 위의 라우트는 `catch`로 잡은 메시지를 직접 응답에 실었기 때문에 샌다. 잡아서 직접 쓰는 코드에서 문제가 생긴다.

### 2-4. 무엇이 빠졌는지 적는다

위의 2-1과 2-3 결과를 보고 내 서비스에 옮긴다면 빠진 것을 표로 적는다.

| 항목 | 지금 | 해야 할 일 |
|---|---|---|
| 세션 쿠키 속성 | Application 탭에서 확인 (실습 서버는 `Secure` 없음) | `HttpOnly`, `Secure`, `SameSite` |
| HSTS | 없음 | 짧은 `max-age`로 시작 |
| CSP | 없음 | Report-Only로 먼저 |
| `X-Content-Type-Options` | 없음 | `nosniff` |
| 클릭재킹 방어 | 없음 | `frame-ancestors` 또는 `X-Frame-Options` |
| `X-Powered-By` | `Express` | 끄기 |
| 에러 응답 | 내부 정보 노출 | 상세는 로그, 응답은 일반 메시지 |

### 2-5. 1~11주 총점검표

1주차부터 지금까지 배운 것을 내 프로젝트에 적용하는 표다. 로컬이나 테스트 환경에서 하나씩 체크한다.

| 주 | 점검할 것 |
|---|---|
| [0주 시작하기](w00-setup.html) | 시험은 내 것이나 허락받은 대상에서만 한다. 시험 환경은 운영 DB와 분리돼 있다. |
| [1주 신뢰 경계](w01-trust-boundary.html) | 클라이언트가 보내는 값은 전부 주장으로 본다. 서버가 받는 요청의 모든 입력 위치(본문, 쿼리, 헤더, 쿠키)를 목록으로 만들었다. |
| [2주 세션](w02-session.html) | 로그아웃하면 서버의 세션도 없어진다. 세션 쿠키에 `HttpOnly`, `Secure`, `SameSite`가 있다. |
| [3주 인증](w03-authentication.html) | 로그인이 필요한 API는 요청마다 로그인 여부를 서버가 확인한다. 관리자 API는 관리자인지 확인한다. |
| [4주 인가](w04-authorization.html) | ID가 들어가는 API마다 서버가 소유자를 대조한다. 역할은 요청 본문에서 받지 않고 서버에 저장된 값으로 판단한다. |
| [5주 입력](w05-input.html) | 가격과 합계는 서버가 계산한다. 요청 본문을 통째로 저장하지 않고 받을 필드를 정한다. 길이와 범위를 서버에서 검사한다. |
| [6주 WebSocket](w06-websocket.html) | 메시지마다 로그인, 방 권한, 보낸 사람을 서버가 확인한다. 깨진 JSON이 서버를 멈추지 못한다. 연결의 Origin은 허용 목록과 맞춰 본다. |
| [7주 상태](w07-state.html) | 로그아웃하면 열려 있던 연결도 닫힌다. 같은 요청이 동시에 두 번 와도 한 번만 처리한다. DB의 유일 제약이 있다. |
| [8주 남용](w08-abuse.html) | 로그인 시도처럼 반복되는 요청에 횟수 제한이 있다. 거부한 기록이 로그에 남는다. 한도는 공유 저장소에 둔다. |
| [9주 XSS](w09-xss.html) | 사용자 값은 `textContent`나 맥락에 맞는 인코딩으로 출력한다. `innerHTML`을 쓰는 곳을 검색해 목록으로 만들었다. CSP를 Report-Only로 시험했다. |
| [10주 CSRF](w10-csrf.html) | 상태를 바꾸는 요청은 GET이 아니다. 프레임워크의 CSRF 보호를 켰거나 토큰을 검증한다. |
| [11주 SQL 인젝션](w11-sqli.html) | 쿼리는 모두 매개변수화돼 있고 정렬 같은 구조 요소는 허용 목록을 쓴다. DB 계정은 최소 권한이다. |
| 12주 (이번 주) | 보안 헤더, 비밀 값, `npm audit`, 에러 응답, 배포 환경의 공유 상태를 점검했다. |

## 3. 막기

2-3에서 본 새는 에러 응답을 고친다. 서버 코드를 고쳐서 `local/server.js`에 넣고 서버를 껐다 켠 뒤 2-3의 요청을 다시 실행한다.

### 3-1. 에러 응답에서 내부 정보를 뺀다

할 일: `catch`에서 오류 메시지를 응답에 싣지 않는다. 상세는 서버 로그에 남기고 사용자에게는 `internal_error`만 준다.

```js
app.get('/api/report', async (req, res) => {
  try {
    // 운영 DB에 연결하지 못하는 상황을 흉내 낸다
    throw new Error('connect ECONNREFUSED 10.0.3.12:5432 (user=app_rw, db=shop_prod)');
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});
```
{: .server}

<details class="hint" markdown="1">
<summary>힌트 1 — 어디를 바꾸나</summary>

`res.status(500).json(...)`의 `{ error: e.message }`다. 응답에는 `e.message`가 들어가면 안 된다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 상세는 어디로 가나</summary>

서버 코드에서 쓸 수 있는 `log(...)`로 서버 로그에 남긴다. 운영 환경이라면 로그 시스템으로 보낸다. 어느 요청에서 난 오류인지 알 수 있게 메서드와 경로를 함께 적는다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```js
app.get('/api/report', async (req, res) => {
  try {
    // 운영 DB에 연결하지 못하는 상황을 흉내 낸다
    throw new Error('connect ECONNREFUSED 10.0.3.12:5432 (user=app_rw, db=shop_prod)');
  } catch (e) {
    // 상세는 서버 로그에만 남긴다
    log('[오류] GET /api/report: ' + e.message);
    res.status(500).json({ error: 'internal_error' });
  }
});
```
{: .server}

- 사용자에게는 `internal_error`만 간다. 상세는 로그에 있어서 개발자는 원인을 추적할 수 있다.
- 응답과 로그는 독자가 다르니 같은 내용을 두면 안 된다.
- 실제 서비스에서는 요청 ID를 응답과 로그에 함께 넣어 두면 사용자가 "이 번호로 문의했다"고 알려 줄 때 로그를 바로 찾을 수 있다.

</details>

### 3-2. 고쳐졌는지 다시 요청한다

```js
const r = await fetch('/api/report');
console.log(r.status, await r.json());
```
{: .run}

`500`과 `{ "error": "internal_error" }`만 나온다. DB 주소, 계정, DB 이름은 응답에 없다.

### 3-3. 헤더는 설정에서 한다

보안 헤더는 서버 코드의 라우트마다 넣지 않고 프레임워크 미들웨어나 CDN, 프록시에서 한꺼번에 설정한다. 아래는 Express에서 helmet 미들웨어를 쓰는 **읽기 전용 예시**다. helmet은 이 실습 서버에 설치돼 있지 않으니 구조만 읽는다.

그중 `app.disable('x-powered-by')` 한 줄은 내 PC 서버에서 직접 해 볼 수 있다. `local/server.js`의 `start();` 줄 바로 위에 넣고 저장한 뒤 서버를 껐다 켠다. 2-1의 요청을 다시 실행하면 `x-powered-by`가 `null`이 된다. ("이 페이지 안" 모드에서는 이 줄이 동작하지 않는다.)

```javascript
// 읽기 전용 예시: Express + helmet (실습 서버에서는 돌리지 않는다)
import express from 'express';
import helmet from 'helmet';

const app = express();
app.disable('x-powered-by');   // 서버 종류를 알리는 헤더를 끈다
app.use(helmet());             // 기본 보안 헤더를 일괄 추가한다

// 전역 오류 처리기: 상세는 로그, 응답은 일반 메시지
app.use((err, req, res, next) => {
  console.error(req.method, req.path, err);
  res.status(500).json({ error: 'internal_error' });
});
```

- helmet이 어떤 헤더를 어떤 값으로 넣는지는 버전마다 다를 수 있다. 적용한 뒤에는 `curl -I`로 응답 헤더를 직접 보고 위 1번 표와 비교해 빠진 것을 채운다.
- CSP는 도입 전에 인라인 이벤트 핸들러와 `eval()`을 정리해야 한다. Report-Only로 먼저 배포해서 위반을 모으고 고친 뒤 강제로 전환한다(9주차).
- HSTS는 짧은 `max-age`로 시작해서 늘린다.
- 쿠키 속성은 쿠키를 발급하는 코드에서 지정한다. 세션 쿠키에 `HttpOnly; Secure; SameSite`를 명시한다.

### 3-4. 저장소에 비밀이 들어가지 않게 한다

```bash
# .gitignore 에 환경 파일을 넣는다
.env*
!.env.example

# 의존성 취약점을 점검한다
npm audit
```

`.env.example`에는 변수 이름만 적고 값은 비워 둔다.

## 4. 판정

이번 주는 자동 판정이 없으니 아래에 스스로 답한다.

- [ ] 2-1의 표에서 `null`인 헤더마다 "이 헤더가 무엇을 막는가"를 한 줄로 말할 수 있다.
- [ ] 에러 응답에 DB 주소나 경로 같은 내부 정보가 나가지 않는다. 상세는 로그에만 있다.
- [ ] 저장소와 프론트엔드 번들에 API 키, DB 비밀번호가 없다.
- [ ] 비밀이 노출됐을 때의 순서(폐기, 교체, 삭제, 기록)를 말할 수 있다.
- [ ] `npm audit`을 돌려 나온 항목을 확인했다.
- [ ] 세션, 요청 한도, 일회용 토큰이 한 인스턴스의 메모리에만 있지 않다.
- [ ] 2-5의 총점검표에서 체크하지 못한 줄을 목록으로 만들었다.

## 5. 돌아보기

### 떠올려 쓰기

5문항이다. 위로 올라가서 찾아보지 말고 먼저 적은 다음 모범 답과 비교한다. 서로 다른 주의 문제가 섞여 있으니 먼저 "어떤 종류의 문제인지"부터 떠올린다.

로그인한 사용자 앨리스가 주문 번호만 바꿔 밥의 주문을 읽었다. 이것은 무슨 문제이고 서버 코드에 무엇을 넣어 고치는가. (4주)
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

인가 문제인 IDOR(객체 수준 인가 실패)이다. 주문을 꺼낸 뒤 그 주문의 `userId`가 세션의 사용자와 같은지 서버가 비교한다. 로그인 확인만으로는 "누구 것인가"를 알 수 없다. 조회 조건에 소유자를 넣으면 더 안전하다.

</details>

사용자가 입력한 댓글을 화면에 보여 주는 코드가 `innerHTML`로 넣고 있다. 문제와 고치는 방법은 무엇인가. (9주)
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

XSS다. 입력이 HTML로 해석되면 피해자의 브라우저에서 그 사이트의 코드처럼 실행될 수 있다. 기본적으로는 `textContent`로 넣어서 글자로만 취급한다. HTML을 그대로 보여 줘야 한다면 넣는 자리에서 정화(DOMPurify 등)를 거친다. CSP는 2차 방어이고 코드를 고치는 것을 대신하지 못한다.

</details>

다른 사이트가 내 로그인 쿠키가 붙은 요청을 몰래 보내게 한다. 이런 공격을 막으려면 서버는 무엇을 하는가. (10주)
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

CSRF 방어다. 첫째로 프레임워크 내장 CSRF 보호를 켠다. 없으면 상태를 바꾸는 요청 전체에 토큰을 넣어 서버가 검증한다. 상태를 바꾸는 일은 GET으로 받지 않는다. `SameSite` 쿠키와 Origin 검증은 심층 방어로 더한다.

</details>

쿼리를 `"... WHERE name = '" + name + "'"`로 만드는 코드가 왜 위험하고 어떻게 고치는가. 정렬 컬럼을 사용자가 고르는 경우는 어떻게 하는가. (11주)
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

입력이 쿼리의 구조를 바꿀 수 있어서 위험하다. 코드와 데이터를 한 문자열로 섞은 것이 원인이다. 매개변수화 쿼리로 구조를 먼저 고정하고 값은 따로 묶는다. 컬럼 이름은 묶을 수 없으니 앱에 정해 둔 고정 목록에 매핑하고 목록에 없으면 거부한다.

</details>

배포하려는데 API 키를 실수로 커밋해 푸시한 것을 알았다. 가장 먼저 할 일과 그 이유는 무엇인가. (12주)
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

그 키를 폐기하고 새 키로 교체한다. 그다음 코드와 로그에서 지우고 일을 기록한다. 기록에서 지우는 일은 그 뒤에 한다. 이미 받아 간 clone과 fork에는 남기 때문에 지우기만 해서는 해결되지 않는다.

</details>

### 내 프로젝트에 가져가기

- [ ] 2-5의 총점검표를 내 프로젝트의 저장소에 문서로 옮겼다.
- [ ] 응답 헤더를 `curl -I`로 직접 찍어 2-1과 같은 표를 만들었다. (내 서버에서만 한다.)
- [ ] 배포 환경의 비밀 값이 플랫폼의 secret 저장소에서 주입되는지 확인했다.
- [ ] 취약점 제보를 받을 연락처와 처리 순서를 정했다.

### 다음에 공부할 곳

- **PortSwigger Web Security Academy**: 공부용 취약 앱에서 랩을 풀며 배운다. SQL 인젝션, XSS, CSRF 모두 주제별 랩이 있다.
- **OWASP Cheat Sheet Series**: 이 과정의 많은 방어 방법이 여기서 나왔다. 주제별로 짧게 정리돼 있어 코드 옆에 두고 찾아보기 좋다.
- **OWASP ASVS**(Application Security Verification Standard): 웹 애플리케이션 보안 요구 사항을 항목별로 정리한 검증 기준이다. 내 프로젝트를 점검하는 체크리스트로 쓴다.

### 실습 약속 다시

이 과정의 약속은 처음부터 하나였다. **내 것이나 허락받은 대상에서만 시험한다.** 허가는 말로 받지 말고 서면으로 받는다. 범위는 대상 도메인, 기간, 금지 행위까지 적는다.

정보통신망법 제48조 제1항은 "누구든지 정당한 접근권한 없이 또는 허용된 접근권한을 넘어 정보통신망에 침입하여서는 아니 된다"고 적는다. 이 행위는 제71조 제1항 제11호에 따라 5년 이하의 징역 또는 5천만원 이하의 벌금에 처하고 같은 조 제2항에 따라 미수범도 처벌한다. 이 기준에서는 목적을 따지지 않는다. 좋은 뜻으로 알려 주려 했어도, 시도했다가 열리지 않았어도 해당할 수 있다. 내 계정으로 로그인했더라도 허용된 접근권한을 넘으면 해당할 수 있다.

> 법은 자주 개정된다. 위 내용은 법률 자문이 아니라 공부를 위한 요약이다. 국가법령정보센터에서 최신 조문을 직접 확인한다.
{: .note}

> 취약한 실습 서버를 인터넷에 배포하지 않는다. 이 과정의 실습 서버는 일부러 취약하게 만들어 둔 가짜이고 이 페이지 안에서만 돈다. 같은 코드를 공개된 서버에 올리면 그 서버가 다른 사람의 공격 대상이 된다. 실습은 내 컴퓨터 안에서 끝낸다.
{: .warn}

### 과정을 마치며

12주 동안 요청을 읽고 구멍을 직접 확인하고 서버 코드로 막는 일을 반복했다. 이제 내 프로젝트에서 같은 일을 하면 된다. 위의 총점검표를 한 줄씩 체크하면서 시작한다.

### 더 읽을 곳

- [OWASP, HTTP Security Response Headers Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)
- [MDN, Strict-Transport-Security](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security)
- [OWASP, Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
- [OWASP, Error Handling Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Error_Handling_Cheat_Sheet.html)
- [HackerOne Docs, Quality Reports](https://docs.hackerone.com/en/articles/8475116-quality-reports)
- [국가법령정보센터, 정보통신망 이용촉진 및 정보보호 등에 관한 법률 제48조](https://www.law.go.kr/법령/정보통신망이용촉진및정보보호등에관한법률/제48조)
