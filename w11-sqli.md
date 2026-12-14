---
layout: default
title: 데이터와 명령을 섞지 않는다 — SQL 인젝션
order: 11
group: course
summary: 쿼리를 문자열로 이어 붙이면 입력이 쿼리의 구조를 바꾼다. 매개변수화 쿼리와 허용 목록으로 구조와 값을 분리한다.
---

이번 주에는 세 가지를 할 수 있게 된다.

- 문자열을 이어 붙여 만든 쿼리에서 입력이 구조를 바꾸는 모습을 설명한다.
- 취약한 쿼리 코드를 매개변수화 쿼리로 고쳐 쓴다.
- 정렬 컬럼처럼 매개변수로 넣을 수 없는 자리에 허용 목록을 둔다.

이번 주는 다른 주와 다르게 **자동 판정이 없다.** 이 블로그의 실습 서버가 쓰는 가짜 DB는 SQL을 쓰지 않는다. `db.users.findOne({ username })`처럼 객체를 넘기는 방식이라 SQL 문자열 자체가 없고 서버 코드가 SQL 인젝션에 걸리는지 검사할 수 없다. 그래서 이번 주는 "쿼리 문자열을 만드는 일"을 순수 자바스크립트로 따로 떼어 눈으로 살펴본다. 판정 대신 스스로 답하는 점검표와 내 프로젝트에서 위험한 코드를 찾는 방법으로 마무리한다.

<p class="lab-reset"></p>

## 1. 배우기

### SQL 한 줄이 무엇인가

**SQL**은 데이터베이스에 보내는 명령어다. 가장 많이 쓰는 문장은 조회다.

```sql
SELECT * FROM users WHERE name = 'Kim'
```

- `SELECT *` : 모든 열을 가져온다.
- `FROM users` : `users` 표에서.
- `WHERE name = 'Kim'` : `name`이 `Kim`인 행만.

작은따옴표 `'`는 "여기부터 여기까지가 글자 값"이라는 경계다. 이 경계가 이번 주의 핵심이다.

### 이어 붙이면 입력이 구조를 바꾼다

개발자는 이름을 입력받아 이렇게 쿼리를 만들고 싶어진다.

```javascript
const sql = "SELECT * FROM users WHERE name = '" + name + "'";
```

`name`이 `Kim`이면 위의 정상 쿼리가 나온다. `name`에 따옴표가 들어오면 문제가 생긴다. 입력 속의 `'`가 값의 끝으로 읽히면 그 뒤의 글자는 값이 아니라 **쿼리의 일부**가 된다. 데이터가 명령으로 바뀐다.

이것이 SQL 인젝션(SQL Injection, SQL 주입)이다. PortSwigger는 이를 애플리케이션이 DB에 보내는 쿼리에 공격자가 "interfere"하는 문제라고 정의한다. 원인은 한 줄로 줄일 수 있다. **코드(SQL 구조)와 데이터(값)를 한 문자열로 섞었다.**

`O'Brien`이라는 평범한 이름도 같은 문제를 일으킨다. 악의가 없어도 쿼리가 깨진다. 아래 2번에서 직접 본다.

### 1순위 방어: 매개변수화 쿼리

매개변수화 쿼리(parameterized query, prepared statement)는 구조를 먼저 고정하고 값은 DB API로 따로 묶는다(bind).

```javascript
// 구조는 상수 문자열이다. 값이 들어갈 자리는 ?(또는 $1)로 비워 둔다
const q = { text: 'SELECT * FROM users WHERE name = ?', values: [name] };
```

값은 어떤 글자가 들어와도 값으로만 취급되므로 따옴표가 들어 있어도 구조는 바뀌지 않는다. OWASP는 원리를 이렇게 적는다. SQL 구조를 데이터 값과 따로 정의한 뒤 DB API로 값을 묶는다. 준비하기 전에 신뢰할 수 없는 값을 이어 붙이면 이 보호는 무효가 된다.

> 쿼리 문자열은 하드코딩된 상수여야 한다. 어떤 출처의 변수도 섞지 않는다.
{: .key}

자리표시자 표기는 드라이버마다 다르다. mysql2는 `?`, node-postgres(pg)는 `$1`, `$2`를 쓴다. 원리는 같다.

### ORM을 써도 raw 쿼리는 같은 문제다

