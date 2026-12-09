---
layout: default
title: 실행기 시험
---

실행기 블록을 한 번씩 쓴 시험 페이지다.

## 요청 블록

```js
const r = await fetch('/api/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ username: 'alice', password: 'alice-pass' })
});
console.log(r.status, await r.json());
```
{: .run}

```js
const me = await fetch('/api/me');
console.log(me.status, await me.json());
lab.renderText('<b>태그가 글자로 보여야 한다</b>');
```
{: .run}

## 서버 코드 블록

```js
app.post('/api/logout', (req, res) => {
  if (req.session) sessions.destroy(req.session.id);
  res.clearCookie('sid');
  res.json({ ok: true });
});
```
{: .server}

## 판정, DB 보기, 초기화

<p class="lab-check" data-check="w2-logout"></p>

<p class="lab-db" data-table="orders"></p>

<p class="lab-reset"></p>
