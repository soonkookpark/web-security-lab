---
layout: default
title: TLS와 인증서 검증
order: 32
group: course
summary: 게임 통신에 TLS를 씌우고, 클라이언트가 인증서를 검증하지 않으면 무엇을 잃는지 확인한다.
---

> 이 글의 실습은 내 PC(`localhost`)의 내 서버에만 한다. 남의 게임, 남의 앱, 남의 서버에는 같은 일을 하지 않는다. 25~36주 전체 안내는 [3단계 안내](14-stage3.html)에 있다.
{: .warn}

**개념**: 지금까지의 통신은 전부 글자 그대로 나갔다. 같은 망에 있는 누구든 비밀번호와 토큰을 읽을 수 있다. 22주차에 배운 TLS를 게임에 씌운다.

TLS가 주는 것은 셋이었다. 남이 읽지 못한다, 남이 바꾸지 못한다, 상대가 진짜 그 서버다. 셋째는 **클라이언트가 인증서를 검증할 때만** 성립한다. 검증을 끄면 암호화는 되지만 누구와 암호화하고 있는지 모른다. 중간에 낀 가짜 서버와 암호화된 대화를 하게 된다.

프로그램에서 자주 보는 실수가 이것이다. 개발 중에 인증서 오류가 나자 검증을 꺼 버리고 그대로 내보낸다. 오류는 사라지지만 TLS의 절반이 같이 사라진다.

**인증서 고정**은 한 걸음 더 간다. "보증 기관이 서명한 아무 인증서"가 아니라 "우리 서버의 이 인증서(또는 이 공개 키)"만 믿는다. 이번 주 실습이 사실상 그 방식이다. 클라이언트가 `cert.pem` 하나만 믿는다. 단, 인증서를 바꿀 때 클라이언트도 함께 바꿔야 한다는 운영 부담이 생긴다.

그리고 TLS가 주지 **않는** 것. 클라이언트의 주인은 막지 못한다. 28~31주차에 고친 것은 TLS를 씌워도 전부 그대로 필요하다.

## 따라 하기

22주차처럼 연습용 인증서를 만든다. 이 명령은 WSL(Ubuntu) 터미널에서 친다. Git Bash에서는 `-subj "/CN=localhost"`가 경로로 바뀌어 실패한다(그때는 명령 앞에 `MSYS_NO_PATHCONV=1`을 붙인다).

```bash
cd ~/lab/game
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem \
  -days 7 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
chmod 600 key.pem
```

서버와 클라이언트는 환경 변수로 인증서 위치를 받게 돼 있다. `server.py`의 `load_tls`·`finish_request`와 `proto.py`의 `connect`를 읽어 본다. 22주차의 코드와 같다.

```bash
GAME_CERT=cert.pem GAME_KEY=key.pem python3 server.py
```

인증서 파일이 없거나 틀리면 서버가 켜질 때 바로 이유를 알려 주고 멈춘다. 켜지면 `(TLS)`라고 찍힌다.

```bash
GAME_CERT=cert.pem python3 client.py
```

`sudo tcpdump -i lo -A -n port 9100`을 켜고 로그인한다. 비밀번호가 보이지 않는다.

판정도 같은 방법으로 돌린다.

```bash
GAME_CERT=cert.pem python3 check.py all
```

`GAME_CERT` 없이 돌리면 평문으로 말을 걸어서 서버가 끊고, 판정은 "오류"와 이유를 찍는다. 반대로 평문 서버에 `GAME_CERT`를 주고 돌려도 같다.

이제 가짜 서버를 세워 본다. 서버를 끄고, 다른 인증서를 만들어 그것으로 켠다.

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout fake-key.pem -out fake-cert.pem \
  -days 7 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