ORM(Object-Relational Mapper)은 SQL을 대신 만들어 주는 도구다. 기본 메서드는 값을 자동으로 묶어 준다. 그러나 **raw 쿼리 API**나 ORM 자체의 쿼리 언어에 문자열을 이어 붙이면 같은 문제가 다시 생긴다. OWASP는 HQL 같은 ORM 쿼리 언어도 같은 주입 문제를 겪을 수 있다고 적는다.

Prisma에서는 `$queryRaw` 태그드 템플릿이 변수를 매개변수로 만든다. 하지만 `$queryRawUnsafe`는 일반 문자열이라 사용자 입력을 넣으면 주입이 가능하다. 이름에 "Unsafe"나 "raw"가 들어간 API는 쓰는 곳을 전부 목록으로 만들어 둔다.

저장 프로시저도 같다. 인자를 묶어도 프로시저 안에서 동적 SQL을 만들어 이어 붙이면 보호되지 않는다.

### 매개변수로 못 넣는 자리: 허용 목록

자리표시자는 **값**에만 쓸 수 있다. 테이블 이름, 컬럼 이름, `ORDER BY`의 대상, `ASC`/`DESC` 같은 키워드는 묶을 수 없다. "가격순으로 정렬"을 사용자가 고르게 하고 싶을 때가 이 경우다.

이때는 사용자 입력을 쿼리에 넣지 않는다. **앱이 가진 고정 값에 매핑한다.** 사용자가 `price`를 보내면 앱이 미리 정해 둔 `'price'`라는 컬럼 이름을 꺼내 쓴다. 목록에 없는 값은 거부한다. 방향도 같은 방식으로 리터럴 `ASC`/`DESC`에 매핑한다. 이것을 허용 목록(allow-list)이라 한다.

### 최소 권한 DB 계정

매개변수화를 빠뜨린 곳이 하나 있어도 피해가 커지지 않게 하는 2차 방어다. OWASP는 앱 계정에 DBA나 관리자 권한을 주지 말라고 강하게 적는다. 서비스마다 DB 계정을 따로 쓰고 그 앱이 실제로 필요한 표와 동작만 허용한다. 필요한 열만 보이는 뷰(view)에 권한을 주는 방법도 있다.

### 이스케이프에만 기대면 안 되는 이유

이스케이프(escape)는 위험한 글자 앞에 표시를 붙여 무력화하는 방법이다. 예를 들어 `'`를 `\'`로 바꾼다. OWASP는 이를 **강력히 비권장**한다. 규칙이 DB 종류와 설정에 따라 달라지기 때문이다. 한 환경에서 맞는 규칙이 다른 환경(`NO_BACKSLASH_ESCAPES` 같은 설정을 켠 MySQL 등)에서는 틀린다. 직접 만든 이스케이프 함수는 빠뜨린 경우가 하나만 있어도 뚫린다. 매개변수화 쿼리를 쓰면 이스케이프를 신경 쓸 필요 자체가 없다.

### OWASP Top 10 2025에서 차지하는 위치

OWASP Top 10 최신판은 2025년판이다. SQL 인젝션은 XSS와 함께 **A05:2025 Injection**에 들어 있다. 2021년판에서 3위였던 Injection은 2025년판에서 5위가 됐다. 순위가 내려갔다고 해서 위험이 사라진 것은 아니다. 같은 목록의 A01(접근 통제 실패)을 4주차에서, XSS를 9주차에서 다뤘다.

### 자주 하는 오해

| 오해 | 실제 |
|---|---|
| ORM을 쓰니 SQL 인젝션은 없다 | raw 쿼리, 문자열로 조립한 정렬·필터, ORM 쿼리 언어에서 다시 생긴다 |
| 작은따옴표만 이스케이프하면 된다 | OWASP가 강력히 비권장한다. DB 방언과 설정에 따라 규칙이 달라진다 |
| 정렬 컬럼 이름도 `?`로 묶으면 된다 | 식별자와 키워드는 묶을 수 없다. 허용 목록 매핑만 가능하다 |
| 저장 프로시저는 안전하다 | 프로시저 안에서 동적 SQL을 이어 붙이면 똑같이 취약하다 |
| 입력을 검증했으니 매개변수화는 필요 없다 | 이름에 `'`가 들어가는 것은 정상이다. 검증으로 막을 수 없는 입력이 있다. 구조와 값의 분리가 기본이다 |

## 2. 해 보기

아래 블록은 서버를 호출하지 않는다. 순수 자바스크립트로 **쿼리 문자열을 만드는 함수**만 만들고 그 결과를 출력한다. 이 실습 서버에는 SQL DB가 없으니 만들어진 문자열을 눈으로 본다. 아래 블록은 `localhost:3000`의 콘솔에 붙여넣는다.

