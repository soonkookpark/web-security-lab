---
layout: default
title: Vercel과 AWS로 확장하기
order: 9
group: ref
summary: 로컬 실습을 마친 뒤 테스트 배포에서 같은 실습을 반복하고 차이를 본다.
---

## 확장하는 순서

로컬 실습을 마친 뒤 프론트엔드, API, WebSocket 처리 서버, 데이터베이스가 각각 어디에 있는지 그린다.
그다음 별도 테스트 배포에 가상 계정과 데이터를 넣어 같은 실습을 반복한다.
배포 플랫폼이 제공하는 인증이나 방화벽만으로 애플리케이션의 주문 소유권 검사가 생기지는 않는다.

```text
브라우저
  ├─ 정적 파일 / 페이지  → 프론트엔드 호스팅
  ├─ HTTP API            → 함수 또는 서버
  └─ WebSocket           → 연결을 유지하는 서버 또는 게이트웨이
                             └─ 데이터베이스, 공유 저장소
```

## 로컬과 배포 환경에서 달라지는 것

| 항목 | 로컬 | 배포 환경 |
|---|---|---|
| 서버 프로세스 | 하나 | 여러 인스턴스, 수시로 교체된다 |
| 메모리에 둔 상태 | 계속 남아 있다 | 인스턴스마다 다르고 사라진다 |
| 통신 | HTTP / WS | HTTPS / WSS |
| 쿠키 | `Secure` 없이도 동작 | `Secure`, `SameSite`, 도메인 설정이 영향을 준다 |
| Origin | localhost | 실제 도메인. 허용 목록을 다시 확인한다 |
| 연결 수명 | 내가 끌 때까지 | 플랫폼의 최대 시간에 끊긴다 |

로컬에서 통과한 실습이 배포 환경에서 실패한다면 대개 이 표의 어느 줄 때문이다.

## Vercel

2026년 12월 4일 확인 기준, Vercel Functions는 Fluid Compute를 사용하는 네이티브 WebSocket 기능을 공개 베타로 제공한다.
예전의 "Vercel Functions는 WebSocket 서버를 지원하지 않는다"는 설명을 그대로 적용하지 않는다.
배포 시점의 지원 조건과 제한은 [Vercel 공식 안내](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections)에서 확인한다.

연결은 인스턴스에 연결되지만 재연결은 다른 인스턴스로 갈 수 있다.
로그인·권한·중요한 업무 상태를 한 프로세스의 메모리에만 의존하지 않도록 구성한다. [Vercel 연결과 공유 상태 안내](https://vercel.com/kb/guide/do-vercel-serverless-functions-support-websocket-connections)

같은 안내에 따르면 연결은 함수의 최대 실행 시간에 닫힌다. 클라이언트에는 재연결 로직이 필요하고 재연결할 때도 인증을 처음부터 다시 거쳐야 한다.

## AWS

관리형 구성의 한 예는 `브라우저 → API Gateway WebSocket API → Lambda → DB`다.
API Gateway WebSocket의 연결 인증·인가는 `$connect`에서 수행된다.
그래서 이후 메시지를 처리하는 앱 코드가 대상 객체의 권한과 세션의 유효 상태를 검사하도록 설계한다. [AWS 연결 및 해제 라우트 안내](https://docs.aws.amazon.com/apigateway/latest/developerguide/apigateway-websocket-api-route-keys-connect-disconnect.html)

이 구성에서 Lambda는 메시지마다 새로 실행되므로 연결에 묶인 사용자 정보를 메모리에 둘 수 없다.
`$connect`에서 확인한 사용자와 연결 ID를 DB에 저장해 두고 메시지를 처리할 때는 연결 ID로 사용자를 조회한다.

직접 서버를 운영하고 싶다면 EC2나 컨테이너에서 WebSocket 서버를 실행하는 방식도 별도로 공부할 수 있다.
처음에는 한 가지 배포 방식만 선택해 요청 로그, 연결 종료, 재연결, DB 상태를 살핀다.

## 테스트 배포에서 다시 볼 것

- [ ] 실습 1~6을 테스트 배포에서 다시 했다.
- [ ] 세션 쿠키에 `HttpOnly`, `Secure`, `SameSite`가 붙어 있다.
- [ ] WebSocket의 Origin 허용 목록이 실제 도메인으로 돼 있다.
- [ ] 재연결하면 인증을 다시 거친다.
- [ ] 로그인·권한 상태를 한 인스턴스의 메모리에만 두지 않았다.
- [ ] 거부 로그가 플랫폼의 로그 화면에서 보인다.
- [ ] 테스트 배포가 운영 DB와 실제 결제에 연결돼 있지 않다.
