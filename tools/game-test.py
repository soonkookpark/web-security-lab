# 3단계 검증: 원본 게임 서버는 판정 14개가 전부 "아직 취약", 글(w27~w33)의 수정 코드를
# 그대로 붙인 서버는 전부 "통과"인지 본다. 실행: python tools/game-test.py
import glob
import os
import re
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME = os.path.join(ROOT, "local", "game")
ENV = dict(os.environ, GAME_PORT="9111", PYTHONIOENCODING="utf-8")
TOP = re.compile(r"^(?:def|class) (\w+)|^([A-Z_]+) = ", re.M)


def chunks(src):
    """맨 왼쪽에서 시작하는 def/class/대문자 이름 = 덩어리로 나눈다. {이름: (시작, 끝)}"""
    out = {}
    for m in TOP.finditer(src):
        nxt = re.compile(r"^\S", re.M).search(src, src.find("\n", m.start()) + 1)
        while nxt and src[nxt.start()] in ")}]":        # 닫는 괄호 줄은 덩어리의 일부
            nxt = re.compile(r"^\S", re.M).search(src, nxt.end())
        out[m.group(1) or m.group(2)] = (m.start(), nxt.start() if nxt else len(src))
    return out


def patched():
    src = open(os.path.join(GAME, "server.py"), encoding="utf-8").read()
    n = 0
    for path in sorted(glob.glob(os.path.join(ROOT, "w2[7-9]-*.md")) + glob.glob(os.path.join(ROOT, "w3[0-3]-*.md"))):
        for block in re.findall(r"```python\n(.*?)```", open(path, encoding="utf-8").read(), re.S):
            if not TOP.match(block):
                continue                                 # 서버 수정 코드가 아닌 조각(mini.py 등)
            for name, (a, b) in chunks(block).items():
                piece = block[a:b].rstrip() + "\n\n\n"
                have = chunks(src)
                if name in have:
                    s, e = have[name]
                    src = src[:s] + piece + src[e:]
                else:
                    s = have["HANDLERS"][0]
                    src = src[:s] + piece + src[s:]
                n += 1
    assert n >= 12, "글에서 수정 코드를 %d개밖에 못 찾았다" % n
    return src


def check(server_file, cwd):
    srv = subprocess.Popen([sys.executable, server_file], cwd=cwd, env=ENV,
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(1.5)
        out = subprocess.run([sys.executable, "check.py", "all"], cwd=GAME, env=ENV,
                             capture_output=True, text=True, encoding="utf-8").stdout
    finally:
        srv.kill()
        srv.wait()
    return out


before = check("server.py", GAME)
assert before.count("아직 취약") == 14 and "14개 중 0개 통과" in before, before
with tempfile.TemporaryDirectory() as d:
    fixed = os.path.join(d, "server.py")
    open(fixed, "w", encoding="utf-8").write(patched())
    after = check(fixed, d)
    if "--show" in sys.argv:
        print(open(fixed, encoding="utf-8").read())
assert "14개 중 14개 통과" in after, after
print("원본: 14개 전부 아직 취약 / 글의 수정 코드 적용: 14개 전부 통과")
