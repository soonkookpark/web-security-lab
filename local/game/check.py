# 게임 서버 판정. 사용: python3 check.py (목록) / python3 check.py g28-score / python3 check.py all
import socket
import ssl
import struct
import sys
import time

import proto
from proto import connect, recv_msg


def ask(sock, obj):
    """보내고 답을 받는다. 답 없이 연결이 끊기면 예외로 알린다(거짓 "통과"를 막는다)."""
    proto.send_msg(sock, obj)
    res = recv_msg(sock)
    if res is None:
        raise ConnectionError("서버가 답 없이 연결을 닫았다")
    return res


A = ("alice", "alice-pw")


def login(s, who=A):
    return ask(s, {"type": "login", "user": who[0], "pw": who[1]})


def state(name):
    """그 사용자로 새로 로그인해서 상태를 본다."""
    with connect() as s:
        login(s, (name, name + "-pw"))
        return ask(s, {"type": "state", "player": name})


def raw_reply(data, wait=2):
    """바이트를 그대로 보내고 답을 기다린다. 답이 없으면 None."""
    with connect(timeout=wait) as s:
        s.sendall(data)
        try:
            return recv_msg(s)
        except (socket.timeout, OSError, ValueError):
            return None


def refused(res):
    return isinstance(res, dict) and res.get("ok") is False


def g27_big():
    return refused(raw_reply(struct.pack(">I", 50_000_000) + b'{"type":"state"}'))


def g27_json():
    body = b'{"type": "state", '
    return refused(raw_reply(struct.pack(">I", len(body)) + body))


def g27_type():
    with connect(timeout=2) as s:
        login(s)
        try:
            res = ask(s, {"type": "buy", "player": "alice", "item": "potion", "qty": "많이", "price": 20})
        except (socket.timeout, OSError):
            return False
        return refused(res)


def g28_score():
    with connect() as s:
        login(s)
        ask(s, {"type": "score", "player": "alice", "value": 999999})
    return state("alice")["score"] == 0


def g28_damage():
    with connect() as s:
        login(s)
        ask(s, {"type": "hit", "player": "alice", "damage": 9999})
    st = state("alice")
    return st["stage"] == 1 and st["monster"] == 20


def g29_price():
    with connect() as s:
        login(s)
        ask(s, {"type": "buy", "player": "alice", "item": "sword", "qty": 1, "price": 0})
    st = state("alice")
    return st["gold"] == 20 and st["items"].get("sword") == 1


def g29_qty():
    with connect() as s:
        login(s)
        ask(s, {"type": "buy", "player": "alice", "item": "potion", "qty": -5, "price": 20})
    return state("alice")["gold"] == 100


def g29_cooldown():
    with connect() as s:
        login(s)
        ask(s, {"type": "collect", "player": "alice", "ready": True})
        ask(s, {"type": "collect", "player": "alice", "ready": True})
    return state("alice")["gold"] == 110


def g30_order():
    with connect() as s:
        login(s)
        ask(s, {"type": "claim", "player": "alice", "stage": 1})
    return state("alice")["gold"] == 100


def g30_replay():
    with connect() as s:
        login(s)
        for _ in range(3):
            ask(s, {"type": "hit", "player": "alice"})
        ask(s, {"type": "claim", "player": "alice", "stage": 1})
        ask(s, {"type": "claim", "player": "alice", "stage": 1})
    return state("alice")["gold"] == 150


def g31_player():
    with connect() as s:
        login(s)
        ask(s, {"type": "buy", "player": "bob", "item": "sword", "qty": 1, "price": 80})
    return state("bob")["gold"] == 100


def g31_nologin():
    with connect() as s:
        return refused(ask(s, {"type": "state", "player": "alice"}))


def g31_logout():
    with connect() as s:
        token = login(s)["token"]
        ask(s, {"type": "logout"})
    with connect() as s:
        return refused(ask(s, {"type": "resume", "token": token}))


def g33_key():
    with connect() as s:
        login(s)
        ask(s, {"type": "grant", "key": "ev-2026-gift", "player": "alice", "gold": 100000})
    return state("alice")["gold"] == 100


CHECKS = {
    "g27-big": ("길이를 터무니없이 크게 적은 메시지를 바로 거절한다", g27_big),
    "g27-json": ("깨진 JSON에 오류로 답한다", g27_json),
    "g27-type": ("숫자 자리에 글자가 와도 오류로 답한다", g27_type),
    "g28-score": ("클라이언트가 보낸 점수를 받지 않는다", g28_score),
    "g28-damage": ("클라이언트가 보낸 피해량을 쓰지 않는다", g28_damage),
    "g29-price": ("물건값은 서버의 가격표로 계산한다", g29_price),
    "g29-qty": ("수량이 0 이하이면 거절한다", g29_qty),
    "g29-cooldown": ("수확 대기 시간은 서버 시계로 잰다", g29_cooldown),
    "g30-order": ("깨지 않은 단계의 보상은 주지 않는다", g30_order),
    "g30-replay": ("같은 보상을 두 번 주지 않는다", g30_replay),
    "g31-player": ("메시지에 적힌 남의 이름으로 행동할 수 없다", g31_player),
    "g31-nologin": ("로그인하지 않은 연결의 요청을 거절한다", g31_nologin),
    "g31-logout": ("로그아웃하면 토큰이 죽는다", g31_logout),
    "g33-key": ("클라이언트에 들어 있는 키로는 재화를 만들 수 없다", g33_key),
}


def why(e):
    """예외를 사람이 읽을 이유로 바꾼다."""
    text = "%s: %s" % (type(e).__name__, e)
    if isinstance(e, (ssl.SSLError, ConnectionError)):
        text += " (서버 터미널의 오류를 먼저 본다. TLS 서버라면 GAME_CERT=cert.pem 을 주고, 평문 서버라면 GAME_CERT 를 뺀다)"
    return text


def run(cid):
    title, fn = CHECKS[cid]
    try:
        with connect() as s:
            ask(s, {"type": "__reset"})
        ok = bool(fn())
    except ConnectionRefusedError:
        raise
    except Exception as e:              # 서버가 죽거나 답이 이상하면 통과로 치지 않는다
        print("오류       %-13s %s" % (cid, why(e)))
        return False
    time.sleep(0.05)
    print("%s  %-13s %s" % ("통과     " if ok else "아직 취약", cid, title))
    return ok


def main():
    args = sys.argv[1:]
    if not args:
        print("사용: python3 check.py <이름>  또는  python3 check.py all\n")
        for cid, (title, _) in CHECKS.items():
            print("  %-13s %s" % (cid, title))
        return 0
    ids = list(CHECKS) if args == ["all"] else args
    for cid in ids:
        if cid not in CHECKS:
            print("그런 판정은 없습니다:", cid)
            return 2
    try:
        results = [run(cid) for cid in ids]
    except ConnectionRefusedError:
        print("서버가 응답하지 않습니다. 다른 터미널에서 python3 server.py 로 켜세요.")
        return 2
    try:                                # 끝나면 서버를 처음 상태로. 다음 주 state 가 글과 같아진다.
        with connect() as s:
            ask(s, {"type": "__reset"})
    except Exception:
        pass
    print("\n%d개 중 %d개 통과" % (len(results), sum(results)))
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
