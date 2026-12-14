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

## 확인 질문

- `grep`, `awk '{print $3}'`, `sort`, `uniq -c`, `sort -rn`은 각각 무슨 일을 하는가?
- 마지막 명령의 결과를 한 문장으로 말한다. ("어느 사용자가 로그인에 가장 많이 실패했는가.")
- `>`와 `>>`와 `|`의 차이는?
- 웹 서버를 `root`로 돌리지 않는 이유를 설명한다.