### 2-1. 이어 붙여서 만든다

평범한 이름 `Kim`과 아일랜드계 성 `O'Brien`을 넣는다.

```js
function buildQuery(name) {
  return "SELECT * FROM users WHERE name = '" + name + "'";
}

const quotes = (s) => (s.match(/'/g) || []).length;

for (const name of ['Kim', "O'Brien"]) {
  const q = buildQuery(name);
  console.log(q);
  console.log('작은따옴표 개수:', quotes(q));
}
```
{: .run}

실행하면 이렇게 나온다.

```text
SELECT * FROM users WHERE name = 'Kim'
작은따옴표 개수: 2
SELECT * FROM users WHERE name = 'O'Brien'
작은따옴표 개수: 3
```

`Kim`은 따옴표가 2개라 짝이 맞지만 `O'Brien`은 3개다. 쿼리를 읽는 DB는 `'O'`까지를 값으로 읽고 그 뒤의 `Brien'`을 SQL 문장으로 해석하려 한다. 값을 둘러싼 경계가 입력 때문에 깨졌고 쿼리 구조가 달라졌다. 이 쿼리는 에러가 나거나 의도와 다른 일을 한다.

이름 하나가 쿼리의 구조를 바꿀 수 있다는 것까지가 이 실습의 목표다. 입력을 영리하게 짜서 어디까지 바꿀 수 있는지는 이 블로그에서 다루지 않는다. 더 깊이 해 보고 싶으면 PortSwigger Web Security Academy의 SQL injection 랩에서 하나씩 해 본다. 그곳은 공부용으로 제공하는 실습 앱이다.

### 2-2. 같은 입력을 매개변수 방식으로 만든다

```js
function buildSafe(name) {
  return { text: 'SELECT * FROM users WHERE name = ?', values: [name] };
}

for (const name of ['Kim', "O'Brien"]) {
  const q = buildSafe(name);
  console.log(q.text);
  console.log(q.values);
}
```
{: .run}

```text
SELECT * FROM users WHERE name = ?
['Kim']
SELECT * FROM users WHERE name = ?
["O'Brien"]
```

(Chrome 콘솔은 배열을 `['Kim']`처럼 한 줄로 보여 준다. `▶`가 붙어 있으면 눌러서 펼친다.)

두 번 모두 `text`가 똑같다. 입력이 달라도 **쿼리 구조는 그대로**다. `O'Brien`의 따옴표는 `values` 배열 안에 값으로 들어가 있을 뿐 SQL 문장에 섞이지 않는다. 실제 DB 드라이버는 `text`와 `values`를 따로 DB에 보낸다.

### 2-3. 두 방식을 한눈에 비교한다

| | 이어 붙임 | 매개변수 |
|---|---|---|
| 쿼리 문자열 | 입력마다 달라진다 | 항상 같은 상수 |
| 입력의 `'` | 구조의 경계를 깬다 | 값의 일부일 뿐이다 |
| 입력이 하는 일 | 쿼리의 일부가 된다 | 값 자리에만 들어간다 |

## 3. 막기

취약한 코드 조각을 고쳐 쓴다. 아래 코드는 Node.js의 pg 또는 mysql2 스타일이고 **읽기 전용**이다. 이 실습 서버에는 SQL DB가 없어서 돌릴 수 없다. 종이에 고쳐 쓴 뒤 정답과 비교한다.

먼저 시도하고 막히면 힌트를 연다. 정답부터 보면 연습이 되지 않는다.

### 3-1. 이름으로 사용자를 찾는다

할 일: 이어 붙인 쿼리를 매개변수화 쿼리로 바꾼다. 드라이버는 pg다.

```javascript
async function findUser(name) {
  const sql = "SELECT id, name FROM users WHERE name = '" + name + "'";
  const result = await pool.query(sql);
  return result.rows[0];
}
```

<details class="hint" markdown="1">
<summary>힌트 1 — 어디를 바꾸나</summary>

쿼리 문자열에서 `+ name +`이 들어간 부분이다. 문자열은 변수가 없는 상수가 돼야 한다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 값은 어디로 가나</summary>

pg의 `pool.query`는 두 번째 인자로 값 배열을 받는다. 문자열 안의 자리는 `$1`로 표시한다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```javascript
async function findUser(name) {
  const result = await pool.query(
    'SELECT id, name FROM users WHERE name = $1',
    [name]
  );
  return result.rows[0];
}
```

