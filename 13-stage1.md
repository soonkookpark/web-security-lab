---
layout: default
title: 1단계 상세 — 기초 체력 12주
order: 13
group: ref
summary: 웹 12주 다음 단계. 리눅스 명령줄, 네트워크, 패킷, TLS, 실습실 만들기를 주마다 개념·따라 하기·확인 질문으로 풀었다.
---

[전체 학습 지도](11-roadmap.html)의 1단계를 주 단위로 풀어 쓴 글이다. 웹 12주에서는 브라우저와 서버가 주고받는 **요청**을 봤다. 이번에는 그 요청이 실려 가는 **길**을 본다. 운영체제와 네트워크다.

이 단계가 필요한 이유는 뒤 단계에서 드러난다. 3단계(서버와 통신하는 프로그램)는 패킷을 읽을 줄 알아야 하고, 4단계(서버 점검)는 리눅스 권한을 알아야 하고, 7단계(컨테이너)는 격리된 네트워크를 만들 줄 알아야 한다. 전부 여기서 배운다.

한 주에 6~8시간, 12주다. 주마다 순서는 같다.

- **개념**: 이번 주에 알아야 할 것과 보안에서 왜 중요한지.
- **따라 하기**: 그대로 복사해 실행할 명령과 코드.
- **확인 질문**: 답을 내 말로 적는다. 못 적으면 그 주를 다시 한다.

> 이 글의 명령은 전부 내 PC 안에서만 동작한다. 주소는 `localhost`(127.0.0.1)만 쓴다. 남의 서버나 공유기, 회사 네트워크를 대상으로 같은 명령을 쓰지 않는다. 특히 5주차의 포트 확인과 7주차의 패킷 보기는 **내 컴퓨터의 내 통신**에만 쓴다.
{: .warn}

## 12주 지도

| 주 | 주제 | 끝나면 할 수 있는 일 |
|---|---|---|
| 1 | 실습실 만들기 | 내 PC에 리눅스를 띄우고 터미널로 들어간다 |
| 2 | 파일과 권한 | `rwx`를 읽고 누가 무엇을 할 수 있는지 말한다 |
| 3 | 프로세스와 파이프 | 돌고 있는 프로그램을 찾고, 명령을 이어 붙여 원하는 줄을 뽑는다 |
| 4 | 셸 스크립트 | 반복하는 일을 스크립트로 만든다 |
| 5 | IP와 포트 | 내 PC에서 열려 있는 포트와 그 주인을 찾는다 |
| 6 | TCP를 직접 | 소켓으로 서버와 클라이언트를 만들어 글자를 주고받는다 |
| 7 | 패킷 보기 | 내가 보낸 글자를 패킷에서 찾는다 |
| 8 | DNS | 이름이 주소로 바뀌는 과정을 따라간다 |
| 9 | HTTP를 손으로 | 브라우저 없이 요청을 한 글자씩 써서 보낸다 |
| 10 | TLS | 암호화하면 패킷에서 무엇이 사라지는지 확인한다 |
| 11 | Python 도구와 Git | 내 서버를 점검하는 작은 도구를 만들고 기록을 남긴다 |
| 12 | 격리된 실습망과 종합 | 밖으로 나가지 않는 네트워크를 만들고 전체를 설명한다 |

## 1주 — 실습실 만들기

**개념**: 보안 공부에는 "망가뜨려도 되는 컴퓨터"가 필요하다. 내 PC 안에 리눅스를 하나 더 띄워 그 역할을 맡긴다. Windows에서는 WSL이 가장 쉽다. WSL은 Windows 안에서 도는 진짜 리눅스다.

서버의 대부분은 리눅스다. 그래서 공격도 방어도 리눅스 명령줄에서 일어난다. 마우스 없이 글자로만 컴퓨터를 다루는 데 익숙해지는 것이 첫 주의 목표다.

**따라 하기**

