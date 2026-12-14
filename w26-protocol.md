---
layout: default
title: 직접 만든 프로토콜
order: 26
group: course
summary: TCP 위에 메시지를 얹는 규칙을 읽고, 클라이언트 없이 손으로 메시지를 만들어 보낸다.
---

> 이 글의 실습은 내 PC(`localhost`)의 내 서버에만 한다. 남의 게임, 남의 앱, 남의 서버에는 같은 일을 하지 않는다. 25~36주 전체 안내는 [3단계 안내](14-stage3.html)에 있다.
{: .warn}

**개념**: 18주차에서 TCP는 메시지의 경계를 지켜 주지 않는다는 것을 봤다. 두 번 보낸 글자가 한 번에 붙어서 도착했다. 그래서 TCP 위에서 도는 프로그램은 "여기까지가 메시지 하나"라는 규칙을 스스로 정한다. 이 규칙이 프로토콜이다.

방법은 크게 둘이다.

| 방법 | 규칙 | 조심할 점 |
|---|---|---|
| 끝 표시 | 줄바꿈 같은 글자가 나오면 메시지 끝 | 내용 안에 그 글자가 들어가면 깨진다 |
| 길이 표시 | 앞에 "몇 바이트짜리다"를 적고 그만큼 읽는다 | 적힌 길이를 그대로 믿으면 안 된다(다음 주) |

우리 게임은 길이 표시를 쓴다. 메시지 하나는 **길이 4바이트 + JSON 글자**다. 길이는 큰 자리부터 적는다. JSON이 20바이트면 앞의 4바이트는 `00 00 00 14`(16진수 14 = 20)다.

내용을 담는 방식도 여럿이다. JSON은 사람이 읽을 수 있고, Protobuf 같은 바이너리 형식은 작고 빠르다. 하나 분명히 해 둔다. **바이너리라서 안 읽힌다는 것은 보호가 아니다.** 형식은 프로그램 안에 들어 있고, 프로그램은 사용자 손에 있다.

## 따라 하기

`proto.py`를 연다. `send_msg`와 `recv_msg`가 위 규칙 그대로다. 20줄을 한 줄씩 읽는다.

이제 `client.py` 없이 메시지를 직접 만든다. `~/lab/game/mini.py`를 만든다.

```python
import json
import os
import socket
import struct

PORT = int(os.environ.get("GAME_PORT", "9100"))      # 서버를 다른 번호로 켰다면 같은 값을 준다
s = socket.create_connection(("127.0.0.1", PORT))


def send(obj):
    body = json.dumps(obj).encode("utf-8")
    head = struct.pack(">I", len(body))        # 길이 4바이트, 큰 자리부터
    print("보냄:", head.hex(" "), body.decode())
    s.sendall(head + body)


def recv():
    head = s.recv(4)
    (n,) = struct.unpack(">I", head)
    body = s.recv(n)
    print("받음:", head.hex(" "), body.decode())


send({"type": "login", "user": "alice", "pw": "alice-pw"})
recv()
send({"type": "state", "player": "alice"})
recv()
```

```bash
python3 mini.py
```

서버는 이것이 `client.py`가 아니라는 것을 알지 못한다. 규칙에 맞는 바이트가 오면 처리한다.

## 해 볼 것

- 출력의 길이 4바이트를 10진수로 바꿔 뒤따르는 JSON의 바이트 수와 같은지 센다.
- `send`를 두 번 연달아 부른 뒤 `recv`를 두 번 부른다. 18주차와 달리 서버가 두 메시지를 정확히 나눈다. 무엇 덕분인가?
- `mini.py`의 `recv`는 `s.recv(n)`을 한 번만 부른다. `proto.py`의 `recv_exact`는 왜 반복해서 읽는가? 18주차의 "해 볼 것"에서 본 것으로 설명한다.
- `sendall(head + body)`를 `sendall(head)`, `time.sleep(1)`, `sendall(body)`로 나눠 본다. 서버는 여전히 메시지 하나로 받는가?

## 확인 질문

- 끝 표시 방식에서 채팅 내용에 줄바꿈을 넣으면 무슨 일이 생기는가?
- 길이를 4바이트로 적으면 적을 수 있는 가장 큰 값은 얼마인가? 누군가 그 값을 적어 보내면 서버는 어떻게 해야 하는가? (다음 주에 한다)
- "우리 프로토콜은 공개하지 않았으니 안전하다"는 말이 틀린 이유를 이번 주에 한 일로 설명한다.