- 쿼리 문자열이 상수가 됐다. 값은 두 번째 인자 `[name]`으로 따로 간다.
- `$1`에는 따옴표를 붙이지 않는다. 값을 문자열로 감싸는 일은 드라이버가 한다.

</details>

### 3-2. 검색어로 이름을 찾는다 (LIKE)

할 일: 부분 일치 검색이다. 드라이버는 mysql2다. `%`를 어디에 두어야 하는지가 이 문제의 핵심이다.

```javascript
async function search(term) {
  const [rows] = await conn.query(
    "SELECT id, name FROM users WHERE name LIKE '%" + term + "%'"
  );
  return rows;
}
```

<details class="hint" markdown="1">
<summary>힌트 1 — `%`는 구조인가 값인가</summary>

`%`는 "아무 글자나"를 뜻하는 와일드카드이고 비교할 **값**의 일부다. 쿼리 구조에 넣을 필요가 없다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 어디서 붙이나</summary>

자바스크립트에서 `'%' + term + '%'`로 값을 먼저 만든 뒤 그 값을 `?` 자리에 묶는다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```javascript
async function search(term) {
  const [rows] = await conn.execute(
    'SELECT id, name FROM users WHERE name LIKE ?',
    ['%' + term + '%']
  );
  return rows;
}
```

- `%`는 값에 포함한다. 자리표시자는 `LIKE ?` 하나다.
- `term`에 `%`나 `_`가 들어오면 와일드카드로 동작한다. 이것은 SQL 구조를 바꾸지는 못하지만 검색 결과가 넓어질 수 있다. 문자 그대로 찾아야 하는 서비스라면 그 글자를 이스케이프하는 처리를 따로 둔다. 구조 문제와는 다른 문제다.

</details>

### 3-3. 여러 값을 넣는다 (INSERT)

할 일: 가입 정보를 저장한다. 템플릿 리터럴(백틱 문자열)도 이어 붙임과 같다는 점을 확인한다.

```javascript
async function addUser(name, email) {
  await conn.query(
    `INSERT INTO users (name, email) VALUES ('${name}', '${email}')`
  );
}
```

<details class="hint" markdown="1">
<summary>힌트 1 — 백틱은 안전한가</summary>

`${name}`은 문자열 이어 붙이기의 다른 표기다. `+`로 이은 것과 결과가 같다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 자리가 둘이다</summary>

`VALUES (?, ?)`로 바꾸고 값 배열도 순서대로 두 개를 넣는다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```javascript
async function addUser(name, email) {
  await conn.execute(
    'INSERT INTO users (name, email) VALUES (?, ?)',
    [name, email]
  );
}
```

- 자리표시자의 순서와 값 배열의 순서가 같다.
- 컬럼 이름(`name`, `email`)은 코드에 박힌 상수다. 사용자 입력이 아니므로 그대로 둔다.

</details>

### 3-4. 정렬 컬럼을 사용자가 고른다

할 일: `?sort=price&dir=desc`처럼 정렬 기준을 받는 목록 API다. 컬럼 이름은 `?`로 묶을 수 없다.

```javascript
async function listProducts(sort, dir) {
  const sql = 'SELECT id, name, price FROM products ORDER BY ' + sort + ' ' + dir;
  const [rows] = await conn.query(sql);
  return rows;
}
```

<details class="hint" markdown="1">
<summary>힌트 1 — `?`로 되는가</summary>

안 된다. `ORDER BY ?`에 값을 묶으면 DB는 그것을 컬럼이 아니라 값으로 취급한다. 컬럼 이름과 방향은 구조의 일부다.

</details>

<details class="hint" markdown="1">
<summary>힌트 2 — 입력은 열쇠일 뿐이다</summary>

사용자가 보내는 `sort`는 "어떤 컬럼을 쓸까"를 가리키는 열쇠다. 앱 안에 `열쇠 → 실제 컬럼 이름` 표를 만들고 표에서 꺼낸 값만 쿼리에 넣는다. 표에 없으면 거부한다.

</details>

<details class="answer" markdown="1">
<summary>정답 코드와 해설</summary>

