---
layout: default
title: 메시지 검증
order: 27
group: course
summary: 깨진 메시지, 너무 큰 메시지, 엉뚱한 값이 와도 서버가 버티고 오류로 답하게 고친다.
---

> 이 글의 실습은 내 PC(`localhost`)의 내 서버에만 한다. 남의 게임, 남의 앱, 남의 서버에는 같은 일을 하지 않는다. 25~36주 전체 안내는 [3단계 안내](14-stage3.html)에 있다.
{: .warn}

이 글은 26주차의 `mini.py`를 쓴다. 이번 주에 만든 `need_int`는 29·30주차가 이어서 쓰므로, 27주차를 건너뛰지 않는다.

**개념**: 서버는 규칙을 지키는 클라이언트만 온다고 가정하면 안 된다. 지난주에 봤듯 누구나 바이트를 직접 만들어 보낼 수 있다. 서버는 메시지를 처리하기 전에 네 가지를 본다.

| 검사 | 질문 |
|---|---|
| 크기 | 적힌 길이가 우리가 정한 한도 안인가 |
| 형식 | 약속한 형식(JSON)으로 읽히는가 |
| 종류 | 아는 메시지 종류인가 |
| 값 | 숫자 자리에 숫자가, 범위 안의 값이 왔는가 |

하나라도 어긋나면 처리하지 않고 오류로 답한다. 서버가 멈추거나, 한없이 기다리거나, 내부 오류 내용을 내보내면 안 된다. 웹 5주차(입력 검증)와 같은 일을 한 층 아래에서 한다.

## 따라 하기

먼저 지금 서버가 어떻게 되는지 본다. `mini.py`의 맨 아래 네 줄을 지우고 하나씩 넣어 실행한다.

길이는 5천만이라고 적고 내용은 조금만 보낸다.

```python
s.sendall(struct.pack(">I", 50_000_000) + b'{"type":"state"}')
recv()
```

답이 오지 않는다. 서버는 나머지 5천만 바이트를 기다리며 이 연결을 붙들고 있다. Ctrl+C로 끊는다. 이런 연결을 많이 만들면 서버의 자리가 다 찬다.

닫는 괄호가 없는 JSON을 보낸다.

```python
body = b'{"type": "state", '
s.sendall(struct.pack(">I", len(body)) + body)
recv()
```

서버 터미널에 `연결 처리 중 오류`가 찍히고 연결이 끊긴다. 서버는 답을 주지 않는다. 그래서 `mini.py`는 받은 것이 없어 `struct.error`로 멈춘다. 서버가 아니라 `mini.py`의 오류다.

이제 `server.py`를 고친다. 아래 조각들을 같은 이름의 함수 자리에 덮어쓰고, 새 것은 `HANDLERS` 위에 넣는다.

크기와 형식. `recv_msg`를 바꾸고 예외 두 개를 새로 만든다.

```python
class TooBig(Exception):
    pass


class BadMessage(Exception):
    pass


def recv_msg(sock):
    head = recv_exact(sock, 4)
    if head is None:
        return None
    (n,) = struct.unpack(">I", head)
    if n > MAX_LEN:                     # 적힌 길이를 믿지 않는다
        raise TooBig()
    body = recv_exact(sock, n)
    if body is None:
        return None
    try:
        m = json.loads(body)
    except ValueError:
        raise BadMessage()
    if not isinstance(m, dict) or not isinstance(m.get("type"), str):
        raise BadMessage()
    return m
```

연결을 처리하는 `Handler`를 바꾼다. 오류에 답하고, 오래 조용한 연결은 끊는다.

```python
class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        c = Conn()
        self.request.settimeout(300)            # 5분 동안 조용한 연결은 끊는다
        while True:
            try:
                m = recv_msg(self.request)
            except TooBig:
                send_msg(self.request, {"ok": False, "error": "too_big"})
                break                           # 어디까지가 메시지인지 알 수 없으니 끊는다
            except BadMessage:
                send_msg(self.request, {"ok": False, "error": "bad_message"})
                continue
            except OSError:
                break
            if m is None:
                break
            print("받음:", m)
            send_msg(self.request, handle(c, m))
```

종류와 값. `handle`을 바꾸고 값 검사 도구 `need_int`를 새로 만든다.

```python
def need_int(m, key, lo, hi):
    v = m.get(key)
    if type(v) is not int or not lo <= v <= hi:
        raise Refuse("bad_" + key)
    return v


def handle(c, m):
    try:
        fn = HANDLERS.get(m["type"])
        if fn is None:
            raise Refuse("unknown_type")
        with LOCK:
            out = fn(c, m)
        return {"ok": True, **out}
    except Refuse as e:
        return {"ok": False, "error": str(e)}
    except Exception as e:
        print("처리 중 오류:", repr(e))      # 자세한 내용은 서버 기록에만 남긴다
        return {"ok": False, "error": "bad_message"}
```

