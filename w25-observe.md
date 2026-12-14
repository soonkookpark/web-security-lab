---
layout: default
title: 통신 들여다보기
order: 25
group: course
summary: 내 프로그램이 서버로 보내는 메시지를 전부 잡아서 표로 만든다.
---

> 이 글의 실습은 내 PC(`localhost`)의 내 서버에만 한다. 남의 게임, 남의 앱, 남의 서버에는 같은 일을 하지 않는다. 25~36주 전체 안내는 [3단계 안내](14-stage3.html)에 있다.
{: .warn}

**개념**: 이번 단계는 웹페이지가 아닌 프로그램을 다룬다. 데스크톱 프로그램, 모바일 앱, 게임 클라이언트 같은 것이다. 브라우저가 없을 뿐 구조는 같다. 프로그램이 서버에 무언가를 보내고 서버가 답한다.

이 단계 내내 붙들 문장은 하나다. **사용자 손에 있는 프로그램은 사용자 것이다.** 프로그램 안에 넣은 검사, 숨긴 값, 잠근 버튼은 그 사람이 마음먹으면 전부 바뀐다. 웹 1주차에서 브라우저의 JavaScript를 믿지 않은 것과 같은 이유다.

그래서 첫 일은 내 프로그램이 실제로 무엇을 보내는지 아는 것이다. 화면에 보이는 것 말고, 선을 타고 나가는 것.

## 따라 하기

실습용으로 작은 게임을 준비했다. 서버(`server.py`)와 명령줄 클라이언트(`client.py`) 한 쌍이고, 서버는 일부러 클라이언트를 믿게 만들었다. 12주 동안 이 서버를 고쳐 나간다.

1. [저장소 ZIP](https://github.com/soonkookpark/web-security-lab/archive/refs/heads/main.zip)을 새로 받아 압축을 푼다. `local/game` 폴더가 실습 폴더다.
2. WSL 터미널에서 실습 폴더로 복사한다. `/mnt/c/`가 Windows의 C 드라이브다. 경로의 `이름`은 내 Windows 계정 이름으로 바꾼다.

```bash
mkdir -p ~/lab
cp -r /mnt/c/Users/이름/Downloads/web-security-lab-main/local/game ~/lab/game
cd ~/lab/game
ls          # check.py  client.py  config.json  proto.py  server.py
```

3. 터미널 두 개를 연다. 한쪽에서 서버를 켠다.

```bash
python3 server.py
```

서버는 `127.0.0.1`의 9100번 포트에서 받는다. 이 포트가 이미 쓰이고 있으면 `GAME_PORT=9101 python3 server.py`처럼 다른 번호로 켜고, 클라이언트와 판정에도 같은 `GAME_PORT=9101`을 붙인다.

4. 다른 쪽에서 클라이언트를 켜고 한 판 한다.

```bash
python3 client.py
```

```text
login alice alice-pw
hit
hit
hit
buy potion 2
collect
claim 1
gift
state
```

명령 하나마다 `보냄:`과 `받음:`이 찍힌다. 그것이 서버와 주고받은 메시지다. 서버 쪽 터미널에도 `받음:`이 찍힌다.

5. 프로그램이 보여 주는 것 말고, 선에서 직접 본다. 세 번째 터미널을 연다(19주차와 같은 방법, 포트만 9100).

```bash
sudo tcpdump -i lo -A -n port 9100
```

클라이언트에서 `hit`을 한 번 친다. 패킷 안에 `{"type": "hit", "player": "alice", "damage": 10}`이 글자 그대로 보인다.

6. 판정 명령을 돌려 본다. 지금은 전부 "아직 취약"이 맞다. 주마다 하나씩 "통과"로 바꾼다.

```bash
python3 check.py          # 판정 목록
python3 check.py all      # 전부 돌리기
```

판정은 시작할 때와 끝날 때 서버를 처음 상태(골드 100, 점수 0)로 되돌린다. 그래서 판정을 돌린 뒤에도 서버는 깨끗하다. 단, 로그인 상태와 토큰도 함께 지워진다.

## 해 볼 것

- 클라이언트의 명령을 전부 한 번씩 치고 메시지 표를 만든다. 열은 넷이다. 메시지 종류(`type`), 함께 가는 값, 그 값을 **누가 정했는가**(사용자가 쳤다 / 클라이언트가 계산했다 / 서버가 줬다), 서버의 답.
- 표에서 "클라이언트가 계산했다"인 값에 표시한다. `damage`, `value`, `price`, `ready`가 그렇다. 이 값들이 다음 주부터의 주제다.
- `hit`을 세 번 치면 메시지가 네 번 나간다. 네 번째는 무엇이고 누가 계산한 값을 싣고 있는가?

## 확인 질문

- 화면에 찍힌 `보냄:`과 `tcpdump`로 본 것 중 어느 쪽이 "실제로 나간 것"의 증거인가? 왜 그런가?
- 메시지마다 `"player": "alice"`가 들어 있다. 서버는 이것이 진짜 alice가 보낸 것인지 무엇으로 아는가? `server.py`의 `who` 함수를 읽고 답한다.
- `server.py`의 `HOST`는 왜 `127.0.0.1`이어야 하는가? 17주차와 24주차로 설명한다.
