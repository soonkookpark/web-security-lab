---
layout: default
title: 프로세스와 파이프
order: 15
group: course
summary: 돌고 있는 프로그램을 찾고, 명령을 이어 붙여 원하는 줄을 뽑는다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: 돌고 있는 프로그램 하나하나가 프로세스다. 프로세스마다 "어느 계정으로 도는가"가 정해져 있고, 그 계정의 권한만큼만 일한다. 서버가 뚫렸을 때 피해 크기를 정하는 것이 이 값이다. 웹 서버가 관리자(`root`)로 돌고 있었다면 뚫은 사람도 관리자가 된다.

파이프(`|`)는 한 명령의 출력을 다음 명령의 입력으로 넘긴다. 로그 수만 줄에서 필요한 몇 줄을 뽑을 때 쓴다. 8단계(탐지)의 기초 기술이다.

## 따라 하기


```bash
ps aux | head -20          # 돌고 있는 프로세스. 첫 열이 계정
ps aux | grep python       # python이 들어간 줄만
python3 -m http.server 8000 &     # 뒤에서 서버 하나 띄우기
sleep 1                           # 서버가 뜰 때까지 잠깐 기다린다
ps aux | grep http.server         # 누구 계정으로 도는가(grep 자신의 줄도 나온다)
kill %1                           # 끄기
```

연습용 로그를 만들어 뽑아 본다.

```bash
cd ~/lab
for i in $(seq 1 200); do
  r=ok
  if [ $((i%7)) -eq 3 ] || [ $((i%20)) -eq 0 ]; then r=fail; fi    # 3번 사용자는 늘 실패, 나머지는 가끔
  printf '2026-12-14 10:%02d:00 user=%d action=login result=%s\n' $((i%60)) $((i%7)) $r
done > app.log

wc -l app.log                                   # 몇 줄인가
grep "result=fail" app.log | head               # 실패한 줄만
grep -c "result=fail" app.log                   # 실패가 몇 번인가
grep "result=fail" app.log | awk '{print $3}' | sort | uniq -c | sort -rn
```

마지막 줄은 이렇게 나온다. 실패는 모두 38번이고 `user=3`이 29번으로 가장 많다. 나머지 사용자는 한두 번뿐이다.

```text
     29 user=3
      2 user=6
      ...
```

마지막 줄을 조각내서 이해한다. `|` 하나씩 끊어 실행하고 출력이 어떻게 바뀌는지 본다.

<details class="answer" markdown="1">
<summary>해설</summary>

- `grep "result=fail" app.log`: 실패한 줄만 남는다. 줄 모양은 `날짜 시각 user=번호 action=login result=fail`이다.
- 여기에 `| awk '{print $3}'`를 붙인다: 공백으로 나눈 세 번째 칸만 남는다. 줄마다 `user=3` 같은 값만 나온다.
- 여기에 `| sort`를 붙인다: 같은 값끼리 모여 정렬된다. 다음 단계에서 이웃한 줄을 세려면 이 정렬이 꼭 필요하다.
- 여기에 `| uniq -c`를 붙인다: 같은 줄이 이어진 횟수를 앞에 붙여 한 줄로 줄인다. 예를 들어 `29 user=3`이다.
- 마지막 `| sort -rn`: 앞의 숫자를 크기 순(`n`)으로, 큰 것부터(`r`) 정렬한다. 그래서 `user=3`이 맨 위에 온다.
- 중간 단계를 끊어서 보는 이유는 어디서 값이 틀어졌는지 바로 찾기 위해서다. 파이프가 길어질수록 이렇게 한 칸씩 확인하는 습관이 중요하다.

</details>

## 확인 질문

`grep`, `awk '{print $3}'`, `sort`, `uniq -c`, `sort -rn`은 각각 무슨 일을 하는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`grep`은 조건에 맞는 줄만 골라낸다. `awk '{print $3}'`는 줄을 공백으로 나눠 세 번째 칸만 꺼낸다. `sort`는 줄을 정렬해 같은 값을 모은다. `uniq -c`는 이웃한 같은 줄을 하나로 합치고 횟수를 앞에 붙인다. `sort -rn`은 숫자 크기 순으로 큰 것부터 정렬한다.

</details>

마지막 명령의 결과를 한 문장으로 말한다. ("어느 사용자가 로그인에 가장 많이 실패했는가.")
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

로그인에 가장 많이 실패한 사용자는 `user=3`이고 29번이다. 나머지는 한두 번뿐이라 `user=3`만 눈에 띄게 많다. 이런 한 사용자의 반복 실패는 계정을 노린 시도일 수 있어 점검 대상이다.

</details>

`>`와 `>>`와 `|`의 차이는?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`>`는 명령의 출력을 파일에 쓴다. 파일이 있으면 내용을 덮어쓴다. `>>`는 파일 끝에 덧붙인다. `|`는 파일을 거치지 않고 출력을 다음 명령의 입력으로 곧바로 넘긴다. 앞의 둘은 파일로, 파이프는 다음 명령으로 간다는 점이 다르다.

</details>

웹 서버를 `root`로 돌리지 않는 이유를 설명한다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

웹 서버가 뚫렸을 때 공격자는 그 프로세스와 같은 권한을 얻는다. `root`로 돌고 있었다면 서버 전체를 얻고, 권한이 작은 전용 계정이면 그 계정이 닿는 파일만 얻는다. 그래서 일에 필요한 최소한의 권한만 가진 계정으로 돌려 피해 범위를 좁힌다.

</details>
