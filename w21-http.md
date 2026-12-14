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

**따라 하기**: 웹 과정의 `local` 서버를 켜 둔다(`node server.js`). WSL에서 Windows의 서버에 붙지 못하면 WSL 안에서 같은 폴더를 받아 켠다.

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
- 빈 줄(`\r\n\r\n`)을 하나만(`\r\n`) 보낸다. 서버가 어떻게 하는가? 왜 그런가?
- 웹 4주차의 주문 조회(`/api/orders/1002`)를 `curl`로 다시 한다. 브라우저 실습과 결과가 같은가?

## 확인 질문

- 요청의 세 부분(시작 줄, 헤더, 본문)을 손으로 쓴 요청에서 가리킨다.
- 헤더와 본문은 무엇으로 구분하는가?
- "프론트에서 버튼을 숨겼으니 안전하다"가 틀린 이유를 이번 주에 한 일로 설명한다.
