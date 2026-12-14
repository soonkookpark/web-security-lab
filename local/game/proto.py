# 메시지 하나 = 길이 4바이트(큰 쪽 먼저) + JSON 글자. 클라이언트와 판정이 같이 쓴다.
import json
import os
import socket
import ssl
import struct

HOST = "127.0.0.1"
PORT = int(os.environ.get("GAME_PORT", "9100"))


def connect(timeout=5):
    s = socket.create_connection((HOST, PORT), timeout=timeout)
    cert = os.environ.get("GAME_CERT")          # 32주: 인증서 파일을 주면 TLS로 붙는다
    if cert:
        ctx = ssl.create_default_context(cafile=cert)
        s = ctx.wrap_socket(s, server_hostname="localhost")
    return s


def send_msg(sock, obj):
    body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    sock.sendall(struct.pack(">I", len(body)) + body)


def recv_exact(sock, n):
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            return None
        buf += chunk
    return buf


def recv_msg(sock):
    head = recv_exact(sock, 4)
    if head is None:
        return None
    (n,) = struct.unpack(">I", head)
    body = recv_exact(sock, n)
    return None if body is None else json.loads(body)


def ask(sock, obj):
    send_msg(sock, obj)
    return recv_msg(sock)
