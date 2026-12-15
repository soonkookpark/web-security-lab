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

창이 두 종류다. 각 단계 앞에 어느 창인지 적었다.

1. **[PowerShell]** 시작 메뉴에서 PowerShell을 **관리자 권한으로** 연다(PowerShell을 우클릭 → 관리자 권한으로 실행). 이미 WSL이 있는지 먼저 본다.

   ```text
   wsl -l -v
   ```

   - 목록에 `Ubuntu`가 있으면 설치는 끝났다. 5번으로 간다.
   - `docker-desktop`만 있거나 "설치된 배포가 없습니다"가 나오면 2번으로 간다. `docker-desktop`은 Docker가 쓰는 내부용이라 거기서는 `apt`를 쓸 수 없다.

2. **[PowerShell, 관리자]** Ubuntu를 설치한다.

   ```text
   wsl --install -d Ubuntu
   ```

   "다시 시작하라"는 말이 나오면 PC를 재부팅한다. 이미 WSL이 켜져 있던 PC는 재부팅 없이 바로 3번으로 이어질 수도 있다.

3. **[Ubuntu]** 재부팅하면 Ubuntu 창이 저절로 뜬다. 안 뜨면 시작 메뉴에서 "Ubuntu"를 연다. 잠깐 기다리면 사용자 이름과 비밀번호를 묻는다.
   - 사용자 이름은 영어 소문자로 짧게 정한다(예: `me`).
   - 비밀번호를 칠 때 **화면에 아무것도 안 나온다.** 글자가 안 찍혀도 입력은 되고 있으니 그냥 치고 Enter를 누른다. 한 번 더 묻는다.
   - 이 비밀번호는 `sudo`를 쓸 때 묻는다. 잊지 않게 적어 둔다.

4. **[Ubuntu]** `이름@PC이름:~$` 모양의 줄이 보이면 성공이다. 이 줄을 **프롬프트**라고 한다. 이 글부터 24주차까지 `bash` 칸의 명령은 전부 이 창에 친다.

5. Ubuntu 창을 닫았거나 PC를 다시 켰을 때 다시 들어가는 법은 두 가지다.
   - 시작 메뉴에서 "Ubuntu"를 연다.
   - PowerShell(관리자 아니어도 된다)에서 `wsl -d Ubuntu`를 친다. 빠져나올 때는 `exit`.

   기본 배포판이 `docker-desktop`인 PC에서는 그냥 `wsl`을 치면 그쪽으로 들어가 `apt`가 없다고 나온다. 항상 `wsl -d Ubuntu`로 들어가거나, `wsl --set-default Ubuntu`로 기본값을 바꾼다.

6. 터미널이 여러 개 필요한 주(18, 19, 22주)가 있다. 시작 메뉴에서 "Ubuntu"를 한 번 더 열면 새 창이 하나 더 뜬다. 창마다 따로 돈다. Windows Terminal을 쓰면 `Ctrl+Shift+T`로 탭을 더한다. 서버를 켜 둔 창은 닫지 않는다.

7. **[Ubuntu]** 패키지 목록을 새로 받고 이번 단계에 쓸 도구를 설치한다. 시간이 좀 걸린다. 비밀번호를 물으면 3번에서 정한 것을 친다.

   ```bash
   sudo apt update
   sudo apt install -y python3 curl netcat-openbsd tcpdump dnsutils openssl git nodejs npm
   node -v
   ```

   `node -v`가 `v18` 이상이어야 한다. 더 낮으면 Ubuntu가 오래된 것이다. PowerShell에서 `wsl --install -d Ubuntu-24.04`로 새로 설치하고 `wsl -d Ubuntu-24.04`로 들어온다.

8. **[Ubuntu]** 웹 과정의 실습 서버를 WSL 안에 준비한다. 21·23주(와 19주 해 볼 것)에서 이 서버를 쓴다. 서버가 WSL 안에서 돌아야 `localhost`로 확실히 붙는다.

   ```bash
   git clone https://github.com/soonkookpark/web-security-lab.git ~/lab/web-security-lab
   cd ~/lab/web-security-lab/local && npm install
   ```

   Windows에서 쓰던 `local` 폴더와는 별개의 복사본이다. 서버를 켜는 법은 필요한 주에서 알려 준다(`node server.js`). Windows에서 서버를 켜 둔 채라면 `Ctrl+C`로 끈다. 같은 3000번 포트를 두 곳에서 쓸 수 없다.

9. **[Ubuntu]** 돌아다녀 본다. 실습 파일은 이 `~/lab` 폴더에 모은다. `/mnt/c` 아래(Windows 파일)에서는 14주차의 권한 실습이 제대로 되지 않으니 `~` 아래에서 한다.

   ```bash
   cd ~            # 내 홈 폴더로
   pwd            # 지금 있는 폴더
   ls -la         # 숨은 파일까지 자세히
   cd /           # 맨 위 폴더로
   ls
   cd ~/lab       # 실습 폴더로
   echo "첫 파일" > a.txt
   cat a.txt
   man ls         # 설명서. q로 나온다
   ```

   `man`이 없다고 나오면 `ls --help | less`로 본다. 역시 `q`로 나온다.

10. `Tab`(자동 완성), `↑`(이전 명령), `Ctrl+C`(멈추기), `Ctrl+R`(이전 명령 찾기)을 각각 다섯 번씩 써 본다.

## 확인 질문

`/`, `~`, `.`, `..`은 각각 무엇을 가리키는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`/`는 파일 시스템의 맨 위 폴더(루트)다. `~`는 내 홈 폴더(보통 `/home/이름`)다. `.`은 지금 있는 폴더, `..`은 한 단계 위 폴더다. 예를 들어 `cd ..`는 위로 한 칸 올라간다.

</details>

`/etc`, `/var/log`, `/home`, `/tmp`에는 보통 무엇이 있는가? 직접 `ls`로 보고 적는다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

보통 `/etc`에는 시스템과 프로그램의 설정 파일, `/var/log`에는 로그(기록) 파일, `/home`에는 사용자별 홈 폴더, `/tmp`에는 잠깐 쓰고 버리는 임시 파일이 있다. 직접 `ls`로 보면 배포판마다 파일이 조금씩 다르다. 보안 점검은 설정(`/etc`)과 로그(`/var/log`)에서 출발하는 일이 많다.

</details>

`sudo`를 붙이면 무엇이 달라지는가? 왜 평소에는 붙이지 않는가?
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

`sudo`를 붙이면 그 명령 하나를 관리자(`root`) 권한으로 실행한다. 관리자는 거의 모든 파일을 읽고 고치고 지울 수 있다. 그래서 평소에는 붙이지 않는다. 실수 한 번이 시스템 전체를 망가뜨릴 수 있고, 잘못된 명령이나 내려받은 스크립트가 같은 권한으로 돌기 때문이다. 꼭 필요한 순간에만 쓴다.

</details>


**연습장**: [OverTheWire Bandit](https://overthewire.org/wargames/bandit/) 0~5단계. 명령줄 연습용으로 공개된 곳이다.