```javascript
const SORT_COLUMNS = { price: 'price', name: 'name' };
const SORT_DIRECTIONS = { asc: 'ASC', desc: 'DESC' };

async function listProducts(sort, dir) {
  if (!Object.hasOwn(SORT_COLUMNS, sort) || !Object.hasOwn(SORT_DIRECTIONS, dir)) {
    throw new Error('bad_sort');   // 호출하는 쪽에서 400으로 답한다
  }
  const sql = 'SELECT id, name, price FROM products ORDER BY '
    + SORT_COLUMNS[sort] + ' ' + SORT_DIRECTIONS[dir];
  const [rows] = await conn.query(sql);
  return rows;
}
```

- 이어 붙이는 것은 `SORT_COLUMNS[sort]`와 `SORT_DIRECTIONS[dir]`로 꺼낸 **앱이 가진 상수**뿐이다. 사용자 입력 문자열은 쿼리에 들어가지 않는다.
- `Object.hasOwn`으로 확인하는 이유는 바로 아래 3-5에서 직접 본다.

</details>

### 3-5. 허용 목록 함수를 직접 호출해 본다

위 정답의 검사 부분만 따로 떼어 콘솔에서 돌린다. SQL은 없다. 낯선 값을 거부하는지만 본다.

```js
const SORT_COLUMNS = { price: 'price', name: 'name' };
const SORT_DIRECTIONS = { asc: 'ASC', desc: 'DESC' };

function orderBy(sort, dir) {
  if (!Object.hasOwn(SORT_COLUMNS, sort) || !Object.hasOwn(SORT_DIRECTIONS, dir)) {
    return null;
  }
  return 'ORDER BY ' + SORT_COLUMNS[sort] + ' ' + SORT_DIRECTIONS[dir];
}

console.log(orderBy('price', 'desc'));
console.log(orderBy('name', 'asc'));
console.log(orderBy('password', 'asc'));
console.log(orderBy('price', 'sideways'));
console.log(orderBy('constructor', 'asc'));
```
{: .run}

```text
ORDER BY price DESC
ORDER BY name ASC
null
null
null
```

목록에 있는 `price`, `name`만 통과한다. `password`처럼 목록에 없는 컬럼, `sideways`처럼 없는 방향은 `null`이다. `null`이 나오면 호출하는 쪽에서 400으로 답한다.

마지막 `constructor`는 자바스크립트 특유의 함정이다. `{}` 객체는 `constructor` 같은 기본 속성을 물려받는다. `SORT_COLUMNS['constructor']`를 그냥 꺼내면 함수가 나와서 "있는 키"로 오해하기 쉽다. `Object.hasOwn`은 객체가 **직접** 가진 키만 인정하므로 이를 막는다.

## 4. 판정

이번 주는 자동 판정이 없다. 아래 항목에 스스로 답해 본다. 하나라도 "모르겠다"면 위의 해당 부분으로 돌아간다.

### 스스로 점검

- [ ] 쿼리 문자열에 변수가 섞이는 곳이 한 군데도 없다.
- [ ] `+`, 백틱의 `${}`, `format` 계열 함수로 쿼리를 만드는 곳이 없다.
- [ ] 값은 전부 `?`나 `$1` 같은 자리표시자로 넘긴다.
- [ ] 정렬 컬럼·방향·테이블 이름은 허용 목록에서 꺼낸 상수만 쓴다. 목록에 없으면 거부한다.
- [ ] raw 쿼리 API(`$queryRawUnsafe`, `raw()`, `extra()` 등)를 쓰는 곳을 목록으로 만들었다.
- [ ] 앱이 쓰는 DB 계정에 관리자 권한이 없다.
- [ ] 쿼리 오류의 상세 내용이 사용자 응답에 나가지 않는다(12주차에서 다시 본다).
- [ ] 이름에 `'`가 든 입력을 넣어도 500 없이 정상 처리된다.

### 내 프로젝트에서 위험한 곳 찾기

내 코드에서 문자열로 쿼리를 만드는 곳을 검색한다. 아래는 예시 패턴이니 프로젝트의 쿼리 함수 이름(`query`, `execute`, `raw` 등)에 맞춰 바꾼다. 로컬에 받아 둔 내 저장소에서만 실행한다.

아래는 grep이 있는 터미널(macOS, 리눅스, WSL, Git Bash)용이다. Windows의 PowerShell에는 `grep`이 없으니 바로 아래 PowerShell용 명령을 쓴다.

