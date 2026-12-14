---
layout: default
title: TLS
order: 22
group: course
summary: 암호화하면 패킷에서 무엇이 사라지는지 확인한다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: TLS는 TCP 위에 얹는 보호막이다. 세 가지를 해 준다.

| 해 주는 것 | 뜻 |
|---|---|
| 기밀성 | 중간에서 내용을 읽지 못한다 |
| 무결성 | 중간에서 내용을 바꾸면 들킨다 |
| 서버 인증 | 상대가 그 이름의 진짜 주인인지 인증서로 확인한다 |

해 주지 **않는** 것도 분명하다. TLS는 길만 지킨다. 서버가 받은 요청이 정당한지는 보지 않는다. 웹 4주차의 남의 주문 보기는 HTTPS에서도 똑같이 된다.

**따라 하기**: 먼저 실제 사이트의 인증서를 본다.

```bash
openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates
```

누구에게 발급됐고(`subject`), 누가 보증했고(`issuer`), 언제까지인지(`dates`) 나온다.

이제 18주차 서버에 TLS를 씌운다. 연습용 인증서를 직접 만든다.

```bash
cd ~/lab
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem \
  -days 7 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
chmod 600 key.pem          # 개인 키는 주인만 읽는다 (14주차)
```

`server_tls.py`를 만든다. 18주차 `server.py`와 비슷하지만 두 군데가 다르다. 인증서를 읽어 소켓을 TLS로 감싸고(`wrap_socket`), 믿지 못하겠다며 끊는 클라이언트가 와도 서버가 죽지 않게 `accept()`를 `try`로 감쌌다. TLS 악수는 `accept()` 안에서 일어나기 때문에 인증서 오류도 여기서 난다.

```python
import socket, ssl

ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain("cert.pem", "key.pem")

srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.bind(("127.0.0.1", 9000))      # 내 PC 안에서만 받는다
srv.listen()
srv = ctx.wrap_socket(srv, server_side=True)   # accept()할 때 TLS 악수를 한다
print("기다리는 중(TLS): 127.0.0.1:9000")

while True:
    try:
        conn, addr = srv.accept()
    except OSError as e:               # 악수 실패(예: 클라이언트가 인증서를 거부)
        print("TLS 연결 실패:", e)
        continue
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

18주차 서버를 켜 둔 채라면 `Ctrl+C`로 끈다(같은 9000번 포트).

`client_tls.py`를 만든다. `client.py`의 연결 부분을 이렇게 바꾼다.

```python
import socket, ssl

ctx = ssl.create_default_context(cafile="cert.pem")   # 이 인증서만 믿는다
with socket.create_connection(("127.0.0.1", 9000)) as raw:
    with ctx.wrap_socket(raw, server_hostname="localhost") as s:
        s.sendall("score=100\n".encode("utf-8"))
        print(s.recv(1024).decode("utf-8"))
```

터미널 세 개를 19주차처럼 쓴다. 첫째에서 `sudo tcpdump -i lo -A -n port 9000`, 둘째에서 `python3 server_tls.py`, 셋째에서 `python3 client_tls.py`를 실행한다. `score=100`이 화면에 찍히는 것은 셋째 창의 `서버가 받음: score=100`뿐이다. 첫째 창(패킷)에서 `score=100`을 찾아본다. 없다.

## 해 볼 것

- 패킷에서 여전히 보이는 것을 적는다. 주소, 포트, 주고받은 양, 시각.
- `client_tls.py`에서 `cafile="cert.pem"`을 지우고 실행한다(`ssl.create_default_context()`만 남긴다). 클라이언트에 `CERTIFICATE_VERIFY_FAILED ... self-signed certificate`가 나온다. 무엇을 확인하다가 실패했다고 하는가? 서버 창에는 `TLS 연결 실패: ... unknown ca` 같은 한 줄이 찍히고 서버는 계속 켜져 있다.
- `server_hostname="localhost"`를 다른 이름으로 바꾼다. 클라이언트에 `Hostname mismatch`가 나온다. 무엇이 실패하는가? 서버 창의 문구도 본다.
- 오류를 없애려고 검증을 끄는 코드(`verify=False` 같은 것)를 인터넷에서 흔히 본다. 그렇게 하면 표의 세 가지 중 무엇을 잃는가?

## 확인 질문

- TLS를 씌우기 전과 후에 패킷에서 보이는 것을 표로 비교한다.
- 인증서는 무엇을 증명하는가? 누가 그것을 보증하는가?
- 개인 키(`key.pem`)가 새면 무슨 일이 생기는가?
- "HTTPS니까 안전하다"는 말에서 맞는 부분과 틀린 부분을 나눠 적는다.
