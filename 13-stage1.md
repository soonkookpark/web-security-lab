---
layout: default
title: 1단계 안내 — 기초 체력 13~24주
order: 13
group: ref
summary: 웹 12주 다음 단계의 안내. 리눅스 명령줄, 네트워크, 패킷, TLS, 실습실 만들기를 13주부터 24주까지 한 주에 한 글씩 이어 간다.
---

[전체 학습 지도](11-roadmap.html)의 1단계다. 웹 12주에서 이어지므로 **13주부터 24주**로 센다. 글은 과정 목차에 한 주에 하나씩 있다.

웹 12주에서는 브라우저와 서버가 주고받는 **요청**을 봤다. 이번에는 그 요청이 실려 가는 **길**을 본다. 운영체제와 네트워크다.

이 단계가 필요한 이유는 뒤 단계에서 드러난다. 3단계(서버와 통신하는 프로그램)는 패킷을 읽을 줄 알아야 하고, 4단계(서버 점검)는 리눅스 권한을 알아야 하고, 7단계(컨테이너)는 격리된 네트워크를 만들 줄 알아야 한다. 전부 여기서 배운다.

한 주에 6~8시간이다. 주마다 순서는 같다.

- **개념**: 이번 주에 알아야 할 것과 보안에서 왜 중요한지.
- **따라 하기**: 그대로 복사해 실행할 명령과 코드.
- **확인 질문**: 답을 내 말로 적는다. 못 적으면 그 주를 다시 한다.

> 이 단계의 명령은 전부 내 PC 안에서만 쓴다. 주소는 `localhost`(127.0.0.1)만 쓴다. 남의 서버나 공유기, 회사 네트워크를 대상으로 같은 명령을 쓰지 않는다. 특히 17주차의 포트 확인과 19주차의 패킷 보기는 **내 컴퓨터의 내 통신**에만 쓴다.
{: .warn}

## 13~24주 지도

| 주 | 주제 | 끝나면 할 수 있는 일 |
|---|---|---|
| [13주](w13-lab.html) | 실습실 만들기 | 내 PC에 리눅스를 띄우고 터미널로 들어간다 |
| [14주](w14-permissions.html) | 파일과 권한 | `rwx`를 읽고 누가 무엇을 할 수 있는지 말한다 |
| [15주](w15-process.html) | 프로세스와 파이프 | 돌고 있는 프로그램을 찾고, 명령을 이어 붙여 원하는 줄을 뽑는다 |
| [16주](w16-shell.html) | 셸 스크립트 | 반복하는 일을 스크립트로 만든다 |
| [17주](w17-ip-port.html) | IP와 포트 | 내 PC에서 열려 있는 포트와 그 주인을 찾는다 |
| [18주](w18-tcp.html) | TCP를 직접 | 소켓으로 서버와 클라이언트를 만들어 글자를 주고받는다 |
| [19주](w19-packets.html) | 패킷 보기 | 내가 보낸 글자를 패킷에서 찾는다 |
| [20주](w20-dns.html) | DNS | 이름이 주소로 바뀌는 과정을 따라간다 |
| [21주](w21-http.html) | HTTP를 손으로 | 브라우저 없이 요청을 한 글자씩 써서 보낸다 |
| [22주](w22-tls.html) | TLS | 암호화하면 패킷에서 무엇이 사라지는지 확인한다 |
| [23주](w23-python-git.html) | Python 도구와 Git | 내 서버를 점검하는 작은 도구를 만들고 기록을 남긴다 |
| [24주](w24-isolated-net.html) | 격리된 실습망과 종합 | 밖으로 나가지 않는 네트워크를 만들고 전체를 설명한다 |

완료 기준은 [24주](w24-isolated-net.html) 끝에 있다.

## 더 읽을 곳

- [MDN: HTTP 개요](https://developer.mozilla.org/ko/docs/Web/HTTP/Guides/Overview)
- [MDN: 웹은 어떻게 동작하는가](https://developer.mozilla.org/ko/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works)
- [Python 공식 문서: socket](https://docs.python.org/ko/3/library/socket.html), [ssl](https://docs.python.org/ko/3/library/ssl.html)
- [picoCTF](https://picoctf.org/): 입문 문제 모음