1. 시작 메뉴에서 PowerShell을 **관리자 권한으로** 열고 실행한다. 끝나면 재부팅한다.

   ```text
   wsl --install
   ```

2. 재부팅하면 Ubuntu 창이 뜬다. 사용자 이름과 비밀번호를 정한다. 이 비밀번호는 `sudo`를 쓸 때 묻는다.
3. 패키지 목록을 새로 받고 이번 단계에 쓸 도구를 설치한다.

   ```bash
   sudo apt update
   sudo apt install -y python3 curl netcat-openbsd tcpdump dnsutils openssl git
   ```

4. 돌아다녀 본다.

   ```bash
   pwd            # 지금 있는 폴더
   ls -la         # 숨은 파일까지 자세히
   cd /           # 맨 위 폴더로
   ls
   cd ~           # 내 홈 폴더로
   mkdir lab && cd lab
   echo "첫 파일" > a.txt
   cat a.txt
   man ls         # 설명서. q로 나온다
   ```

5. `Tab`(자동 완성), `↑`(이전 명령), `Ctrl+C`(멈추기), `Ctrl+R`(이전 명령 찾기)을 각각 다섯 번씩 써 본다.

**확인 질문**
- `/`, `~`, `.`, `..`은 각각 무엇을 가리키는가?
- `/etc`, `/var/log`, `/home`, `/tmp`에는 보통 무엇이 있는가? 직접 `ls`로 보고 적는다.
- `sudo`를 붙이면 무엇이 달라지는가? 왜 평소에는 붙이지 않는가?

