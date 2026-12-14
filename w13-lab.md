---
layout: default
title: 실습실 만들기
order: 13
group: course
summary: 내 PC에 리눅스를 띄우고 터미널로 들어간다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: 보안 공부에는 "망가뜨려도 되는 컴퓨터"가 필요하다. 내 PC 안에 리눅스를 하나 더 띄워 그 역할을 맡긴다. Windows에서는 WSL이 가장 쉽다. WSL은 Windows 안에서 도는 진짜 리눅스다.

서버의 대부분은 리눅스다. 그래서 공격도 방어도 리눅스 명령줄에서 일어난다. 마우스 없이 글자로만 컴퓨터를 다루는 데 익숙해지는 것이 첫 주의 목표다.

## 따라 하기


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

## 확인 질문

- `/`, `~`, `.`, `..`은 각각 무엇을 가리키는가?
- `/etc`, `/var/log`, `/home`, `/tmp`에는 보통 무엇이 있는가? 직접 `ls`로 보고 적는다.
- `sudo`를 붙이면 무엇이 달라지는가? 왜 평소에는 붙이지 않는가?

**연습장**: [OverTheWire Bandit](https://overthewire.org/wargames/bandit/) 0~5단계. 명령줄 연습용으로 공개된 곳이다.
