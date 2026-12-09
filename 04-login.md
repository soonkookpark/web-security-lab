---
layout: default
title: 로그인 성공처럼 보이게 만들기
order: 4
group: ref
summary: 화면 상태만 바꾼 것과 서버가 잘못된 주장을 믿는 것은 전혀 다른 일이다.
---

## 화면 상태만 변경한 경우

개발자가 브라우저의 `localStorage.isLoggedIn`이나 `role`을 읽어 화면을 그렸다면 사용자는 그 값을 바꿀 수 있다.
로그인 API 응답의 `success: false`를 로컬에서 `true`처럼 보이게 바꾸는 것도 같은 범주다.

```js
// DevTools 콘솔에서
localStorage.setItem('isLoggedIn', 'true');
localStorage.setItem('role', 'admin');
location.reload();
```

이때 관리자 화면이 나타나더라도 보호된 API가 요청을 거부하면 서버 인증은 우회되지 않은 것이다.
다만 민감한 데이터가 이미 HTML이나 자바스크립트에 들어 있었다면 그것은 별도의 정보 노출 문제다.

## 서버가 잘못된 주장을 믿는 경우

다음은 위험한 설계다.

```text
클라이언트: { userId: "admin", role: "admin", isLoggedIn: true }
서버: role이 admin이므로 관리자 작업 허용
```

코드로 옮기면 이런 모양이다. 아래 예시의 `db`는 설명을 위한 가짜 객체다.

```js
// 위험: 요청 본문이 말하는 role을 그대로 믿는다
app.post('/api/admin/users/:id/disable', (req, res) => {
  if (req.body.role !== 'admin') return res.status(403).end();
  db.users.disable(req.params.id);
  res.json({ ok: true });
});
```

올바른 설계에서는 서버가 검증된 세션이나 토큰에서 사용자 신원을 얻는다.
그 신원과 서버의 권한 정책으로 작업을 허용한다. 요청 본문의 `role`은 권한 증명이 되지 않는다.

```js
// 서버가 세션에서 신원을 얻고 권한은 서버의 데이터에서 읽는다
app.post('/api/admin/users/:id/disable', requireLogin, async (req, res) => {
  const me = await db.users.findById(req.session.userId);
  if (me.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  await db.users.disable(req.params.id);
  res.json({ ok: true });
});
```

비밀번호가 틀렸을 때는 유효한 로그인 세션이 새로 발급되지 않아야 한다.

## 두 경우를 나란히 놓으면

| 구분 | 화면 상태만 변경 | 서버가 주장을 믿음 |
|---|---|---|
| 바뀐 곳 | 내 브라우저 | 서버의 데이터나 판단 |
| 영향 범위 | 나에게만 보이는 화면 | 다른 사용자와 실제 데이터 |
| 보호된 API | 거부한다 | 통과시킨다 |
| 고칠 곳 | 프론트엔드에 민감 정보를 싣지 않기 | 서버의 인증·인가 로직 |

## 공격 성공 여부를 판정하는 세 가지 질문

1. 유효한 세션 없이 보호된 API에서 비공개 데이터가 나왔는가?
2. 일반 계정으로 관리자 작업이나 다른 계정의 데이터 변경이 실행됐는가?
3. 서버 로그와 데이터베이스에 실제 성공이 기록됐는가?

셋 중 하나라도 "그렇다"면 서버 쪽 문제다. 답이 셋 다 "아니다"라면 화면만 바뀐 것으로 본다.

HTTP 상태 코드만으로 결론 내리지 않는다. 응답 본문, 실제 저장 결과, 서버 로그를 함께 본다.
WebSocket 연결 전의 인증 실패는 HTTP 응답으로, 연결 후의 실패는 보통 앱 오류 메시지나 연결 종료 코드로 표현한다.

| 시점 | 실패가 표현되는 방식 | 예 |
|---|---|---|
| 연결 전(핸드셰이크) | HTTP 응답 | 401, 403 |
| 연결 후 | 앱이 정한 오류 메시지 | `{"type":"error","code":"forbidden"}` |
| 연결 후 | 연결 종료 코드 | 1008(정책 위반), 1009(메시지가 너무 큼), 4000번대(앱이 정의) |
