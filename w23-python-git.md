---
layout: default
title: Python 도구와 Git
order: 23
group: course
summary: 내 서버를 점검하는 작은 도구를 만들고 기록을 남긴다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: 점검하는 사람은 도구를 쓰기만 하지 않고 만든다. 큰 도구가 필요한 것은 아니다. 내 서버에 정해진 요청을 보내고 응답이 기대와 같은지 보는 스무 줄이면 된다. 웹 과정의 `check.js`가 하는 일이 그것이다.

기록은 Git으로 남긴다. 무엇을 언제 바꿨는지가 남아야 나중에 "언제부터 뚫려 있었나"에 답할 수 있다.

**따라 하기**: 터미널 하나에서 WSL 안의 `local` 서버를 켜 둔다(`cd ~/lab/web-security-lab/local && node server.js`). 다른 터미널에서 `~/lab/probe.py`를 만든다. 설치 없이 기본 라이브러리만 쓴다.

```python
import json
import urllib.request
from http.cookiejar import CookieJar

BASE = "http://localhost:3000"      # 내 PC의 내 서버만 본다
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))

def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method,
                                 headers={"content-type": "application/json"})
    try:
        with opener.open(req) as r:
            return r.status, r.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()

checks = []
def expect(name, got, want):
    ok = got == want
    checks.append(ok)
    print(("통과" if ok else "실패"), "-", name, f"(받음 {got}, 기대 {want})")

expect("로그인 전 /api/me는 401", call("GET", "/api/me")[0], 401)
expect("로그인은 200", call("POST", "/api/login", {"username": "alice", "password": "alice-pass"})[0], 200)
expect("내 주문은 200", call("GET", "/api/orders/1001")[0], 200)
expect("남의 주문은 404", call("GET", "/api/orders/1002")[0], 404)

print(f"{sum(checks)}/{len(checks)} 통과")
```

`python3 probe.py`로 실행한다. 원본 서버라면 "남의 주문은 404" 줄이 실패하고 마지막 줄은 `3/4 통과`다. 웹 4주차의 정답대로 서버를 고치고 다시 돌려 통과로 바뀌는지 본다.

Git으로 남긴다.

```bash
cd ~/lab
git init
git config user.name "내 이름"              # 이 폴더에서만 쓰는 이름표. 영어로 써도 된다
git config user.email "me@example.com"      # 아무 주소나 된다(이 폴더 밖으로 나가지 않는다)
printf '*.pem\n*.key\nsecret.txt\n.env\n*.log\njar.txt\nweb-security-lab/\n' > .gitignore   # 비밀과 찌꺼기는 올리지 않는다
git add .
git status --short                           # 올라갈 목록. secret.txt, my.key, .env가 없어야 한다
git commit -m "1단계 실습 도구"
git log --oneline
```

`web-security-lab/`은 13주차에 받은 실습 서버 복사본이라 따로 기록하지 않는다.

## 해 볼 것

- 검사를 다섯 개 더한다. 웹 과정의 판정 중에서 골라 같은 것을 Python으로 옮긴다.
- `.gitignore`에 `key.pem`을 넣기 **전에** 커밋했다고 치자. 나중에 파일을 지우면 끝인가? `git log -p`로 지난 기록에 무엇이 남는지 연습용 파일로 확인한다.

## 확인 질문

- 손으로 하는 점검과 스크립트 점검의 차이를 적는다.
- 비밀 값을 Git에 한 번 올렸다. 해야 할 일을 순서대로 적는다. (힌트: 지우기보다 먼저 할 일이 있다.)
- `BASE`를 남의 주소로 바꾸면 안 되는 이유를 [준비 글의 실습 약속](w00-setup.html)으로 설명한다.
