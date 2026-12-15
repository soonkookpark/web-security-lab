---
layout: default
title: 값과 시간은 서버가 정한다
order: 29
group: course
summary: 물건값, 수량, 대기 시간을 서버의 가격표와 서버 시계로 확인하게 고친다.
---

> 이 글의 실습은 내 PC(`localhost`)의 내 서버에만 한다. 남의 게임, 남의 앱, 남의 서버에는 같은 일을 하지 않는다. 25~36주 전체 안내는 [3단계 안내](14-stage3.html)에 있다.
{: .warn}

이 글은 27주차에 만든 `need_int`를 쓴다. 27주차를 먼저 한다. 판정의 `g29-qty`는 `need_int` 없이는 서버가 오류로 죽어 통과하지 못한다.

**개념**: 지난주의 원칙을 돈과 시간에 적용한다. 돈이 걸리면 사고가 커진다.

| 클라이언트가 보내던 것 | 문제 | 서버가 할 일 |
|---|---|---|
| 물건값 `price` | 0을 보내면 공짜다 | 서버의 가격표에서 찾는다 |
| 수량 `qty` | 음수를 보내면 돈이 늘어난다 | 1 이상, 한도 이하의 정수인지 본다 |
| 기다렸음 `ready` | 항상 `true`를 보내면 된다 | 서버 시계로 마지막 시각을 기록한다 |

음수 수량은 따로 볼 만하다. `값 × 수량`이 음수가 되고, "가진 돈에서 뺀다"가 "더한다"로 바뀐다. 웹 5주차에서 본 것과 같다. 클라이언트에는 "수량은 1 이상"이라는 검사가 있지만, 그 검사는 사용자 편의일 뿐 방어가 아니다.

시간도 같다. 클라이언트의 시계는 사용자 것이다. PC 시계를 돌리거나 검사를 지우면 끝이다.

## 따라 하기

지금 되는 일을 `mini.py`로 본다. 맨 아래를 이렇게 바꾼다.

```python
send({"type": "login", "user": "alice", "pw": "alice-pw"})
recv()
send({"type": "buy", "player": "alice", "item": "sword", "qty": 1, "price": 0})
recv()
send({"type": "buy", "player": "alice", "item": "potion", "qty": -5, "price": 20})
recv()
send({"type": "collect", "player": "alice", "ready": True})
recv()
send({"type": "collect", "player": "alice", "ready": True})
recv()
```

칼을 공짜로 사고, 물약을 -5개 사서 100골드가 늘고, 수확을 연달아 두 번 한다.

`server.py`를 고친다. 사는 것부터.

```python
def h_buy(c, m):
    p = DB[who(c, m)]
    item = m.get("item")
    if not isinstance(item, str) or item not in PRICES:
        raise Refuse("no_such_item")
    qty = need_int(m, "qty", 1, 99)
    total = PRICES[item] * qty          # 값은 서버의 가격표에서. m["price"]는 보지 않는다
    if p["gold"] < total:
        raise Refuse("no_gold")
    p["gold"] -= total
    p["items"][item] = p["items"].get(item, 0) + qty
    return {"gold": p["gold"], "items": p["items"]}
```

수확은 서버 시계로 잰다.

```python
def h_collect(c, m):
    p = DB[who(c, m)]
    now = time.monotonic()              # 서버의 시계. m["ready"]는 보지 않는다
    if now - p["last_collect"] < COOLDOWN:
        raise Refuse("cooldown")
    p["last_collect"] = now
    p["gold"] += 10
    return {"gold": p["gold"]}
```

서버를 껐다 켜고 판정한다.

```bash
python3 check.py g29-price g29-qty g29-cooldown
```

## 해 볼 것

- `mini.py`를 다시 실행해 답이 어떻게 바뀌었는지 본다.
- `client.py`에서 `price`와 `ready`를 보내는 부분을 지운다. 클라이언트의 "5초 검사"는 남겨도 된다. 왜 남겨도 되는가? 누구를 위한 검사인가?
- 수량 한도를 99로 뒀다. 한도가 없으면 `"qty": 10000000000000000000000`에 무슨 일이 생기는가? Python은 버티지만 숫자 크기에 한계가 있는 언어라면 어떻게 되는가?
- 두 연결로 동시에 `buy`를 보내면 돈이 한 번만 빠질 수 있는가? `handle`의 `with LOCK:`이 하는 일을 웹 7주차(동시 요청)로 설명한다.

