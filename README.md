# 내 사이트로 배우는 웹 보안 공격과 방어

웹 개발자가 자기 사이트에서 요청을 바꿔 보내고, 서버가 잘못된 요청을 거부하는지 확인하는 방법을 배우는 입문 가이드다.

**블로그로 보기: <https://soonkookpark.github.io/web-security-lab/>**

실습은 내 로컬 환경이나 별도 테스트 환경에서, 가상 계정과 가상 데이터로만 한다.

## 목차

| 장 | 제목 | 파일 |
|---|---|---|
| 1 | 무엇을 배우는가 | [01-start.md](01-start.md) |
| 2 | 웹의 구조와 신뢰 경계 | [02-web-basics.md](02-web-basics.md) |
| 3 | 패킷 변조와 메시지 변조 | [03-message-tampering.md](03-message-tampering.md) |
| 4 | 로그인 성공처럼 보이게 만들기 | [04-login.md](04-login.md) |
| 5 | 프로그램을 변조한다는 말의 범위 | [05-client-tampering.md](05-client-tampering.md) |
| 6 | 실습 환경과 도구 | [06-lab-setup.md](06-lab-setup.md) |
| 7 | 단계별 미니 실습 | [07-labs.md](07-labs.md) |
| 8 | 서버 방어 체크리스트와 대표 취약점 | [08-defense.md](08-defense.md) |
| 9 | Vercel과 AWS로 확장하기 | [09-deploy.md](09-deploy.md) |
| 10 | 4주 학습 순서와 기록 템플릿 | [10-plan.md](10-plan.md) |
| 과정 | 12주 과정(준비 + 1~12주, 내 PC의 실습 서버 `local/`로 실습. 설치 없이 보는 "이 페이지 안" 모드도 있음) | `w00-setup.md` ~ `w12-ship.md` |

## 글 고치는 법

빌드 도구가 없다. 마크다운 파일을 고쳐서 `main`에 올리면 GitHub Pages가 1~2분 안에 사이트를 다시 만든다.

- 장을 추가하려면 루트에 `.md` 파일을 만들고 맨 위에 아래 내용을 넣는다. `order` 순서대로 목차와 이전·다음 글이 정해진다.

  ```yaml
  ---
  layout: default
  title: 장 제목
  order: 12
  summary: 목차 카드에 보일 한 줄 설명
  ---
  ```

- 주의 상자는 인용문 바로 아래 줄에 `{: .warn}`을 붙인다.
- `- [ ]`로 쓴 체크리스트는 사이트에서 직접 체크할 수 있고, 상태는 읽는 사람의 브라우저에 저장된다.
- 화면 틀은 `_layouts/default.html`, `assets/style.css`, `assets/site.js` 세 파일이다.