서버를 껐다 켜고 판정을 돌린다. 서버를 끄는 법은 이렇다. 서버를 켜 둔 터미널에서 Ctrl+C를 누르고, 프롬프트가 돌아오면 `python3 server.py`로 다시 켠다. 안 끄고 코드만 고치면 옛 서버가 계속 답해서 판정은 계속 "아직 취약"이다. 이 글의 "서버를 껐다 켠다"는 28주차 이후에도 전부 이 뜻이다.

```bash
python3 check.py g27-big g27-json g27-type
```

세 개가 "통과"로 바뀐다.

## 해 볼 것

- 위의 두 실험을 다시 한다. 이번에는 답이 바로 온다. 무엇이라고 오는가?
- `too_big`일 때는 연결을 끊고 `bad_message`일 때는 계속 받는다. 왜 다르게 하는가? 길이 표시 방식에서 "다음 메시지가 어디서 시작하는지"를 생각한다.
- `need_int`는 `type(v) is not int`로 검사한다. Python에서 `True`는 숫자 1로 계산된다. `isinstance(v, int)`로 쓰면 `"qty": true`가 통과하는지 직접 확인한다.
- 마지막 `except Exception`이 클라이언트에 `repr(e)`를 그대로 보내면 무엇이 새는가? 웹 12주차의 에러 메시지와 같은 문제다.

<details class="answer" markdown="1">
<summary>해설</summary>

- **두 실험 다시**: 길이를 5천만으로 적은 메시지는 `{"ok": false, "error": "too_big"}`로 바로 답이 오고 연결이 닫힌다. 닫는 괄호 없는 JSON은 `{"ok": false, "error": "bad_message"}`로 답이 오고 연결은 열려 있다. `mini.py`는 이제 `struct.error`로 멈추지 않는다. 서버가 답을 주기 때문이다.
- **끊는 것과 계속 받는 것의 차이**: `bad_message`는 본문 n바이트를 이미 다 읽은 뒤의 일이다. 다음 메시지가 어디서 시작하는지 정확히 알고 있으니 이어서 받아도 된다. `too_big`은 본문을 읽지 않고 거절한다. 읽지 않은 본문 바이트가 선에 남아 있어서 다음 4바이트를 길이로 읽으면 엉뚱한 곳을 길이로 읽게 된다. 경계를 잃었으니 끊는 것이 안전하다.
- **`isinstance`와 `True`**: `need_int`를 `isinstance(v, int)`로 바꾸고 `mini.py`로 `"qty": true`를 보내 본다. `bool`이 `int`의 한 종류라서 통과하고 수량 1로 처리된다. `type(v) is not int`는 정확히 `int`만 허용하므로 `true`는 `bad_qty`로 거절된다. 확인했으면 원래 `type(v) is not int`로 돌려 둔다.
- **`repr(e)`를 보내면**: 서버 내부의 오류 이름과 내용이 새어 나간다. 예를 들어 `KeyError('player')`는 서버가 `player` 필드를 읽는다는 것을, 다른 오류는 변수 이름, 자료 구조, 파일 경로를 알려 줄 수 있다. 공격하는 쪽은 이것으로 서버 속을 짐작한다. 그래서 클라이언트에는 `bad_message`만 보내고 자세한 내용은 서버 기록에만 남긴다.

</details>

## 확인 질문

네 가지 검사를 순서대로 적고, 각각 빠졌을 때 생기는 일을 한 줄씩 쓴다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

크기, 형식, 종류, 값 순서다. 크기가 빠지면 터무니없이 큰 길이를 적은 연결이 서버를 붙들거나 메모리를 먹는다. 형식이 빠지면 깨진 JSON 때문에 예외가 나서 연결이 끊기고 답이 오지 않는다. 종류가 빠지면 모르는 `type`에서 `KeyError`가 나거나 내부 오류가 샌다. 값이 빠지면 글자나 음수 같은 엉뚱한 값이 계산에 들어가 서버가 오류로 죽거나 돈이 늘어난다.

</details>

5분 제한이 없다면 "길이 4바이트 중 2바이트만 보내고 가만히 있는 연결"은 어떻게 되는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

그 연결을 맡은 스레드가 영원히 기다린다. 서버는 연결마다 스레드를 하나씩 쓰므로 다른 사용자는 당장 막히지 않는다. 하지만 이런 연결을 많이 만들면 스레드와 연결 자리가 다 차서 서버가 새 연결을 받지 못한다. 5분 제한(`settimeout(300)`)이 조용한 연결을 끊어 이것을 막는다.

</details>

`MAX_LEN`을 4096으로 둔 근거는 무엇이어야 하는가? 25주차의 메시지 표에서 가장 큰 메시지를 찾아 답한다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

25주차 표에서 가장 큰 메시지는 `login`이나 `buy`처럼 몇십~백 바이트 안팎이다. 그 몇십 배를 한도로 잡아도 4096이면 충분하다. 한도는 "정상 메시지 중 가장 큰 것에 여유를 더한 값"이어야 한다. 너무 작으면 정상 사용자가 막히고, 너무 크면 큰 메시지로 메모리를 먹이는 것을 막지 못한다.

</details>
