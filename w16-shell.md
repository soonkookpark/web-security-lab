---
layout: default
title: 셸 스크립트
order: 16
group: course
summary: 반복하는 일을 스크립트로 만든다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: 같은 명령을 세 번 쳤으면 스크립트로 만든다. 점검은 반복이다. 손으로 하면 빠뜨리고, 스크립트로 하면 매번 같은 것을 본다.

**따라 하기**: 14주차에 배운 것으로 "권한이 너무 열린 파일 찾기" 점검을 만든다.

```bash
cd ~/lab
cat > check-perm.sh <<'EOF'
#!/bin/bash
# 쓰는 법: ./check-perm.sh 폴더
# 누구나 쓸 수 있는 파일과, 이름에 secret·key·env가 들어가는데 남이 읽을 수 있는 파일을 찾는다
# 13주차에 받은 실습 서버 폴더(web-security-lab)는 건너뛴다
dir="${1:-.}"

echo "== 누구나 쓸 수 있는 파일 =="
find "$dir" -type f -not -path '*/web-security-lab/*' -perm -o+w 2>/dev/null

echo "== 남이 읽을 수 있는 비밀 파일 =="
find "$dir" -type f -not -path '*/web-security-lab/*' \( -name '*secret*' -o -name '*key*' -o -name '*.env' \) -perm -o+r 2>/dev/null
EOF
chmod +x check-perm.sh

touch open.txt my.key .env && chmod 666 open.txt && chmod 644 my.key .env
./check-perm.sh .
```

이렇게 나온다(줄 순서는 다를 수 있다). `secret.txt`는 14주차에 `644`로 둔 것이라 같이 걸린다.

```text
== 누구나 쓸 수 있는 파일 ==
./open.txt
== 남이 읽을 수 있는 비밀 파일 ==
./secret.txt
./my.key
./.env
```

찾은 파일의 권한을 고치고 다시 돌려 아무것도 안 나오는지 확인한다. 웹 과정의 "막기 → 판정"과 같은 순서다.

## 해 볼 것

- 15주차의 실패 횟수 세기를 스크립트(`fail-count.sh 파일이름`)로 만든다.
- 실패가 10번을 넘는 사용자가 있으면 `경고:`를 붙여 출력하게 고친다(`if`를 쓴다). 15주차의 `app.log`라면 `user=3`에 경고가 붙어야 한다.

<details class="answer" markdown="1">
<summary>해설</summary>

- 첫째 할 일은 15주차의 마지막 줄을 파일 이름 대신 `$1`(스크립트에 넘긴 첫 번째 값)로 바꿔 파일에 넣고 `chmod +x`를 하는 것이다. `./fail-count.sh app.log`를 돌렸을 때 15주차와 같은 순서의 결과(`29 user=3`이 맨 위)가 나오면 된다. `$1`에는 `check-perm.sh`처럼 따옴표를 씌운다.
- 둘째 할 일은 결과를 한 줄씩 읽으면서 횟수가 10보다 크면 `경고:`를 붙이는 것이다. 한 예는 아래와 같다. `-gt`는 "보다 크다"는 숫자 비교다. 문자열 비교가 아니다.
- 확인은 `app.log`로 한다. `user=3`(29번)만 `경고:`가 붙고 나머지(1~2번)는 붙지 않아야 한다. 경계도 시험해 본다. 정확히 10번인 사용자는 "넘는" 것이 아니므로 경고가 붙으면 안 된다.
- 의미: 사람이 눈으로 보던 "많이 실패한 사용자 찾기"를 매번 같은 기준으로 자동 판단하게 만든 것이다. 점검 스크립트의 기본 모양이다.

```bash
#!/bin/bash
# 쓰는 법: ./fail-count.sh 파일이름
grep "result=fail" "$1" | awk '{print $3}' | sort | uniq -c | sort -rn | while read n user; do
  if [ "$n" -gt 10 ]; then echo "경고: $user 실패 $n번"; else echo "$user 실패 $n번"; fi
done
```

</details>

## 확인 질문

`"$dir"`에 따옴표를 빼면 어떤 폴더 이름에서 문제가 생기는가? 공백이 든 폴더로 직접 해 본다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

따옴표가 없으면 셸이 공백을 기준으로 이름을 쪼갠다. `my lab` 폴더라면 `find`는 `my`와 `lab`이라는 두 폴더를 찾으려 한다. 그런 폴더가 없으면 오류가 나고, 이 스크립트는 `2>/dev/null`로 오류를 버리니 아무것도 안 나와서 "문제없음"처럼 보인다. 점검이 조용히 틀리는 것이 더 위험하다. 변수는 따옴표로 감싸는 것이 기본이다.

</details>

`2>/dev/null`은 무엇을 버리는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`2`는 오류 메시지가 나가는 통로(표준 오류)이고 `/dev/null`은 들어온 것을 모두 버리는 곳이다. 그래서 `find`가 권한이 없는 폴더에서 내는 `Permission denied` 같은 오류 메시지를 화면에서 지운다. 다만 진짜 오류도 같이 가려진다는 점은 알아 둬야 한다.

</details>

스크립트 첫 줄 `#!/bin/bash`는 무슨 뜻인가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`#!`(셰뱅)은 "이 파일을 어느 프로그램으로 실행할지"를 알려 주는 표시다. `#!/bin/bash`는 `/bin/bash`로 실행하라는 뜻이다. `chmod +x` 후 `./스크립트`로 실행하면 이 줄을 보고 `bash`가 돌려 준다. 없으면 지금 쓰는 셸이 알아서 해석해 환경에 따라 다르게 동작할 수 있다.

</details>
