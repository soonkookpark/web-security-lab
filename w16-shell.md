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

## 확인 질문

- `"$dir"`에 따옴표를 빼면 어떤 폴더 이름에서 문제가 생기는가? 공백이 든 폴더로 직접 해 본다.
- `2>/dev/null`은 무엇을 버리는가?
- 스크립트 첫 줄 `#!/bin/bash`는 무슨 뜻인가?
