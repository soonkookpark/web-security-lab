---
layout: default
title: TCP를 직접
order: 18
group: course
summary: 소켓으로 서버와 클라이언트를 만들어 글자를 주고받는다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: HTTP도 WebSocket도 TCP 위에서 돈다. TCP는 두 프로그램 사이에 "순서대로, 빠짐없이 도착하는 글자 통로"를 만들어 준다. 그 이상은 하지 않는다. 누가 보냈는지 확인하지 않고, 내용을 숨기지도 않고, 메시지가 어디서 끝나는지도 알려 주지 않는다.

이 주에 만드는 작은 서버와 같은 원리를, 3단계에서 "일부러 취약한 게임 서버"(저장소의 `local/game`)라는 더 큰 서버로 다룬다.

**따라 하기**: `~/lab/server.py`를 만든다.

```python
import socket

srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(("127.0.0.1", 9000))      # 내 PC 안에서만 받는다
srv.listen()
print("기다리는 중: 127.0.0.1:9000")

while True:
    conn, addr = srv.accept()
    print("연결됨:", addr)
    with conn:
        while True:
            data = conn.recv(1024)
            if not data:
                break
            text = data.decode("utf-8", errors="replace")
            print("받음:", repr(text))
            conn.sendall(("서버가 받음: " + text).encode("utf-8"))
    print("끊김:", addr)
```

`~/lab/client.py`를 만든다.

```python
import socket

with socket.create_connection(("127.0.0.1", 9000)) as s:
    s.sendall("안녕하세요\n".encode("utf-8"))
    print(s.recv(1024).decode("utf-8"))
    s.sendall("score=100\n".encode("utf-8"))
    print(s.recv(1024).decode("utf-8"))
```

터미널 두 개를 연다(여는 법은 13주차). 한쪽에서 `python3 server.py`, 다른 쪽에서 `python3 client.py`를 실행한다. `client.py`는 두 줄을 받고 스스로 끝난다. 서버는 계속 켜져 있으니 끌 때는 서버 창에서 `Ctrl+C`를 누른다.

이번에는 프로그램 없이 손으로 붙는다.

```bash
nc 127.0.0.1 9000
```

아무 글자나 치고 Enter를 누른다. 서버는 이것이 `client.py`인지 사람 손인지 구분하지 못한다. 나올 때는 `Ctrl+C`를 누른다.

## 해 볼 것

- `client.py`에서 `sendall`을 두 번 연달아 부르고 `recv`는 한 번만 한다. 서버의 "받음:"이 한 번에 붙어서 찍히는지, 따로 찍히는지 본다. 여러 번 해 본다.
- 서버를 켜 두고 클라이언트 두 개를 동시에 붙인다. 두 번째는 어떻게 되는가? 왜 그런가?

## 확인 질문

- 서버는 상대가 "공식 클라이언트"인지 알 방법이 있는가? 이것이 웹 1주차의 어떤 문장과 같은가?
- TCP는 메시지의 경계를 지켜 주는가? 그렇지 않다면 프로그램은 "여기까지가 메시지 하나"를 어떻게 정해야 할까? 방법 두 가지를 생각해 적는다.
- `score=100`을 `score=999999`로 바꿔 보내는 데 필요한 것은 무엇인가?
