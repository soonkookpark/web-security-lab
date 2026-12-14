---
layout: default
title: DNS
order: 20
group: course
summary: 이름이 주소로 바뀌는 과정을 따라간다.
---

> 이 글의 명령은 내 PC(`localhost`) 안에서만 쓴다. 남의 서버, 공유기, 회사 네트워크에는 쓰지 않는다. 13~24주 전체 안내는 [1단계 안내](13-stage1.html)에 있다.
{: .warn}

**개념**: 사람은 이름(`example.com`)을 쓰고 컴퓨터는 주소(숫자)를 쓴다. 이름을 주소로 바꿔 주는 것이 DNS다. 브라우저가 가장 먼저 하는 일이 이것이다.

DNS가 틀린 답을 주면 사용자는 주소창에 맞는 이름을 치고도 엉뚱한 서버로 간다. 그래서 다음 주와 그다음 주에 볼 TLS 인증서가 필요하다. 인증서는 "이 서버가 정말 그 이름의 주인인가"를 확인한다.

## 따라 하기


```bash
dig example.com                # ANSWER SECTION의 A 레코드가 주소다
dig example.com AAAA           # IPv6 주소
dig example.com MX             # 메일 서버
dig example.com NS             # 이 이름을 책임지는 DNS 서버
dig +trace example.com         # 맨 위(루트)부터 따라 내려가는 과정
cat /etc/resolv.conf           # 내 PC가 물어보는 DNS 서버
cat /etc/hosts                 # DNS보다 먼저 보는 이름표
```

`/etc/hosts`에 이름을 하나 넣어 본다. DNS가 다른 답을 주면 무슨 일이 생기는지 내 PC 안에서 안전하게 볼 수 있다.

```bash
echo "127.0.0.1 my-practice.test" | sudo tee -a /etc/hosts
python3 -m http.server 8000 --bind 127.0.0.1 &
sleep 1
curl http://my-practice.test:8000/
kill %1
```

`my-practice.test`라는 이름이 내 PC를 가리키게 됐다. 끝나면 그 줄을 지운다.

```bash
sudo sed -i '/my-practice.test/d' /etc/hosts
tail -3 /etc/hosts        # 줄이 없어졌는지 본다
```

> WSL은 `/etc/hosts`를 Windows 설정에 따라 다시 만들 수 있다. 줄이 없어졌다면 이미 지워진 것이니 넘어간다.
{: .note}

## 확인 질문

- `dig +trace`의 출력에서 질문이 몇 단계를 거쳤는가? 단계마다 누가 답했는가?
- A, AAAA, MX, NS, CNAME, TXT 레코드는 각각 무엇을 담는가?
- 누가 `/etc/hosts`를 고칠 수 있다면 무슨 일을 할 수 있는가? 그 파일의 권한을 `ls -l`로 보고 14주차에 배운 것으로 설명한다.
- DNS 답은 암호화되어 오는가? 19주차의 방법으로 53번 포트를 잡아 확인한다. 터미널 하나에서 `sudo tcpdump -i any -n port 53`을 켜 두고, 다른 터미널에서 `dig @1.1.1.1 example.com`을 실행한다. WSL은 기본 DNS가 내부 주소라서 `@1.1.1.1`로 서버를 지정해야 밖으로 나가는 패킷이 확실히 보인다.