**연습장**: [OverTheWire Bandit](https://overthewire.org/wargames/bandit/) 0~5단계. 명령줄 연습용으로 공개된 곳이다.

## 2주 — 파일과 권한

**개념**: 리눅스의 보안은 "누가 이 파일에 무엇을 할 수 있는가"에서 시작한다. 파일마다 주인, 그룹, 그 밖의 사람에 대해 읽기(`r`)·쓰기(`w`)·실행(`x`)이 정해져 있다.

웹 4주차의 인가와 같은 질문이다. 그때는 "이 주문을 이 사용자가 봐도 되는가"였고, 지금은 "이 파일을 이 계정이 읽어도 되는가"다. 서버 사고의 상당수는 비밀 값이 든 파일을 아무나 읽을 수 있게 둔 데서 난다.

**따라 하기**

```bash
cd ~/lab
echo "비밀 값" > secret.txt
ls -l secret.txt
```

`-rw-r--r-- 1 나 나 ...`처럼 나온다. 맨 앞 열 글자를 읽는다.

| 자리 | 뜻 |
|---|---|
| 1번째 | 종류. `-`는 파일, `d`는 폴더, `l`은 링크 |
| 2~4번째 | 주인의 권한 |
| 5~7번째 | 그룹의 권한 |
| 8~10번째 | 그 밖의 모든 사람의 권한 |

지금은 "그 밖의 모든 사람"도 읽을 수 있다. 주인만 읽고 쓰게 바꾼다.

```bash
chmod 600 secret.txt
ls -l secret.txt
```

숫자는 `r=4, w=2, x=1`을 더한 값이다. `600`은 주인 `rw-`, 그룹 `---`, 나머지 `---`다.

다른 사용자를 만들어 정말 못 읽는지 확인한다.

```bash
sudo adduser --disabled-password --gecos "" guest1
sudo -u guest1 cat /home/$USER/lab/secret.txt     # 거부되어야 한다
chmod 644 secret.txt
sudo -u guest1 cat /home/$USER/lab/secret.txt     # 여전히 거부된다면 이유를 찾는다
ls -ld ~ ~/lab
```

마지막 줄이 힌트다. 파일을 읽으려면 그 파일까지 가는 **폴더들**에도 들어갈 권한(`x`)이 있어야 한다.

실행 권한도 본다.

```bash
printf '#!/bin/bash\necho 실행됨\n' > run.sh
./run.sh            # 거부된다
chmod +x run.sh
./run.sh
```

**확인 질문**
- `755`, `644`, `600`, `700`을 각각 글자(`rwx`)로 옮긴다. 각각 어떤 파일에 어울리는가?
- 폴더에서 `r`과 `x`는 각각 무슨 뜻인가? 둘 중 하나만 있으면 어떻게 되는가? 직접 해 본다.
- 서버의 설정 파일에 DB 비밀번호가 들어 있다. 권한을 무엇으로 두겠는가? 이유는?
- `chmod 777`을 "일단 되게 하려고" 쓰면 안 되는 이유를 설명한다.

## 3주 — 프로세스와 파이프

**개념**: 돌고 있는 프로그램 하나하나가 프로세스다. 프로세스마다 "어느 계정으로 도는가"가 정해져 있고, 그 계정의 권한만큼만 일한다. 서버가 뚫렸을 때 피해 크기를 정하는 것이 이 값이다. 웹 서버가 관리자(`root`)로 돌고 있었다면 뚫은 사람도 관리자가 된다.

파이프(`|`)는 한 명령의 출력을 다음 명령의 입력으로 넘긴다. 로그 수만 줄에서 필요한 몇 줄을 뽑을 때 쓴다. 8단계(탐지)의 기초 기술이다.

**따라 하기**

```bash
ps aux | head -20          # 돌고 있는 프로세스. 첫 열이 계정
ps aux | grep python       # python이 들어간 줄만
python3 -m http.server 8000 &     # 뒤에서 서버 하나 띄우기
ps aux | grep http.server         # 누구 계정으로 도는가
kill %1                           # 끄기
```

연습용 로그를 만들어 뽑아 본다.

```bash
cd ~/lab
for i in $(seq 1 200); do
  echo "2026-12-14 10:$((i%60)):00 user=$((i%7)) action=login result=$([ $((i%5)) -eq 0 ] && echo fail || echo ok)"
done > app.log

wc -l app.log                                   # 몇 줄인가
grep "result=fail" app.log | head               # 실패한 줄만
grep -c "result=fail" app.log                   # 실패가 몇 번인가
grep "result=fail" app.log | awk '{print $3}' | sort | uniq -c | sort -rn
```

마지막 줄을 조각내서 이해한다. `|` 하나씩 끊어 실행하고 출력이 어떻게 바뀌는지 본다.

**확인 질문**
- `grep`, `awk '{print $3}'`, `sort`, `uniq -c`, `sort -rn`은 각각 무슨 일을 하는가?
- 마지막 명령의 결과를 한 문장으로 말한다. ("어느 사용자가 로그인에 가장 많이 실패했는가.")
- `>`와 `>>`와 `|`의 차이는?
- 웹 서버를 `root`로 돌리지 않는 이유를 설명한다.

## 4주 — 셸 스크립트

**개념**: 같은 명령을 세 번 쳤으면 스크립트로 만든다. 점검은 반복이다. 손으로 하면 빠뜨리고, 스크립트로 하면 매번 같은 것을 본다.

**따라 하기**: 2주차에 배운 것으로 "권한이 너무 열린 파일 찾기" 점검을 만든다.

```bash
cd ~/lab
cat > check-perm.sh <<'EOF'
#!/bin/bash
# 쓰는 법: ./check-perm.sh 폴더
# 누구나 쓸 수 있는 파일과, 이름에 secret·key·env가 들어가는데 남이 읽을 수 있는 파일을 찾는다
dir="${1:-.}"

echo "== 누구나 쓸 수 있는 파일 =="
find "$dir" -type f -perm -o+w 2>/dev/null

echo "== 남이 읽을 수 있는 비밀 파일 =="
find "$dir" -type f \( -name '*secret*' -o -name '*key*' -o -name '*.env' \) -perm -o+r 2>/dev/null
EOF
chmod +x check-perm.sh

touch open.txt my.key .env && chmod 666 open.txt && chmod 644 my.key .env
./check-perm.sh .
```

찾은 파일의 권한을 고치고 다시 돌려 아무것도 안 나오는지 확인한다. 웹 과정의 "막기 → 판정"과 같은 순서다.

**해 볼 것**
- 3주차의 실패 횟수 세기를 스크립트(`fail-count.sh 파일이름`)로 만든다.
- 실패가 10번을 넘는 사용자가 있으면 `경고:`를 붙여 출력하게 고친다(`if`를 쓴다).

**확인 질문**
- `"$dir"`에 따옴표를 빼면 어떤 폴더 이름에서 문제가 생기는가? 공백이 든 폴더로 직접 해 본다.
- `2>/dev/null`은 무엇을 버리는가?
- 스크립트 첫 줄 `#!/bin/bash`는 무슨 뜻인가?

## 5주 — IP와 포트

**개념**: 네트워크에서 컴퓨터는 IP 주소로, 그 안의 프로그램은 포트 번호로 구분한다. 주소가 건물이면 포트는 호수다. `127.0.0.1`(localhost)은 "내 자신"을 가리키는 특별한 주소다.

서버 프로그램은 포트를 **연다**(listen). 열 때 "어느 주소에서 받을지"를 정한다. 이 차이가 보안에서 크다.

| 여는 주소 | 누가 들어올 수 있나 |
|---|---|
| `127.0.0.1` | 이 컴퓨터 안의 프로그램만 |
| `0.0.0.0` | 이 컴퓨터에 닿을 수 있는 모두 |

개발 중인 서버나 DB를 `0.0.0.0`으로 열어 두었다가 밖에서 들어오는 사고가 흔하다. 이 블로그의 `local/kit.js`가 `127.0.0.1`에만 여는 이유다.

**따라 하기**

```bash
ip addr                       # 내 주소들. lo가 127.0.0.1
ss -tlnp                      # 지금 열려 있는 TCP 포트와 주인 프로세스
python3 -m http.server 8000 --bind 127.0.0.1 &
ss -tlnp | grep 8000          # Local Address 열을 본다
kill %1
python3 -m http.server 8000 &         # --bind 없이
ss -tlnp | grep 8000                  # 무엇이 달라졌는가
kill %1
```

Windows 쪽도 본다. PowerShell에서 실행한다.

```text
netstat -ano | findstr LISTENING
```

**해 볼 것**: 내 PC에서 열려 있는 포트를 전부 적고, 포트마다 어떤 프로그램인지, `127.0.0.1`인지 `0.0.0.0`인지 표로 만든다. 모르는 프로그램이 있으면 무엇인지 찾아본다.

**확인 질문**
- `127.0.0.1:8000`과 `0.0.0.0:8000`의 차이를 설명한다.
- 잘 알려진 포트 22, 53, 80, 443, 3306, 5432는 각각 무엇인가?
- DB 포트가 `0.0.0.0`으로 열려 있는 서버를 발견했다. 무엇이 문제이고 어떻게 고치는가?

## 6주 — TCP를 직접

**개념**: HTTP도 WebSocket도 TCP 위에서 돈다. TCP는 두 프로그램 사이에 "순서대로, 빠짐없이 도착하는 글자 통로"를 만들어 준다. 그 이상은 하지 않는다. 누가 보냈는지 확인하지 않고, 내용을 숨기지도 않고, 메시지가 어디서 끝나는지도 알려 주지 않는다.

이 주에 만드는 작은 서버는 3단계에서 "일부러 취약한 게임 서버"로 자란다.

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

터미널 두 개를 연다. 한쪽에서 `python3 server.py`, 다른 쪽에서 `python3 client.py`를 실행한다.

이번에는 프로그램 없이 손으로 붙는다.

```bash
nc 127.0.0.1 9000
```

아무 글자나 치고 Enter를 누른다. 서버는 이것이 `client.py`인지 사람 손인지 구분하지 못한다.

**해 볼 것**
- `client.py`에서 `sendall`을 두 번 연달아 부르고 `recv`는 한 번만 한다. 서버의 "받음:"이 한 번에 붙어서 찍히는지, 따로 찍히는지 본다. 여러 번 해 본다.
- 서버를 켜 두고 클라이언트 두 개를 동시에 붙인다. 두 번째는 어떻게 되는가? 왜 그런가?

**확인 질문**
- 서버는 상대가 "공식 클라이언트"인지 알 방법이 있는가? 이것이 웹 1주차의 어떤 문장과 같은가?
- TCP는 메시지의 경계를 지켜 주는가? 그렇지 않다면 프로그램은 "여기까지가 메시지 하나"를 어떻게 정해야 할까? 방법 두 가지를 생각해 적는다.
- `score=100`을 `score=999999`로 바꿔 보내는 데 필요한 것은 무엇인가?

## 7주 — 패킷 보기

**개념**: 네트워크를 지나는 데이터는 패킷이라는 작은 묶음으로 나뉘어 간다. 패킷을 볼 수 있는 자리에 있는 사람은 암호화되지 않은 내용을 그대로 읽는다. 같은 와이파이, 중간의 장비, 그 컴퓨터 자신이 그런 자리다.

이번 주에는 내 통신을 내가 본다. "평문은 보인다"를 눈으로 확인하는 주다.

**따라 하기**: 터미널 세 개를 쓴다.

```bash
# 터미널 1: 내 PC 안의 통신(lo) 중 9000번 포트만 글자로 보여 준다
sudo tcpdump -i lo -A -n port 9000
```

```bash
# 터미널 2
python3 server.py
```

```bash
# 터미널 3
python3 client.py
```

터미널 1에 쏟아진 것을 읽는다.

1. 맨 앞 세 줄을 찾는다. 깃발이 `[S]`, `[S.]`, `[.]`이다. 연결을 여는 **3방향 악수**다.
2. `[P.]`가 붙은 줄 아래에서 `score=100`을 찾는다. 글자가 그대로 보인다.
3. 끝의 `[F.]`를 찾는다. 연결을 닫는 인사다.
4. 줄마다 `127.0.0.1.어떤숫자 > 127.0.0.1.9000`이 있다. 앞의 숫자는 클라이언트가 임시로 받은 포트다.

Windows에서 그림으로 보고 싶으면 [Wireshark](https://www.wireshark.org/)를 설치하고 "Adapter for loopback traffic capture"를 골라 `tcp.port == 9000`으로 걸러 본다.

**해 볼 것**
- `client.py`가 보내는 글자를 바꿔 패킷에서 다시 찾는다.
- 웹 과정의 `local` 서버를 켜고 `sudo tcpdump -i lo -A -n port 3000`으로 로그인 요청을 잡는다. 비밀번호가 보이는가? 쿠키는?

**확인 질문**
- 패킷에서 본 것 중 암호화가 필요한 것을 전부 적는다.
- 3방향 악수의 세 걸음을 각각 한 문장으로 설명한다.
- 카페 와이파이에서 `http://` 사이트에 로그인하면 안 되는 이유를 이번 주에 본 것으로 설명한다.

## 8주 — DNS

**개념**: 사람은 이름(`example.com`)을 쓰고 컴퓨터는 주소(숫자)를 쓴다. 이름을 주소로 바꿔 주는 것이 DNS다. 브라우저가 가장 먼저 하는 일이 이것이다.

DNS가 틀린 답을 주면 사용자는 주소창에 맞는 이름을 치고도 엉뚱한 서버로 간다. 그래서 다음 주와 그다음 주에 볼 TLS 인증서가 필요하다. 인증서는 "이 서버가 정말 그 이름의 주인인가"를 확인한다.

**따라 하기**

```bash
dig example.com                # ANSWER SECTION의 A 레코드가 주소다
dig example.com AAAA           # IPv6 주소
dig example.com MX             # 메일 서버
dig example.com NS             # 이 이름을 책임지는 DNS 서버
dig +trace example.com         # 맨 위(루트)부터 따라 내려가는 과정
cat /etc/resolv.conf           # 내 PC가 물어보는 DNS 서버
cat /etc/hosts                 # DNS보다 먼저 보는 이름표
```

`/etc/hosts`에 이름을 하나 넣어 본다. DNS가 다른 답을 주면 무슨 일이 생기는지 내 PC 안에서 안전하게 볼 수 있다.

```bash
echo "127.0.0.1 my-practice.test" | sudo tee -a /etc/hosts
python3 -m http.server 8000 --bind 127.0.0.1 &
curl http://my-practice.test:8000/
kill %1
```

`my-practice.test`라는 이름이 내 PC를 가리키게 됐다. 끝나면 `sudo nano /etc/hosts`로 그 줄을 지운다.

**확인 질문**
- `dig +trace`의 출력에서 질문이 몇 단계를 거쳤는가? 단계마다 누가 답했는가?
- A, AAAA, MX, NS, CNAME, TXT 레코드는 각각 무엇을 담는가?
- 누가 `/etc/hosts`를 고칠 수 있다면 무슨 일을 할 수 있는가? 그 파일의 권한을 `ls -l`로 보고 2주차에 배운 것으로 설명한다.
- DNS 답은 암호화되어 오는가? 7주차의 방법으로 53번 포트를 잡아 확인한다(`sudo tcpdump -i any -n port 53`을 켜고 `dig`를 실행).

## 9주 — HTTP를 손으로

**개념**: HTTP 요청은 그냥 글자다. 웹 1주차에서 "브라우저 화면과 서버가 받는 요청은 별개"라고 했다. 이번 주에는 브라우저 없이 그 글자를 직접 써서 보낸다. 요청을 만드는 데 브라우저가 필요 없다는 것이 손에 잡힌다.

**따라 하기**: 웹 과정의 `local` 서버를 켜 둔다(`node server.js`). WSL에서 Windows의 서버에 붙지 못하면 WSL 안에서 같은 폴더를 받아 켠다.

먼저 `curl`이 실제로 보내는 글자를 본다.

```bash
curl -v http://localhost:3000/api/me
```

`>`로 시작하는 줄이 보낸 요청, `<`로 시작하는 줄이 받은 응답이다. 이제 같은 것을 손으로 쓴다.

```bash
printf 'GET /api/me HTTP/1.1\r\nHost: localhost:3000\r\nConnection: close\r\n\r\n' | nc localhost 3000
```

`401`이 온다. 로그인하고 쿠키를 받아 다시 보낸다.

```bash
curl -i -c jar.txt -H 'content-type: application/json' \
  -d '{"username":"alice","password":"alice-pass"}' http://localhost:3000/api/login
cat jar.txt                                   # 받은 쿠키
curl -b jar.txt http://localhost:3000/api/me   # 쿠키를 붙여 다시
```

쿠키 값을 복사해 손으로 쓴 요청에 넣는다.

```bash
printf 'GET /api/me HTTP/1.1\r\nHost: localhost:3000\r\nCookie: sid=여기에_값\r\nConnection: close\r\n\r\n' | nc localhost 3000
```

앨리스의 정보가 온다. 서버는 이 요청이 브라우저에서 왔는지 `printf`에서 왔는지 모른다.

**해 볼 것**
- 요청에서 `Host` 줄을 빼고 보낸다. 무엇이 오는가?
- 빈 줄(`\r\n\r\n`)을 하나만(`\r\n`) 보낸다. 서버가 어떻게 하는가? 왜 그런가?
- 웹 4주차의 주문 조회(`/api/orders/1002`)를 `curl`로 다시 한다. 브라우저 실습과 결과가 같은가?

**확인 질문**
- 요청의 세 부분(시작 줄, 헤더, 본문)을 손으로 쓴 요청에서 가리킨다.
- 헤더와 본문은 무엇으로 구분하는가?
- "프론트에서 버튼을 숨겼으니 안전하다"가 틀린 이유를 이번 주에 한 일로 설명한다.

## 10주 — TLS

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

이제 6주차 서버에 TLS를 씌운다. 연습용 인증서를 직접 만든다.

```bash
cd ~/lab
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem \
  -days 7 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
chmod 600 key.pem          # 개인 키는 주인만 읽는다 (2주차)
```

`server_tls.py`를 만든다. `server.py`를 복사하고 `srv.listen()` 아래에 세 줄을 넣는다.

```python
import ssl
ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain("cert.pem", "key.pem")
srv = ctx.wrap_socket(srv, server_side=True)
```

`client_tls.py`를 만든다. `client.py`의 연결 부분을 이렇게 바꾼다.

```python
import socket, ssl

ctx = ssl.create_default_context(cafile="cert.pem")   # 이 인증서만 믿는다
with socket.create_connection(("127.0.0.1", 9000)) as raw:
    with ctx.wrap_socket(raw, server_hostname="localhost") as s:
        s.sendall("score=100\n".encode("utf-8"))
        print(s.recv(1024).decode("utf-8"))
```

7주차처럼 `sudo tcpdump -i lo -A -n port 9000`을 켜고 실행한다. `score=100`을 찾아본다. 없다.

**해 볼 것**
- 패킷에서 여전히 보이는 것을 적는다. 주소, 포트, 주고받은 양, 시각.
- `client_tls.py`에서 `cafile="cert.pem"`을 지우고 실행한다. 오류가 난다. 무엇을 확인하다가 실패했다고 하는가?
- `server_hostname="localhost"`를 다른 이름으로 바꾼다. 무엇이 실패하는가?
- 오류를 없애려고 검증을 끄는 코드(`verify=False` 같은 것)를 인터넷에서 흔히 본다. 그렇게 하면 표의 세 가지 중 무엇을 잃는가?

**확인 질문**
- TLS를 씌우기 전과 후에 패킷에서 보이는 것을 표로 비교한다.
- 인증서는 무엇을 증명하는가? 누가 그것을 보증하는가?
- 개인 키(`key.pem`)가 새면 무슨 일이 생기는가?
- "HTTPS니까 안전하다"는 말에서 맞는 부분과 틀린 부분을 나눠 적는다.

## 11주 — Python 도구와 Git

**개념**: 점검하는 사람은 도구를 쓰기만 하지 않고 만든다. 큰 도구가 필요한 것은 아니다. 내 서버에 정해진 요청을 보내고 응답이 기대와 같은지 보는 스무 줄이면 된다. 웹 과정의 `check.js`가 하는 일이 그것이다.

기록은 Git으로 남긴다. 무엇을 언제 바꿨는지가 남아야 나중에 "언제부터 뚫려 있었나"에 답할 수 있다.

**따라 하기**: 웹 과정의 `local` 서버를 켜 두고 `~/lab/probe.py`를 만든다. 설치 없이 기본 라이브러리만 쓴다.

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

실행한다. 원본 서버라면 마지막 줄이 실패한다. 웹 4주차의 정답대로 서버를 고치고 다시 돌려 통과로 바뀌는지 본다.

Git으로 남긴다.

```bash
cd ~/lab
git init
printf 'key.pem\n*.log\njar.txt\n' > .gitignore     # 비밀과 찌꺼기는 올리지 않는다
git add .
git commit -m "1단계 실습 도구"
git log --oneline
```

**해 볼 것**
- 검사를 다섯 개 더한다. 웹 과정의 판정 중에서 골라 같은 것을 Python으로 옮긴다.
- `.gitignore`에 `key.pem`을 넣기 **전에** 커밋했다고 치자. 나중에 파일을 지우면 끝인가? `git log -p`로 지난 기록에 무엇이 남는지 연습용 파일로 확인한다.

**확인 질문**
- 손으로 하는 점검과 스크립트 점검의 차이를 적는다.
- 비밀 값을 Git에 한 번 올렸다. 해야 할 일을 순서대로 적는다. (힌트: 지우기보다 먼저 할 일이 있다.)
- `BASE`를 남의 주소로 바꾸면 안 되는 이유를 [준비 글의 실습 약속](w00-setup.html)으로 설명한다.

## 12주 — 격리된 실습망과 종합

**개념**: 뒤 단계에서는 일부러 취약한 프로그램을 돌린다. 그런 것은 인터넷에 닿지 않는 망 안에서만 돌려야 한다. Docker로 "밖으로 나가지 못하는 네트워크"를 만든다.

**따라 하기**: [Docker Desktop](https://www.docker.com/products/docker-desktop/)을 설치하고 설정에서 WSL 연동을 켠다.

```bash
docker network create --internal lab-net        # --internal: 밖으로 나가는 길이 없다
docker run -d --name web --network lab-net python:3-alpine python -m http.server 8000
docker run --rm --network lab-net alpine wget -qO- http://web:8000/ | head -5     # 망 안에서는 닿는다
docker run --rm --network lab-net alpine wget -T 5 -qO- http://example.com/       # 밖으로는 못 나간다
```

마지막 줄이 실패해야 성공이다. 정리한다.

```bash
docker rm -f web
docker network rm lab-net
```

**종합 과제**: 종이 한 장에 그림 없이 글로 쓴다.

> 브라우저 주소창에 `https://example.com/`을 치고 Enter를 누르면 응답이 화면에 뜰 때까지 무슨 일이 일어나는가.

들어가야 할 것은 이렇다. 이름을 주소로 바꾸기(8주), 주소와 포트로 연결 열기(5·6주), 3방향 악수(7주), TLS로 상대 확인과 암호화(10주), HTTP 요청과 응답의 글자(9주), 연결 닫기. 단계마다 "여기서 공격자가 끼어들 수 있다면 무엇을 할 수 있고, 무엇이 그것을 막는가"를 한 줄씩 붙인다.

**확인 질문**
- `--internal`을 빼면 무엇이 달라지는가?
- 취약한 실습 프로그램을 `0.0.0.0`으로 열어 두면 안 되는 이유를 5주차로 설명한다.
- 1~11주의 확인 질문 중 지금도 답하지 못하는 것을 골라 그 주를 다시 한다.

## 1단계 완료 기준

- 종합 과제를 아무것도 보지 않고 쓴다.
- `~/lab`에 직접 만든 것이 있다. 권한 점검 스크립트, TCP 서버와 클라이언트, TLS 판, `probe.py`.
- 내 PC의 열린 포트 표가 있고, 모르는 항목이 없다.
- [OverTheWire Bandit](https://overthewire.org/wargames/bandit/)을 15단계까지 풀었다.

다 됐으면 [전체 학습 지도](11-roadmap.html)의 2단계(웹 심화)나 3단계(서버와 통신하는 프로그램)로 간다. 6주차의 `server.py`는 3단계에서 그대로 이어 쓴다.

## 더 읽을 곳

- [MDN: HTTP 개요](https://developer.mozilla.org/ko/docs/Web/HTTP/Guides/Overview)
- [MDN: 웹은 어떻게 동작하는가](https://developer.mozilla.org/ko/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works)
- [Python 공식 문서: socket](https://docs.python.org/ko/3/library/socket.html), [ssl](https://docs.python.org/ko/3/library/ssl.html)
- [picoCTF](https://picoctf.org/): 입문 문제 모음
