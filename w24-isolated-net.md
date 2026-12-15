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

**따라 하기**: 순서대로 한다.

1. **[Windows]** [Docker Desktop](https://www.docker.com/products/docker-desktop/)을 설치하고 실행한다. 이미 있으면 실행만 한다. 창 아래쪽 상태가 "Engine running"(초록)이 될 때까지 기다린다.
2. **[Windows]** Docker Desktop의 Settings → Resources → WSL integration에서 `Ubuntu`를 켜고 Apply한다.
3. **[Ubuntu]** Ubuntu 창을 새로 열고 확인한다. 버전이 두 줄(Client, Server) 나와야 한다.

   ```bash
   docker version
   ```

   `permission denied`가 나오면 `sudo docker version`을 써 보고, 되면 이 단계의 `docker` 앞에 `sudo`를 붙인다.

4. **[Ubuntu]** 실습한다. 처음에는 이미지를 받느라 1~2분 걸린다. 앞서 같은 이름을 만든 적이 있으면 "already exists"나 "Conflict"가 나오니 맨 위 줄이 지워 준다.

   ```bash
   docker rm -f web 2>/dev/null; docker network rm lab-net 2>/dev/null     # 이전 찌꺼기 정리(없으면 조용히 넘어간다)
   docker network create --internal lab-net        # --internal: 밖으로 나가는 길이 없다
   docker run -d --name web --network lab-net python:3-alpine python -m http.server 8000
   sleep 2                                          # web이 뜰 때까지
   docker run --rm --network lab-net alpine wget -qO- http://web:8000/ | head -5     # 망 안에서는 닿는다
   docker run --rm --network lab-net alpine wget -T 5 -qO- http://example.com/; echo "종료 코드: $?"    # 밖으로는 못 나간다
   ```

마지막 줄은 실패해야 성공이다. `wget: bad address 'example.com'`처럼 나오고 `종료 코드: 1`이 찍히면 밖으로 못 나간 것이다. 페이지 글자가 나오면 `--internal`이 빠진 것이니 `lab-net`을 지우고 다시 만든다. 정리한다.

```bash
docker rm -f web
docker network rm lab-net
```

**종합 과제**: 종이 한 장에 그림 없이 글로 쓴다.

> 브라우저 주소창에 `https://example.com/`을 치고 Enter를 누르면 응답이 화면에 뜰 때까지 무슨 일이 일어나는가.

들어가야 할 것은 이렇다. 이름을 주소로 바꾸기(20주), 주소와 포트로 연결 열기(17·18주), 3방향 악수(19주), TLS로 상대 확인과 암호화(22주), HTTP 요청과 응답의 글자(21주), 연결 닫기. 단계마다 "여기서 공격자가 끼어들 수 있다면 무엇을 할 수 있고, 무엇이 그것을 막는가"를 한 줄씩 붙인다.

## 확인 질문

`--internal`을 빼면 무엇이 달라지는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`--internal`이 없으면 그 망의 컨테이너가 인터넷으로 나가는 길이 생긴다. 마지막 `wget http://example.com/`이 실패하지 않고 페이지 글자를 가져온다. 취약한 프로그램을 돌리는 망은 밖으로 나가는 길이 없어야 해서, 이 옵션이 격리의 핵심이다.

</details>

취약한 실습 프로그램을 `0.0.0.0`으로 열어 두면 안 되는 이유를 17주차로 설명한다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`0.0.0.0`은 "이 컴퓨터의 모든 주소에서 받는다"는 뜻이라서 같은 네트워크의 다른 기기도 그 포트로 접속할 수 있다. 일부러 취약하게 만든 프로그램이 남에게 노출되면 그것이 실제로 공격 대상이 된다. 내 PC 안에서만 쓰려면 `127.0.0.1`로만 열어 둔다.

</details>

13~23주의 확인 질문 중 지금도 답하지 못하는 것을 골라 그 주를 다시 한다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

정해진 답은 없다. 이 질문은 내 이해를 점검하는 것이다. 답이 막히는 질문이 있는 주를 골라 따라 하기를 다시 하고, 해설을 열어 본 뒤 책을 덮고 다시 써 본다. 막힌 곳을 아는 것이 복습의 출발이다.

</details>

## 1단계 완료 기준

- 종합 과제를 아무것도 보지 않고 쓴다.
- `~/lab`에 직접 만든 것이 있다. 권한 점검 스크립트, TCP 서버와 클라이언트, TLS 판, `probe.py`.
- 내 PC의 열린 포트 표가 있고, 모르는 항목이 없다.
- [OverTheWire Bandit](https://overthewire.org/wargames/bandit/)을 15단계까지 풀었다.

다 됐으면 [전체 학습 지도](11-roadmap.html)의 2단계(웹 심화)나 3단계(서버와 통신하는 프로그램)로 간다. 18주차에 만든 소켓 서버와 같은 원리를 3단계에서는 더 큰 서버(`local/game`)로 다룬다.
