---
layout: default
title: 점수는 서버가 계산한다
order: 28
group: course
summary: 클라이언트가 계산한 점수와 피해량을 받지 않고, 서버가 행동을 받아 직접 계산하게 고친다.
---

> 이 글의 실습은 내 PC(`localhost`)의 내 서버에만 한다. 남의 게임, 남의 앱, 남의 서버에는 같은 일을 하지 않는다. 25~36주 전체 안내는 [3단계 안내](14-stage3.html)에 있다.
{: .warn}

서버는 27주차까지 고친 것을 쓴다. 27주차의 `handle`이 오류로 답하는 것을 아래에서 확인한다.

**개념**: 25주차의 표에서 "클라이언트가 계산했다"에 표시한 값들을 이제 하나씩 없앤다. 원칙은 이렇다.

**클라이언트는 "무엇을 하려는지"만 보내고, 결과는 서버가 계산한다.**

| 나쁜 구조 | 좋은 구조 |
|---|---|
| "내 점수는 100점이다" | "몬스터를 때린다" → 서버가 점수를 올린다 |
| "피해량은 10이다" | "때린다" → 서버가 피해량을 정한다 |

클라이언트가 보낸 결과는 주장이다. 서버가 그 주장을 저장하면, 클라이언트를 고친 사람이 결과를 정하게 된다. 클라이언트 안에 검사를 넣어도 소용없다. 그 검사도 사용자 손에 있다.

## 따라 하기

먼저 지금 되는 일을 본다. 내 서버, 내 계정이다. `client.py`의 `hit` 부분에서 점수를 보내는 줄을 찾는다.

```python
send(sock, {"type": "score", "player": me, "value": score})
```

`score`를 `999999`로 바꾸고 클라이언트를 다시 켠다. `login alice alice-pw` 뒤 `hit`을 세 번 치고 `state`를 본다. 점수가 999999다. 한 줄을 고쳤을 뿐이다. 확인했으면 원래대로 돌려 둔다.

`"damage": 10`도 같은 방법으로 `9999`로 바꿔 본다. 한 번에 잡힌다. 역시 돌려 둔다.

이제 `server.py`를 고친다. 피해량은 서버가 정한다.

```python
def h_hit(c, m):
    p = DB[who(c, m)]
    p["monster"] -= 10                  # 피해량은 서버가 정한다. m["damage"]는 보지 않는다
    if p["monster"] <= 0:
        p["cleared"].append(p["stage"])
        p["stage"] += 1
        p["monster"] = 30
        p["score"] += 10                # 점수는 여기서만 오른다
    return {"monster": p["monster"], "stage": p["stage"], "score": p["score"]}
```

점수를 받는 메시지는 아예 없앤다. `h_score` 함수를 지우고 `HANDLERS`에서도 뺀다.

```python
HANDLERS = {
    "login": h_login, "resume": h_resume, "logout": h_logout, "state": h_state,
    "hit": h_hit, "buy": h_buy, "collect": h_collect,
    "claim": h_claim, "grant": h_grant, "__reset": h_reset,
}
```

서버를 껐다 켜고 판정한다.

```bash
python3 check.py g28-score g28-damage
```

## 해 볼 것

- 고친 서버에 클라이언트로 `hit`을 세 번 친다. 네 번째로 나가는 `score` 메시지에 서버가 무엇이라고 답하는가? 27주차에 고친 `handle`의 어느 줄이 답했는가?
- `client.py`에서 이제 쓸모없어진 것을 지운다. `score` 변수, `score` 메시지를 보내는 줄, `"damage": 10`.
- "때리는 속도"는 어떤가? 지금은 1초에 백 번 때려도 서버가 다 받는다. 무엇으로 막을 수 있는가? (다음 주의 수확 대기 시간이 같은 문제다)

<details class="answer" markdown="1">
<summary>해설</summary>

- **네 번째 `score`**: 서버는 `{"ok": false, "error": "unknown_type"}`로 답한다. 27주차에 고친 `handle`의 `fn = HANDLERS.get(m["type"])`가 `None`이면 `Refuse("unknown_type")`을 던지는 줄이 답했다. `h_score`를 `HANDLERS`에서 뺐으니 `score`는 모르는 종류다. 클라이언트는 이 답을 별 말 없이 찍는다.
- **클라이언트 정리**: 지울 것은 세 가지다. ① 맨 위의 `score = 0`과 `run`의 `global me, score, last_collect`에서 `score`. ② `hit` 부분의 `if res["ok"] and res["monster"] == 30:` 블록 전체(`score += 10`과 `score` 메시지 포함). ③ `hit` 메시지의 `"damage": 10`. 그러면 `hit`은 `{"type": "hit", "player": me}`만 보낸다. 점수는 `state`로 확인한다.
- **때리는 속도**: 서버가 시간을 재서 막는다. 29주차의 수확 대기처럼 플레이어마다 마지막 `hit` 시각을 서버 시계로 기록하고, 정한 간격보다 빨리 오면 `Refuse`로 거절한다(예: 0.5초). 일정 시간 안에 받는 횟수에 상한을 두는 방법도 있다. 간격은 게임 규칙이므로 서버가 정한다.

</details>

## 확인 질문

클라이언트에 "점수가 너무 크면 보내지 않는다"는 검사를 넣는 것이 왜 해결이 아닌가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

클라이언트도 사용자 손에 있기 때문이다. 검사를 지우거나 고친 클라이언트를 쓰거나 `mini.py`처럼 클라이언트 없이 바이트를 직접 보내면 검사는 거치지 않는다. 서버가 그 값을 그대로 받아들이는 한 소용이 없다. 클라이언트 검사는 사용자에게 빨리 알려 주는 편의일 뿐이고, 방어는 서버가 한다.

</details>

내 프로그램에서 서버로 가는 값 중 "결과"인 것을 찾는다. 각각 어떤 "행동"으로 바꿀 수 있는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

이 클라이언트에서 "결과"인 값은 `score`의 `value`, `hit`의 `damage`, `buy`의 `price`, `collect`의 `ready`, `grant`의 `gold`다. `value`와 `damage`는 "때린다"라는 행동 하나로 바꾸고 계산은 서버가 한다. `price`는 물건 이름만 보내고 서버의 가격표를 쓴다. `ready`는 "수확한다"만 보내고 서버 시계로 잰다. `grant`의 `gold`는 서버가 이벤트 보상표에서 정한다.

</details>

서버가 모든 것을 계산하면 잃는 것은 무엇인가? (반응 속도, 서버 비용) 그래서 실제 게임은 어떤 절충을 하는가? 클라이언트가 먼저 보여 주고 서버가 나중에 확정하는 방식을 찾아본다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

잃는 것은 반응 속도(모든 행동이 서버에 갔다 와야 보인다)와 서버 비용(계산을 서버가 다 한다)이다. 실제 게임은 절충한다. 클라이언트가 입력에 따라 먼저 화면에 보여 주고(예측), 서버가 나중에 결과를 확정해서 다르면 되돌린다. 서버는 속도 한계나 쿨다운 같은 "가능한 범위"를 확인한다. 화면은 클라이언트가 그려도 결과를 확정하는 권한은 서버에 있다.

</details>