<details class="answer" markdown="1">
<summary>해설</summary>

- **`mini.py` 다시 실행**: 로그인은 그대로 성공한다. 칼은 `price`를 0으로 보내도 서버가 가격표의 80골드로 계산해서 `ok: true`, `gold: 20`이 온다. 물약 -5개는 `need_int`가 걸러서 `{"ok": false, "error": "bad_qty"}`가 온다. 수확 첫 번째는 성공(`gold: 30`), 바로 이어 보낸 두 번째는 `{"ok": false, "error": "cooldown"}`이다.
- **클라이언트 정리**: `buy` 메시지에서 `"price": PRICES[item]`을, `collect` 메시지에서 `"ready": True`를 지운다. 5초 검사(`ready = ...`, `if not ready:`)는 남겨도 된다. 서버가 어차피 다시 재기 때문에 이 검사는 보안이 아니라 사용자를 위한 것이다. 서버까지 갔다 와서 거절당하기 전에 "아직 5초가 지나지 않았습니다"를 바로 보여 주고 불필요한 요청을 줄인다.
- **수량 한도**: 이 서버의 `buy`에서는 `qty`가 매우 크면 `price * qty`가 커서 `gold < total`로 `no_gold`가 될 뿐이다. 그래도 한도 없이 크기를 받는 것은 좋지 않다. 정수 크기가 정해진 언어(32비트, 64비트)에서는 곱셈이 넘쳐서(오버플로) 음수나 작은 수로 돌아갈 수 있다. 그러면 검사를 통과하거나 돈이 오히려 늘 수 있다. 그래서 수량은 항상 의미 있는 범위(여기서는 1~99)로 제한한다.
- **동시에 `buy`**: 두 연결이 동시에 보내도 `handle`의 `with LOCK:`이 한 번에 하나만 처리하게 한다. "돈이 충분한가 확인(`p["gold"] < total`)"과 "돈을 뺀다(`p["gold"] -= total`)"가 한 덩어리로 실행되어 사이에 다른 요청이 끼지 못한다. 돈이 모자라면 두 번째는 `no_gold`가 된다. 락이 없으면 둘 다 확인을 먼저 통과하고 둘 다 사서 돈이 마이너스가 될 수 있다. 웹 7주차의 "확인하고 쓰기" 사이 경쟁과 같은 문제다.

</details>

## 확인 질문

"검사는 클라이언트에도 두고 서버에도 둔다"에서 두 검사의 목적은 각각 무엇인가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

클라이언트 검사는 사용자 편의다. 잘못된 입력을 바로 알려 주고 필요 없는 요청을 줄인다. 서버 검사는 진짜 방어다. 클라이언트는 사용자가 바꿀 수 있으니 서버는 어떤 값이 와도 스스로 확인해야 한다. 둘은 목적이 다르고, 서버 검사 없이 클라이언트 검사만 있으면 방어가 없는 것과 같다.

</details>

`time.time()` 대신 `time.monotonic()`을 쓴 이유를 찾아본다. 서버의 시계를 누가 뒤로 돌리면 어떻게 되는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`time.time()`은 달력 시계라서 사람이 바꾸거나 시간 동기화가 맞출 때 뒤로 가거나 앞으로 뛸 수 있다. 서버 시계가 뒤로 가면 `now - last_collect`가 음수가 되어 수확이 한동안 막힌다. 앞으로 뛰면 대기 시간이 건너뛰어진다. `time.monotonic()`은 항상 앞으로만 가는 시계라서 시계 조작에 영향을 받지 않는다. 다만 서버를 다시 켜면 기준이 달라지므로 DB에 저장해 두는 시각에는 쓰지 못한다. 여기서는 메모리에만 있어서 괜찮다.

</details>

내가 만든 서비스에서 값, 수량, 할인율, 시간 중 클라이언트가 보내는 것이 있는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

정답이 하나로 정해진 질문이 아니다. 내 서비스의 요청 필드를 하나씩 보고 가격, 수량, 할인율, 시각, 권한을 나타내는 값(`isAdmin` 같은)이 클라이언트에서 오는지 확인한다. 있다면 서버가 대신 정하게 바꾼다. 가격과 할인율은 서버의 표에서 찾고, 수량은 범위를 검사하고, 시각은 서버 시계로 잰다. 클라이언트가 보내도 되는 것은 "무엇을 원하는가"(상품 이름, 수량 요청)뿐이다.

</details>
