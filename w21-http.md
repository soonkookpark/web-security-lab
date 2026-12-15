---
layout: default
title: HTTP를 손으로
order: 21
group: course
summary: 브라우저 없이 요청을 한 글자씩 써서 보낸다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: HTTP 요청은 그냥 글자다. 웹 1주차에서 "브라우저 화면과 서버가 받는 요청은 별개"라고 했다. 이번 주에는 브라우저 없이 그 글자를 직접 써서 보낸다. 요청을 만드는 데 브라우저가 필요 없다는 것이 손에 잡힌다.

**따라 하기**: 먼저 터미널 하나에서 13주차에 WSL 안에 받아 둔 `local` 서버를 켠다. 이 창은 닫지 않고 둔다. 아래 명령은 다른 터미널에서 친다.

```bash
cd ~/lab/web-security-lab/local
node server.js
```

`Ctrl+C`로 끈다. Windows에서 켠 서버는 꺼 둔다(같은 3000번 포트).

먼저 `curl`이 실제로 보내는 글자를 본다.

```bash
curl -v http://localhost:3000/api/me
```

`>`로 시작하는 줄이 보낸 요청, `<`로 시작하는 줄이 받은 응답이다. 이제 같은 것을 손으로 쓴다.

```bash
printf 'GET /api/me HTTP/1.1\r\nHost: localhost:3000\r\nConnection: close\r\n\r\n' | nc localhost 3000
```

`401`이 온다. 로그인하고 쿠키를 받아 다시 보낸다.

```bash
curl -i -c jar.txt -H 'content-type: application/json' \
  -d '{"username":"alice","password":"alice-pass"}' http://localhost:3000/api/login
cat jar.txt                                   # 받은 쿠키
curl -b jar.txt http://localhost:3000/api/me   # 쿠키를 붙여 다시
```

쿠키 값을 복사해 손으로 쓴 요청에 넣는다.

```bash
printf 'GET /api/me HTTP/1.1\r\nHost: localhost:3000\r\nCookie: sid=여기에_값\r\nConnection: close\r\n\r\n' | nc localhost 3000
```

앨리스의 정보가 온다. 서버는 이 요청이 브라우저에서 왔는지 `printf`에서 왔는지 모른다.

## 해 볼 것

- 요청에서 `Host` 줄을 빼고 보낸다. 무엇이 오는가?
- 끝의 빈 줄(`\r\n\r\n`)을 하나만(`\r\n`) 보낸다. 서버가 어떻게 하는가? 왜 그런가? 헤더가 끝났다는 신호가 없으니 서버는 기다리고, `nc`도 멈춘 것처럼 보인다. `Ctrl+C`로 나온다.
- 웹 4주차의 주문 조회(`/api/orders/1002`)를 `curl`로 다시 한다. 브라우저 실습과 결과가 같은가?

<details class="answer" markdown="1">
<summary>해설</summary>

- `Host` 줄 빼기: HTTP/1.1은 `Host` 줄이 꼭 있어야 한다. 이 실습 서버(Node)는 `400 Bad Request`(잘못된 요청)로 답한다. 한 서버가 여러 사이트를 맡을 때 어느 사이트로 온 요청인지 알려 주는 줄이라서 필수다.
- 빈 줄을 하나만 보내기: 헤더 끝은 빈 줄로 알린다. 빈 줄이 없으면 서버는 "헤더가 더 올 수 있다"고 보고 기다린다. 그래서 응답이 오지 않고 멈춘 것처럼 보인다. `Ctrl+C`로 나오면 된다. 요청은 글자의 모양이 정확히 맞아야 한다는 것을 보여 준다.
- `/api/orders/1002`: 앨리스로 로그인한 쿠키를 붙여 `curl -b jar.txt http://localhost:3000/api/orders/1002`를 보낸다. 서버가 소유자를 확인하는 판이면 `404`가 오고, 원본 취약 서버면 남의 주문이 그대로 온다. 브라우저 실습과 결과가 같아야 한다. 같다면 취약점이 브라우저가 아니라 서버 코드에 있다는 증거다.

</details>

## 확인 질문

요청의 세 부분(시작 줄, 헤더, 본문)을 손으로 쓴 요청에서 가리킨다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`GET /api/me HTTP/1.1`이 시작 줄이다. 방식(GET), 주소(경로), 버전이 들어 있다. 그 아래 `Host: ...`, `Cookie: ...`, `Connection: close`처럼 `이름: 값` 모양의 줄들이 헤더다. 헤더 뒤 빈 줄 다음에 오는 것이 본문이다. `GET` 요청은 보통 본문이 없고, 로그인 `-d '{...}'`의 JSON이 본문의 예다.

</details>

헤더와 본문은 무엇으로 구분하는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

빈 줄 하나(`\r\n\r\n`)로 구분한다. 헤더의 마지막 줄 끝(`\r\n`)에 빈 줄(`\r\n`)이 더해진 모양이다. 서버는 이 빈 줄을 보고 "헤더가 끝났다"고 판단한다.

</details>

"프론트에서 버튼을 숨겼으니 안전하다"가 틀린 이유를 이번 주에 한 일로 설명한다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

이번 주에 브라우저 없이 `printf`와 `curl`만으로 요청을 만들어 서버가 응답하는 것을 봤다. 서버는 요청이 브라우저에서 왔는지 직접 쓴 글자인지 구별하지 못한다. 그러니 화면에서 버튼을 숨겨도 요청을 직접 보내는 사람에게는 소용이 없다. 허용 여부는 반드시 서버가 매번 확인해야 한다.

</details>
