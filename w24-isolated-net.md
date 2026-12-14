---
layout: default
title: 격리된 실습망과 종합
order: 24
group: course
summary: 밖으로 나가지 않는 네트워크를 만들고 전체를 설명한다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: 뒤 단계에서는 일부러 취약한 프로그램을 돌린다. 그런 것은 인터넷에 닿지 않는 망 안에서만 돌려야 한다. Docker로 "밖으로 나가지 못하는 네트워크"를 만든다.

**따라 하기**: [Docker Desktop](https://www.docker.com/products/docker-desktop/)을 설치하고 설정에서 WSL 연동을 켠다.

```bash
docker network create --internal lab-net        # --internal: 밖으로 나가는 길이 없다
docker run -d --name web --network lab-net python:3-alpine python -m http.server 8000
docker run --rm --network lab-net alpine wget -qO- http://web:8000/ | head -5     # 망 안에서는 닿는다
docker run --rm --network lab-net alpine wget -T 5 -qO- http://example.com/       # 밖으로는 못 나간다
```

마지막 줄이 실패해야 성공이다. 정리한다.

```bash
docker rm -f web
docker network rm lab-net
```

**종합 과제**: 종이 한 장에 그림 없이 글로 쓴다.

> 브라우저 주소창에 `https://example.com/`을 치고 Enter를 누르면 응답이 화면에 뜰 때까지 무슨 일이 일어나는가.

들어가야 할 것은 이렇다. 이름을 주소로 바꾸기(20주), 주소와 포트로 연결 열기(17·18주), 3방향 악수(19주), TLS로 상대 확인과 암호화(22주), HTTP 요청과 응답의 글자(21주), 연결 닫기. 단계마다 "여기서 공격자가 끼어들 수 있다면 무엇을 할 수 있고, 무엇이 그것을 막는가"를 한 줄씩 붙인다.

## 확인 질문

- `--internal`을 빼면 무엇이 달라지는가?
- 취약한 실습 프로그램을 `0.0.0.0`으로 열어 두면 안 되는 이유를 17주차로 설명한다.
- 13~23주의 확인 질문 중 지금도 답하지 못하는 것을 골라 그 주를 다시 한다.

## 1단계 완료 기준

- 종합 과제를 아무것도 보지 않고 쓴다.
- `~/lab`에 직접 만든 것이 있다. 권한 점검 스크립트, TCP 서버와 클라이언트, TLS 판, `probe.py`.
- 내 PC의 열린 포트 표가 있고, 모르는 항목이 없다.
- [OverTheWire Bandit](https://overthewire.org/wargames/bandit/)을 15단계까지 풀었다.

다 됐으면 [전체 학습 지도](11-roadmap.html)의 2단계(웹 심화)나 3단계(서버와 통신하는 프로그램)로 간다. 18주차의 `server.py`는 3단계에서 그대로 이어 쓴다.