```bash
# 쿼리 함수에 SQL 키워드와 변수가 함께 들어 있는 줄
grep -rnE "(query|execute|raw)\(.*(SELECT|INSERT|UPDATE|DELETE).*(\+|\\$\{)" src/

# 템플릿 리터럴 안에 SQL 키워드와 ${}가 같이 있는 줄
grep -rnE "\`.*(SELECT|INSERT|UPDATE|DELETE).*\\$\{" src/

# ORM의 raw/unsafe API 사용처
grep -rnE "queryRawUnsafe|\.raw\(|\.extra\(" src/
```

PowerShell에서는 `Select-String`이 같은 일을 한다. `src`는 내 소스 폴더 이름으로 바꾼다.

```powershell
Get-ChildItem src -Recurse -File | Select-String -Pattern '(query|execute|raw)\(.*(SELECT|INSERT|UPDATE|DELETE).*(\+|\$\{)'
Get-ChildItem src -Recurse -File | Select-String -Pattern '`.*(SELECT|INSERT|UPDATE|DELETE).*\$\{'
Get-ChildItem src -Recurse -File | Select-String -Pattern 'queryRawUnsafe|\.raw\(|\.extra\('
```

검색에 걸린 줄이 전부 취약하지는 않다. 값이 상수이거나 허용 목록에서 나온 것이면 괜찮다. 걸린 줄마다 "이 변수는 어디서 왔는가"를 따라 올라가 사용자 입력이 닿는지 본다. 검색에 안 걸렸다고 안전한 것도 아니다. 쿼리를 여러 줄에 나눠 만드는 코드는 한 줄 검색에 걸리지 않는다. 검색은 시작점이다.

## 5. 돌아보기

### 떠올려 쓰기

위로 올라가서 찾아보지 말고 먼저 적는다. 적은 다음에 모범 답과 비교한다.

`O'Brien`이라는 평범한 이름이 문자열로 이어 붙인 쿼리를 깨뜨리는 이유는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

쿼리에서 작은따옴표는 글자 값의 경계다. 입력 속의 `'`가 그 경계를 끝내 버리면 뒤의 글자는 값 바깥으로 나와 SQL 구조로 읽힌다. 코드와 데이터를 한 문자열로 섞었기 때문에 생기는 일이다.

</details>

매개변수화 쿼리가 입력의 어떤 글자에도 구조를 지키는 원리는 무엇인가.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

SQL 구조를 먼저 확정하고 값은 DB API로 따로 묶는다. 값은 어떤 글자가 들어 있어도 값으로만 취급되므로 쿼리 구조를 바꿀 수 없다. 준비하기 전에 값을 이어 붙이면 이 보호가 사라진다.

</details>

사용자가 고른 컬럼으로 정렬하려면 어떻게 하는가. `?`로 묶으면 안 되는 이유도 함께 쓴다.
{: .recall}

<details class="answer" markdown="1">
<summary>모범 답</summary>

컬럼 이름은 구조의 일부라 자리표시자로 묶을 수 없다. 사용자의 값을 앱이 가진 고정 컬럼 이름 목록에 매핑하고 목록에 없으면 거부한다. 방향도 `ASC`/`DESC` 리터럴에 매핑한다.

</details>

### 내 프로젝트에 가져가기

- [ ] 위 4번의 검색 패턴으로 문자열 쿼리를 찾아 목록을 만들었다.
- [ ] 목록의 줄마다 변수의 출처를 따라가 사용자 입력이 닿는지 표시했다.
- [ ] 닿는 곳을 매개변수화 쿼리나 허용 목록으로 고쳤다.
- [ ] 로컬 DB에서 이름에 `'`가 든 입력이 정상 처리되는지 시험했다.
- [ ] 앱이 쓰는 DB 계정의 권한을 확인했다.

더 깊은 실습은 PortSwigger Web Security Academy의 SQL injection 랩에서 한다. 공부용으로 제공하는 실습 앱이라 거기서 시험한다.

### 다음 주

마지막인 12주차에는 배포하기 전에 닫아야 할 문을 점검한다. 응답 헤더, 비밀 값, 의존성, 에러 메시지를 본다. 1주차부터 11주차까지 배운 것을 내 프로젝트에 적용하는 총점검표로 마무리한다.

### 더 읽을 곳

- [OWASP, SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
- [OWASP, Query Parameterization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html)
- [PortSwigger, SQL injection](https://portswigger.net/web-security/sql-injection)
- [Prisma Docs, Raw queries](https://www.prisma.io/docs/orm/prisma-client/using-raw-sql/raw-queries)
- [OWASP Top 10:2025](https://top10.owasp.org/2025)
