# 게임 서버에 붙는 명령줄 클라이언트. 실행: python3 client.py
import json
import os
import time

from proto import ask, connect

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = json.load(open(os.path.join(HERE, "config.json"), encoding="utf-8"))
SESSION = os.path.join(HERE, "session.json")       # 로그인 토큰을 여기에 저장한다

HELP = """명령:
  login 이름 비밀번호   로그인 (alice / alice-pw, bob / bob-pw)
  state                 내 상태 보기
  hit                   몬스터 때리기 (세 번 때리면 잡는다)
  buy 물건 수량         사기 (potion 20골드, sword 80골드)
  collect               수확 (+10골드, 5초에 한 번)
  claim 단계            단계 보상 받기 (+50골드)
  gift                  이벤트 선물 받기 (+10골드)
  logout                로그아웃
  quit                  끝내기"""

PRICES = {"potion": 20, "sword": 80}

me = None
score = 0
last_collect = 0.0


def send(sock, msg):
    print("  보냄:", json.dumps(msg, ensure_ascii=False))
    res = ask(sock, msg)
    print("  받음:", json.dumps(res, ensure_ascii=False))
    return res


def run(sock, line):
    global me, score, last_collect
    cmd, *args = line.split()
    if cmd == "login":
        res = send(sock, {"type": "login", "user": args[0], "pw": args[1]})
        if res["ok"]:
            me = args[0]
            json.dump({"user": me, "token": res["token"]}, open(SESSION, "w"))
    elif cmd == "state":
        send(sock, {"type": "state", "player": me})
    elif cmd == "hit":
        res = send(sock, {"type": "hit", "player": me, "damage": 10})
        if res["ok"] and res["monster"] == 30:      # 방금 잡았다: 점수를 계산해서 알려 준다
            score += 10
            send(sock, {"type": "score", "player": me, "value": score})
    elif cmd == "buy":
        item, qty = args[0], int(args[1])
        if qty < 1:
            print("  수량은 1 이상이어야 합니다.")       # 검사는 여기에만 있다
            return
        send(sock, {"type": "buy", "player": me, "item": item, "qty": qty, "price": PRICES[item]})
    elif cmd == "collect":
        ready = time.time() - last_collect >= 5      # 기다렸는지 클라이언트가 센다
        if not ready:
            print("  아직 5초가 지나지 않았습니다.")
            return
        last_collect = time.time()
        send(sock, {"type": "collect", "player": me, "ready": True})
    elif cmd == "claim":
        send(sock, {"type": "claim", "player": me, "stage": int(args[0])})
    elif cmd == "gift":
        send(sock, {"type": "grant", "key": CONFIG["event_key"], "player": me, "gold": 10})
    elif cmd == "logout":
        send(sock, {"type": "logout"})
        me = None
    else:
        print(HELP)


def main():
    global me
    with connect(timeout=None) as sock:
        if os.path.exists(SESSION):                  # 저장해 둔 토큰으로 이어서 로그인
            saved = json.load(open(SESSION))
            res = send(sock, {"type": "resume", "token": saved["token"]})
            if res["ok"]:
                me = saved["user"]
        print(HELP)
        while True:
            try:
                line = input("%s> " % (me or "손님")).strip()
            except EOFError:
                break
            if line == "quit":
                break
            if line:
                try:
                    run(sock, line)
                except (IndexError, ValueError, KeyError):
                    print(HELP)


if __name__ == "__main__":
    try:
        main()
    except ConnectionRefusedError:
        print("서버가 응답하지 않습니다. 다른 터미널에서 python3 server.py 로 켜세요.")
