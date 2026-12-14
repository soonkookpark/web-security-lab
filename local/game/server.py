# 일부러 클라이언트를 믿게 만든 작은 게임 서버. 25~36주에 이 파일을 고쳐 나간다.
# 실행: python3 server.py   (127.0.0.1:9100, 끄려면 Ctrl+C)
import json
import os
import secrets
import socketserver
import ssl
import struct
import sys
import threading
import time

HOST = "127.0.0.1"                      # 내 PC 안에서만 받는다. 0.0.0.0 으로 바꾸지 않는다.
PORT = int(os.environ.get("GAME_PORT", "9100"))

PRICES = {"potion": 20, "sword": 80}
EVENT_KEY = "ev-2026-gift"
COOLDOWN = 5                            # 수확은 5초에 한 번
MAX_LEN = 4096                          # 메시지 하나의 최대 크기


def new_db():
    def player(pw):
        return {"pw": pw, "gold": 100, "score": 0, "items": {}, "stage": 1, "monster": 30,
                "cleared": [], "claimed": [], "last_collect": -1e9}
    return {"alice": player("alice-pw"), "bob": player("bob-pw")}


DB = new_db()
TOKENS = {}                             # 토큰 -> 사용자 이름
LOCK = threading.Lock()                 # 한 번에 메시지 하나만 처리한다


class Refuse(Exception):
    pass


class Conn:
    user = None                         # 이 연결로 로그인한 사용자


# ---------- 메시지 받고 보내기 ----------

def recv_exact(sock, n):
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(min(65536, n - len(buf)))
        if not chunk:
            return None
        buf += chunk
    return buf


def recv_msg(sock):
    head = recv_exact(sock, 4)
    if head is None:
        return None
    (n,) = struct.unpack(">I", head)
    body = recv_exact(sock, n)          # 적힌 길이를 그대로 믿고 기다린다
    if body is None:
        return None
    return json.loads(body)


def send_msg(sock, obj):
    body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    sock.sendall(struct.pack(">I", len(body)) + body)


# ---------- 누구의 요청인가 ----------

def who(c, m):
    return m["player"]                  # 클라이언트가 적어 보낸 이름을 그대로 믿는다


# ---------- 메시지 종류별 처리 ----------

def h_login(c, m):
    p = DB.get(m["user"])
    if not p or p["pw"] != m["pw"]:
        raise Refuse("login_failed")
    c.user = m["user"]
    token = secrets.token_hex(16)
    TOKENS[token] = c.user
    return {"token": token}


def h_resume(c, m):
    user = TOKENS.get(m["token"])
    if not user:
        raise Refuse("bad_token")
    c.user = user
    return {"user": user}


def h_logout(c, m):
    c.user = None                       # 토큰은 지우지 않는다
    return {}


def h_state(c, m):
    p = DB[who(c, m)]
    return {k: p[k] for k in ("gold", "score", "items", "stage", "monster")}


def h_hit(c, m):
    p = DB[who(c, m)]
    damage = m.get("damage", 10)        # 클라이언트가 보낸 피해량을 쓴다
    p["monster"] -= damage
    if p["monster"] <= 0:
        p["cleared"].append(p["stage"])
        p["stage"] += 1
        p["monster"] = 30
        p["score"] += 10
    return {"monster": p["monster"], "stage": p["stage"], "score": p["score"]}


def h_score(c, m):
    p = DB[who(c, m)]
    p["score"] = m["value"]             # 클라이언트가 계산한 점수를 저장한다
    return {"score": p["score"]}


def h_buy(c, m):
    p = DB[who(c, m)]
    item, qty, price = m["item"], m["qty"], m["price"]
    total = price * qty                 # 값도 수량도 클라이언트가 보낸 대로
    if p["gold"] < total:
        raise Refuse("no_gold")
    p["gold"] -= total
    p["items"][item] = p["items"].get(item, 0) + qty
    return {"gold": p["gold"], "items": p["items"]}


def h_collect(c, m):
    p = DB[who(c, m)]
    if not m.get("ready"):              # 기다렸는지는 클라이언트가 말해 준다
        raise Refuse("cooldown")
    p["gold"] += 10
    return {"gold": p["gold"]}


def h_claim(c, m):
    p = DB[who(c, m)]
    p["gold"] += 50                     # 달라는 대로 준다
    return {"gold": p["gold"]}


def h_grant(c, m):
    if m["key"] != EVENT_KEY:           # 이 키는 클라이언트의 config.json 에도 들어 있다
        raise Refuse("bad_key")
    DB[m["player"]]["gold"] += m["gold"]
    return {"gold": DB[m["player"]]["gold"]}


def h_reset(c, m):                      # 실습 전용. 판정이 서버를 처음 상태로 돌릴 때 쓴다.
    DB.clear()
    DB.update(new_db())
    TOKENS.clear()
    c.user = None
    return {}


HANDLERS = {
    "login": h_login, "resume": h_resume, "logout": h_logout, "state": h_state,
    "hit": h_hit, "score": h_score, "buy": h_buy, "collect": h_collect,
    "claim": h_claim, "grant": h_grant, "__reset": h_reset,
}


def handle(c, m):
    try:
        with LOCK:
            out = HANDLERS[m["type"]](c, m)
        return {"ok": True, **out}
    except Refuse as e:
        return {"ok": False, "error": str(e)}


class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        c = Conn()
        while True:
            m = recv_msg(self.request)
            if m is None:
                break
            print("받음:", m)
            send_msg(self.request, handle(c, m))


def load_tls():
    """32주: GAME_CERT 를 주면 TLS 설정을 만든다. 파일이 없거나 틀리면 시작할 때 바로 알린다."""
    cert = os.environ.get("GAME_CERT")
    if not cert:
        return None
    key = os.environ.get("GAME_KEY")
    if not key:
        sys.exit("GAME_CERT 만 있고 GAME_KEY 가 없습니다. 예: GAME_CERT=cert.pem GAME_KEY=key.pem python3 server.py")
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    try:
        ctx.load_cert_chain(cert, key)
    except (OSError, ssl.SSLError) as e:
        sys.exit("인증서를 읽지 못했습니다 (%s, %s): %s\n32주 글의 openssl 명령으로 먼저 만드세요." % (cert, key, e))
    return ctx


TLS = load_tls()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = os.name != "nt"       # Windows 에서는 켜면 서버 두 개가 같은 포트에 뜬다
    daemon_threads = True

    def finish_request(self, request, client_address):
        # 연결마다 있는 스레드에서 TLS 를 시작한다. 말없는 연결 하나가 서버 전체를 막지 못한다.
        if TLS:
            request.settimeout(10)              # 10초 안에 핸들셰이크가 안 끝나면 버린다
            try:
                request = TLS.wrap_socket(request, server_side=True)
            except (OSError, ssl.SSLError) as e:
                print("TLS 연결 실패:", e)
                return
            request.settimeout(None)
        try:
            super().finish_request(request, client_address)
        finally:
            if TLS:
                request.close()

    def handle_error(self, request, client_address):
        print("연결 처리 중 오류:", sys.exc_info()[1])


if __name__ == "__main__":
    with Server((HOST, PORT), Handler) as srv:
        print("게임 서버가 켜졌습니다: %s:%d%s (끄려면 Ctrl+C)" % (HOST, PORT, " (TLS)" if TLS else ""))
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