GAME_CERT=fake-cert.pem GAME_KEY=fake-key.pem python3 server.py
```

클라이언트는 여전히 `cert.pem`만 믿는다.

```bash
GAME_CERT=cert.pem python3 client.py
```

`CERTIFICATE_VERIFY_FAILED`로 멈춘다. 이름도 `localhost`로 같고 암호화도 되지만, 믿기로 한 인증서가 아니어서 거절했다. 이것이 검증이 하는 일이다.

## 해 볼 것

- 검증을 끄면 어떻게 되는지 본다. `proto.py`의 `connect`에서 `ctx`를 만든 다음 줄에 `ctx.check_hostname = False`와 `ctx.verify_mode = ssl.CERT_NONE`을 넣고 가짜 서버에 붙는다. 아무 경고 없이 붙고, 비밀번호가 가짜 서버로 간다. **확인한 뒤 두 줄을 반드시 지운다.**
- 내가 쓴 코드나 설정에서 `verify=False`, `CERT_NONE`, `rejectUnauthorized: false`, `--insecure`, `-k`를 찾아본다. 있다면 왜 넣었는지, 지금도 필요한지 적는다.
- 실험이 끝나면 `fake-*.pem`을 지우고 진짜 인증서로 서버를 다시 켠다.

<details class="answer" markdown="1">
<summary>해설</summary>

- **검증 끄기**: `ctx.check_hostname = False`를 먼저, `ctx.verify_mode = ssl.CERT_NONE`을 그 다음에 넣는다(순서가 바뀌면 오류가 난다). 가짜 서버에 붙으면 `CERTIFICATE_VERIFY_FAILED` 없이 그냥 연결되고 경고도 없다. 로그인하면 가짜 서버 터미널에 `받음:` 줄로 비밀번호가 찍힌다. 암호화는 됐지만 상대가 누군지 확인하지 않아서 생기는 일이다. 확인이 끝나면 두 줄을 지운다.
- **검증 끄는 설정 찾기**: 내 프로젝트 폴더에서 `grep -rnE "verify=False|CERT_NONE|rejectUnauthorized|--insecure" .` 같은 식으로 찾는다. 나오면 "자체 서명 인증서 오류를 피하려고 넣었다"처럼 이유를 적는다. 대부분 개발 중 임시 해결이었다. 고치는 방법은 끄는 것이 아니라 이번 주처럼 믿을 인증서를 지정하는 것(`cafile`)이다.
- **정리**: `fake-cert.pem`과 `fake-key.pem`을 지우고 `GAME_CERT=cert.pem GAME_KEY=key.pem python3 server.py`로 다시 켠다. 서버가 `(TLS)`를 찍으면 되고, `GAME_CERT=cert.pem python3 check.py all`로 판정이 도는지 본다.

</details>

## 확인 질문

"검증을 꺼도 암호화는 되니 괜찮다"가 틀린 이유를 가짜 서버 실험으로 설명한다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

검증을 끄고 가짜 서버에 붙었더니 아무 경고 없이 연결됐고 비밀번호가 가짜 서버로 갔다. 그 통신도 암호화는 되어 있었다. 하지만 암호화된 상대가 내가 말하려던 서버가 아니라 가짜였다. 검증은 "이 인증서가 내가 믿기로 한 서버의 것인가"를 확인하는 일이고, 이것을 끄면 중간에 낀 사람과 안전하게 대화하게 된다.

</details>

인증서 고정의 좋은 점과 운영 부담을 하나씩 적는다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

좋은 점은 보증 기관이 잘못 발급한 인증서나 가짜 인증서를 받아들이지 않는다는 것이다. 믿는 것이 우리 서버의 인증서 하나뿐이다. 운영 부담은 인증서를 갱신하거나 바꿀 때 클라이언트도 같이 갱신해야 한다는 것이다. 이번 실습의 `cert.pem`은 7일짜리라서 만료되면 클라이언트가 붙지 못한다. 업데이트를 못 받은 옛 클라이언트는 접속이 끊긴다.

</details>

TLS를 씌운 뒤에도 28주차의 점수 문제는 그대로 남는가? 왜 그런가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

그대로 남는다. TLS는 길 위에서 남이 읽거나 바꾸지 못하게 하고 서버가 진짜인지 확인해 줄 뿐이다. 점수를 조작하는 쪽은 길 위의 누군가가 아니라 클라이언트를 가진 사용자 자신이다. 고친 클라이언트가 점수를 보내면 그 메시지는 TLS로 안전하게 서버에 도착하고, 서버가 그 값을 믿는 한 저장된다. 그래서 28~31주차의 서버 검증은 TLS를 써도 그대로 필요하다.

</details>
